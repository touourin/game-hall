#!/usr/bin/env python3

from __future__ import annotations

import argparse
import fcntl
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from collections.abc import Iterator, Mapping, Sequence
from contextlib import contextmanager, nullcontext
from dataclasses import dataclass, replace
from pathlib import Path

from ingress import (
    APPLICATION_CONTAINER,
    APPLICATION_SERVICE,
    CADDYFILE_PATH,
    HTTP_INGRESS,
    HTTPS_COMPOSE_LAYOUT,
    HTTPS_CONTAINER,
    HTTPS_SERVICE,
    IngressConfig,
    compose_command,
    compose_environment,
    container_environment,
    container_is_running,
    https_responds,
    load_ingress_config,
    normalize_public_domain,
    parse_container_inspection,
    published_app_binding as parse_published_app_binding,
    validate_compose_selection,
)


PROJECT_DIR = Path(__file__).resolve().parent.parent
APPLICATION_IMAGE = "game-hall-app:local"
MIGRATE_SERVICE = "migrate"
DEFAULT_HEALTH_TIMEOUT = 120
DEFAULT_BUILD_TIMEOUT = 30 * 60
BUILD_HEARTBEAT_INTERVAL = 30
LOW_MEMORY_BUILD_THRESHOLD_BYTES = 2 * 1024**3
MINIMUM_LOW_MEMORY_SWAP_BYTES = 1024**3
MINIMUM_BUILD_DISK_BYTES = 6 * 1024**3
BUILD_CACHE_KEEP_STORAGE = "4GB"
DEPLOY_BRANCH = "main"
PLUGIN_VALIDATION_MODULE = "backend.app.games.validate_plugins"
DEPLOYMENT_LOCK_PATH = Path(tempfile.gettempdir()) / (
    "game-hall-deploy-"
    f"{hashlib.sha256(str(PROJECT_DIR).encode()).hexdigest()[:12]}.lock"
)
PRODUCTION_ROOT = Path("/opt/game-hall")
RELEASE_LOCK_PATH = Path("/run/lock/game-hall-release.lock")
MANAGED_MARKER = Path("/var/lib/game-hall-release/managed")
MEMINFO_PATH = Path("/proc/meminfo")


@dataclass(frozen=True)
class BuildProfile:
    name: str
    force_serial_stages: bool
    validate_frontend: bool
    suspend_runtime_services: bool


VERIFIED_BUILD_PROFILE = BuildProfile(
    name="verified",
    force_serial_stages=False,
    validate_frontend=True,
    suspend_runtime_services=False,
)
LOW_MEMORY_BUILD_PROFILE = BuildProfile(
    name="low-memory",
    force_serial_stages=True,
    validate_frontend=False,
    suspend_runtime_services=True,
)


@dataclass(frozen=True)
class MemoryInfo:
    total_bytes: int
    available_bytes: int
    swap_total_bytes: int
    swap_free_bytes: int


def positive_integer(raw_value: str) -> int:
    try:
        value = int(raw_value)
    except ValueError as error:
        raise argparse.ArgumentTypeError("must be a positive integer") from error
    if value <= 0:
        raise argparse.ArgumentTypeError("must be a positive integer")
    return value


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Deploy or restart the game hall with Docker Compose.",
    )
    operation = parser.add_mutually_exclusive_group()
    operation.add_argument(
        "--no-pull",
        action="store_true",
        help="skip Git updates and rebuild the currently checked-out code",
    )
    operation.add_argument(
        "--restart-only",
        action="store_true",
        help="restart the existing application container without pulling or building",
    )
    parser.add_argument(
        "--build-timeout",
        type=positive_integer,
        default=DEFAULT_BUILD_TIMEOUT,
        metavar="SECONDS",
        help=f"image-build timeout (default: {DEFAULT_BUILD_TIMEOUT})",
    )
    parser.add_argument(
        "--timeout",
        type=positive_integer,
        default=DEFAULT_HEALTH_TIMEOUT,
        metavar="SECONDS",
        help=f"health-check timeout (default: {DEFAULT_HEALTH_TIMEOUT})",
    )
    parser.add_argument(
        "--prune-cache",
        action=argparse.BooleanOptionalAction,
        default=None,
        help=(
            "prune dangling images and Docker build cache after a healthy build "
            "deploy (enabled by default in /opt/game-hall)"
        ),
    )
    parser.add_argument(
        "--frontend-validation",
        action=argparse.BooleanOptionalAction,
        default=None,
        help=(
            "run full frontend type, icon, and theme validation during image "
            "build (skipped by default in /opt/game-hall)"
        ),
    )
    return parser.parse_args(argv)


def is_production_root() -> bool:
    try:
        return PROJECT_DIR.resolve() == PRODUCTION_ROOT.resolve()
    except OSError:
        return PROJECT_DIR == PRODUCTION_ROOT


def should_prune_cache(args: argparse.Namespace) -> bool:
    prune_cache = getattr(args, "prune_cache", None)
    if prune_cache is not None:
        return bool(prune_cache)
    return is_production_root()


def resolve_build_profile(
    build_profile: BuildProfile,
    args: argparse.Namespace,
) -> BuildProfile:
    frontend_validation = getattr(args, "frontend_validation", None)
    if frontend_validation is not None:
        validate_frontend = bool(frontend_validation)
    elif is_production_root():
        validate_frontend = False
    else:
        validate_frontend = build_profile.validate_frontend
    return replace(build_profile, validate_frontend=validate_frontend)


def validate_execution_permissions() -> None:
    if os.geteuid() == 0:
        return
    protected_paths = (
        PROJECT_DIR,
        PROJECT_DIR / ".git",
        PROJECT_DIR / ".env",
        PROJECT_DIR / "Caddyfile",
        PROJECT_DIR / "compose.yaml",
        PROJECT_DIR / "compose.https.yaml",
        PROJECT_DIR / "compose.override.yaml",
    )
    requires_root = is_production_root()
    if not requires_root:
        for path in protected_paths:
            try:
                if path.lstat().st_uid == 0:
                    requires_root = True
                    break
            except FileNotFoundError:
                continue
            except PermissionError:
                requires_root = True
                break
    if requires_root:
        fail(
            f"Root privileges are required to deploy or restart in "
            f"{PRODUCTION_ROOT} or against root-owned project files; "
            "re-run with sudo."
        )


def log(message: str) -> None:
    print(f"\n==> {message}", flush=True)


def fail(message: str) -> None:
    raise RuntimeError(message)


def format_duration(seconds: float) -> str:
    if seconds < 60:
        return f"{seconds:.1f}s"
    minutes, remaining_seconds = divmod(seconds, 60)
    return f"{int(minutes)}m {remaining_seconds:.0f}s"


def format_memory(size_bytes: int) -> str:
    return f"{size_bytes / 1024**3:.1f} GiB"


def read_memory_info() -> MemoryInfo | None:
    try:
        lines = MEMINFO_PATH.read_text(encoding="utf-8").splitlines()
    except OSError:
        return None

    values: dict[str, int] = {}
    for line in lines:
        key, separator, raw_value = line.partition(":")
        if not separator:
            continue
        fields = raw_value.split()
        if not fields or not fields[0].isdigit():
            continue
        values[key] = int(fields[0]) * 1024

    total_bytes = values.get("MemTotal")
    if total_bytes is None:
        return None
    return MemoryInfo(
        total_bytes=total_bytes,
        available_bytes=values.get("MemAvailable", 0),
        swap_total_bytes=values.get("SwapTotal", 0),
        swap_free_bytes=values.get("SwapFree", 0),
    )


def low_memory_build_required(memory: MemoryInfo | None) -> bool:
    return (
        memory is not None
        and memory.total_bytes < LOW_MEMORY_BUILD_THRESHOLD_BYTES
    )


def validate_build_memory(memory: MemoryInfo | None) -> None:
    if (
        low_memory_build_required(memory)
        and memory is not None
        and memory.swap_free_bytes < MINIMUM_LOW_MEMORY_SWAP_BYTES
    ):
        raise RuntimeError(
            "Low-memory deployments require at least "
            f"{format_memory(MINIMUM_LOW_MEMORY_SWAP_BYTES)} of free swap; "
            f"detected {format_memory(memory.total_bytes)} RAM and "
            f"{format_memory(memory.available_bytes)} available memory with "
            f"{format_memory(memory.swap_free_bytes)} free swap. Add swap before "
            "running a full deployment; --restart-only remains available."
        )


@contextmanager
def timed_phase(message: str) -> Iterator[None]:
    log(message)
    started_at = time.monotonic()
    try:
        yield
    except BaseException:
        elapsed = format_duration(time.monotonic() - started_at)
        print(f"    failed after {elapsed}", flush=True)
        raise
    elapsed = format_duration(time.monotonic() - started_at)
    print(f"    completed in {elapsed}", flush=True)


@contextmanager
def progress_heartbeat(
    message: str,
    *,
    interval: int = BUILD_HEARTBEAT_INTERVAL,
) -> Iterator[None]:
    stopped = threading.Event()
    started_at = time.monotonic()

    def report_progress() -> None:
        while not stopped.wait(interval):
            elapsed = format_duration(time.monotonic() - started_at)
            print(f"    {message} ({elapsed} elapsed)", flush=True)

    reporter = threading.Thread(target=report_progress, daemon=True)
    reporter.start()
    try:
        yield
    finally:
        stopped.set()
        reporter.join()


def managed_deployment() -> bool:
    for marker in (MANAGED_MARKER, MANAGED_MARKER.with_name("first-check.json")):
        try:
            marker.lstat()
        except FileNotFoundError:
            continue
        return True
    return False


@contextmanager
def deployment_lock() -> Iterator[None]:
    production = is_production_root() or managed_deployment()
    path = RELEASE_LOCK_PATH if production else DEPLOYMENT_LOCK_PATH
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "r+", encoding="utf-8") as lock_file:
        try:
            fcntl.flock(lock_file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            lock_file.seek(0)
            owner_pid = "" if production else lock_file.read().strip()
            owner = f" (process {owner_pid})" if owner_pid else ""
            raise RuntimeError(
                "Another game hall deployment or restart is already running"
                f"{owner}"
            ) from error
        if managed_deployment():
            raise RuntimeError("Managed deployment active. Use releasectl instead.")
        if not production:
            lock_file.seek(0)
            lock_file.truncate()
            lock_file.write(f"{os.getpid()}\n")
            lock_file.flush()
        yield


def run(
    command: list[str],
    *,
    capture_output: bool = False,
    check: bool = True,
    env: Mapping[str, str] | None = None,
    timeout: int | None = None,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        command,
        cwd=PROJECT_DIR,
        check=check,
        capture_output=capture_output,
        env=env,
        text=True,
        timeout=timeout,
    )


def run_compose(
    ingress: IngressConfig,
    *arguments: str,
    capture_output: bool = False,
    check: bool = True,
    timeout: int | None = None,
) -> subprocess.CompletedProcess[str]:
    return run(
        compose_command(ingress, *arguments),
        capture_output=capture_output,
        check=check,
        env=compose_environment(ingress),
        timeout=timeout,
    )


def require_command(command: str, message: str) -> None:
    if shutil.which(command) is None:
        fail(message)


def validate_environment() -> None:
    require_command("docker", "Docker is not installed or is not in PATH")

    if not (PROJECT_DIR / ".env").is_file():
        fail(".env was not found; copy .env.example to .env and configure it first")

    try:
        run(["docker", "compose", "version"], capture_output=True)
    except subprocess.CalledProcessError as error:
        raise RuntimeError("Docker Compose v2 is unavailable") from error

    try:
        run(["docker", "info"], capture_output=True)
    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            "Docker daemon is not running or is not accessible"
        ) from error


def validate_ingress_environment(ingress: IngressConfig) -> None:
    validate_compose_selection(ingress)
    for compose_file in ingress.compose_files:
        if not compose_file.is_file():
            fail(f"{compose_file.name} was not found in {PROJECT_DIR}")
    if ingress.https_enabled and not CADDYFILE_PATH.is_file():
        fail("Caddyfile is required when HTTPS_ENABLED=1")


def validate_source_checkout() -> None:
    require_command("git", "Git is not installed or is not in PATH")
    checkout = run(
        ["git", "rev-parse", "--is-inside-work-tree"],
        capture_output=True,
        check=False,
    )
    if checkout.returncode != 0 or checkout.stdout.strip() != "true":
        fail(f"{PROJECT_DIR} is not a Git checkout")

    status = run(
        [
            "git",
            "status",
            "--porcelain",
            "--untracked-files=no",
            "--ignore-submodules=all",
        ],
        capture_output=True,
    ).stdout
    if status.strip():
        fail("Git working tree is not clean; commit or stash tracked changes first")

    branch = run(
        ["git", "rev-parse", "--abbrev-ref", "HEAD"],
        capture_output=True,
    ).stdout.strip()
    if branch != DEPLOY_BRANCH:
        fail(
            f"restart deployments must run from branch {DEPLOY_BRANCH!r}; "
            f"current branch is {branch!r}"
        )


def pull_main_branch() -> None:
    with timed_phase(f"Updating the main repository from origin/{DEPLOY_BRANCH}"):
        run(
            [
                "git",
                "pull",
                "--ff-only",
                "--no-recurse-submodules",
                "origin",
                DEPLOY_BRANCH,
            ]
        )


def repository_revision() -> str:
    return run(
        ["git", "rev-parse", "HEAD"],
        capture_output=True,
    ).stdout.strip()


def update_submodules_from_remotes() -> None:
    if not (PROJECT_DIR / ".gitmodules").is_file():
        return
    log("Updating Git submodules from their configured remote branches")
    run(["git", "submodule", "sync", "--recursive"])
    run(
        [
            "git",
            "submodule",
            "update",
            "--init",
            "--remote",
            "--recursive",
            "--checkout",
        ]
    )


def update_sources() -> bool:
    validate_source_checkout()
    previous_revision = repository_revision()
    pull_main_branch()
    update_submodules_from_remotes()
    return repository_revision() != previous_revision


def reexec_updated_entrypoint(args: argparse.Namespace) -> None:
    entrypoint = Path(sys.argv[0]).resolve()
    log("Restarting the deployment command with the updated source code")
    command = [
        sys.executable,
        str(entrypoint),
        "--no-pull",
        "--build-timeout",
        str(args.build_timeout),
        "--timeout",
        str(args.timeout),
    ]
    prune_cache = getattr(args, "prune_cache", None)
    if prune_cache is True:
        command.append("--prune-cache")
    elif prune_cache is False:
        command.append("--no-prune-cache")
    frontend_validation = getattr(args, "frontend_validation", None)
    if frontend_validation is True:
        command.append("--frontend-validation")
    elif frontend_validation is False:
        command.append("--no-frontend-validation")
    os.execv(sys.executable, command)


def docker_root_dir() -> Path | None:
    result = run(
        ["docker", "info", "--format", "{{.DockerRootDir}}"],
        capture_output=True,
        check=False,
    )
    if result is None or getattr(result, "returncode", 1) != 0:
        return None
    raw_path = (getattr(result, "stdout", "") or "").strip()
    if not raw_path:
        return None
    path = Path(raw_path)
    try:
        if not path.exists():
            return None
    except OSError:
        return None
    return path


def validate_build_disk_space(
    minimum_bytes: int = MINIMUM_BUILD_DISK_BYTES,
) -> None:
    candidates: list[Path] = []
    if PROJECT_DIR.exists():
        candidates.append(PROJECT_DIR)
    docker_root = docker_root_dir()
    if docker_root is not None:
        candidates.append(docker_root)

    seen_paths: set[Path] = set()
    for path in candidates:
        try:
            resolved = path.resolve()
        except OSError:
            resolved = path
        if resolved in seen_paths:
            continue
        seen_paths.add(resolved)
        free = shutil.disk_usage(path).free
        if free < minimum_bytes:
            raise RuntimeError(
                "Insufficient disk space for application image build: need at "
                f"least {format_memory(minimum_bytes)} free, detected "
                f"{format_memory(free)} free at {path}; clean up unused Docker "
                "artifacts or free disk space before deploying (--restart-only "
                "remains available)."
            )


def resolve_git_revision(repo_dir: Path) -> str:
    # Check .git directly so an uninitialized submodule never walks up to parent.
    if not (repo_dir / ".git").exists():
        return ""
    result = run(
        ["git", "-C", str(repo_dir), "rev-parse", "HEAD"],
        capture_output=True,
        check=False,
    )
    if result is None or getattr(result, "returncode", 1) != 0:
        return ""
    return (getattr(result, "stdout", "") or "").strip()


def resolve_build_revisions() -> tuple[str, str]:
    return (
        resolve_git_revision(PROJECT_DIR),
        resolve_git_revision(PROJECT_DIR / "game-hall-community-games"),
    )


def build_application_image(
    timeout: int,
    *,
    build_profile: BuildProfile = VERIFIED_BUILD_PROFILE,
    ingress: IngressConfig = HTTP_INGRESS,
    main_revision: str | None = None,
    community_revision: str | None = None,
) -> None:
    validate_build_disk_space()
    memory = read_memory_info()
    validate_build_memory(memory)
    if main_revision is None or community_revision is None:
        detected_main, detected_community = resolve_build_revisions()
        if main_revision is None:
            main_revision = detected_main
        if community_revision is None:
            community_revision = detected_community
    low_memory_build = (
        build_profile.force_serial_stages
        or low_memory_build_required(memory)
    )
    arguments = [
        "--progress",
        "plain",
        "build",
    ]
    if low_memory_build:
        if memory is None:
            memory_summary = "memory information unavailable"
        else:
            memory_summary = (
                f"{format_memory(memory.total_bytes)} RAM, "
                f"{format_memory(memory.available_bytes)} available, "
                f"{format_memory(memory.swap_total_bytes)} swap"
            )
        log(
            f"Serial low-memory image build enabled ({memory_summary})"
        )
        arguments.extend(["--build-arg", "LOW_MEMORY_BUILD=1"])
    if not build_profile.validate_frontend:
        log(
            "Runtime frontend build enabled; full type, icon, and theme "
            "validation remains available through the standard build"
        )
        arguments.extend(
            ["--build-arg", "FRONTEND_BUILD_VALIDATION=0"]
        )
    if main_revision:
        arguments.extend(["--build-arg", f"MAIN_REVISION={main_revision}"])
    if community_revision:
        arguments.extend(
            ["--build-arg", f"COMMUNITY_REVISION={community_revision}"]
        )
    arguments.append(APPLICATION_SERVICE)

    with timed_phase("Building the game hall application image"):
        try:
            with progress_heartbeat("Docker image build is still running"):
                run_compose(ingress, *arguments, timeout=timeout)
        except subprocess.TimeoutExpired as error:
            raise RuntimeError(
                "Application image build exceeded "
                f"{format_duration(timeout)}; the current application container "
                "was not replaced"
            ) from error


def validate_application_image(ingress: IngressConfig = HTTP_INGRESS) -> None:
    with timed_phase(
        "Validating the community game release registry and published plugins"
    ):
        run_compose(
            ingress,
            "run",
            "--rm",
            "--no-deps",
            APPLICATION_SERVICE,
            "python",
            "-m",
            PLUGIN_VALIDATION_MODULE,
        )


def remove_https_proxy() -> None:
    run_compose(
        HTTPS_COMPOSE_LAYOUT,
        "rm",
        "--stop",
        "--force",
        HTTPS_SERVICE,
        check=False,
    )


def inspect_container(container: str) -> dict[str, object] | None:
    result = run(
        ["docker", "inspect", container],
        capture_output=True,
        check=False,
    )
    if result is None or getattr(result, "returncode", 1) != 0:
        return None
    return parse_container_inspection(getattr(result, "stdout", "") or "")


def snapshot_application_image() -> str | None:
    inspection = inspect_container(APPLICATION_CONTAINER)
    if isinstance(inspection, dict):
        image_id = inspection.get("Image")
        if isinstance(image_id, str) and image_id.strip():
            return image_id.strip()

    result = run(
        ["docker", "image", "inspect", "--format", "{{.Id}}", APPLICATION_IMAGE],
        capture_output=True,
        check=False,
    )
    if result is None or getattr(result, "returncode", 1) != 0:
        return None
    image_id = (getattr(result, "stdout", "") or "").strip()
    return image_id or None


def restore_application_image(image_id: str) -> None:
    run(["docker", "image", "tag", image_id, APPLICATION_IMAGE])


def cleanup_exited_migrate_container(ingress: IngressConfig) -> None:
    result = run_compose(
        ingress,
        "ps",
        "--all",
        "--quiet",
        MIGRATE_SERVICE,
        capture_output=True,
        check=False,
    )
    if result is None or getattr(result, "returncode", 1) != 0:
        return
    if not (getattr(result, "stdout", "") or "").strip():
        return
    run_compose(ingress, "rm", "--force", MIGRATE_SERVICE, check=False)


def cleanup_docker_artifacts(
    *,
    keep_storage: str = BUILD_CACHE_KEEP_STORAGE,
) -> None:
    log("Cleaning up dangling images and Docker build cache")
    image_result = run(["docker", "image", "prune", "--force"], check=False)
    if image_result is not None and getattr(image_result, "returncode", 0) != 0:
        print(
            "Warning: failed to prune dangling Docker images",
            file=sys.stderr,
            flush=True,
        )
    builder_result = run(
        [
            "docker",
            "builder",
            "prune",
            "--force",
            "--keep-storage",
            keep_storage,
        ],
        check=False,
    )
    if builder_result is not None and getattr(builder_result, "returncode", 0) != 0:
        print(
            "Warning: failed to prune Docker build cache",
            file=sys.stderr,
            flush=True,
        )


def published_app_binding() -> tuple[str, int] | None:
    return parse_published_app_binding(inspect_container(APPLICATION_CONTAINER))


def detect_running_ingress(target: IngressConfig) -> IngressConfig:
    binding = published_app_binding()
    bind_host, app_host_port = binding or (
        target.bind_host,
        target.app_host_port,
    )
    caddy = inspect_container(HTTPS_CONTAINER)
    if not container_is_running(caddy):
        return IngressConfig(
            https_enabled=False,
            app_host_port=app_host_port,
            bind_host=bind_host,
        )

    environment = container_environment(caddy)
    domain = environment.get("HTTPS_DOMAIN") or target.domain
    if domain is None:
        fail("Cannot determine the domain used by the running HTTPS proxy")
    return IngressConfig(
        https_enabled=True,
        app_host_port=app_host_port,
        bind_host="127.0.0.1",
        domain=normalize_public_domain(domain),
    )


def prepare_ingress(ingress: IngressConfig) -> None:
    validate_ingress_environment(ingress)
    with timed_phase("Validating the selected HTTP/HTTPS ingress"):
        run_compose(ingress, "config", "--quiet")
        if ingress.https_enabled:
            run_compose(
                ingress,
                "run",
                "--rm",
                "--no-deps",
                "--entrypoint",
                "caddy",
                HTTPS_SERVICE,
                "validate",
                "--config",
                "/etc/caddy/Caddyfile",
            )


def activate_runtime(ingress: IngressConfig, *, restart_only: bool) -> None:
    if not ingress.https_enabled:
        remove_https_proxy()

    if restart_only:
        run_compose(
            ingress,
            "up",
            "-d",
            "--no-build",
            "--no-deps",
            "--force-recreate",
            APPLICATION_SERVICE,
        )
        if ingress.https_enabled:
            run_compose(
                ingress,
                "up",
                "-d",
                "--no-build",
                "--no-deps",
                HTTPS_SERVICE,
            )
            run_compose(
                ingress, "exec", "-T", HTTPS_SERVICE, "caddy", "reload",
                "--config", "/etc/caddy/Caddyfile",
            )
        return

    run_compose(
        ingress,
        "up",
        "-d",
        "--no-build",
        *ingress.services,
    )


def replace_runtime(
    ingress: IngressConfig,
    *,
    timeout: int,
    restart_only: bool,
    previous_ingress: IngressConfig | None = None,
    previous_image_id: str | None = None,
    restore_dependencies: bool = False,
) -> None:
    previous = previous_ingress or detect_running_ingress(ingress)
    try:
        with timed_phase("Applying the selected HTTP/HTTPS ingress"):
            activate_runtime(ingress, restart_only=restart_only)
        wait_until_healthy(timeout, ingress)
    except BaseException:
        if previous != ingress or previous_image_id is not None:
            if previous_image_id is not None:
                log(
                    "Restoring the previous application image and runtime "
                    "after deployment failure"
                )
            else:
                log("Restoring the previous ingress after the failed switch")
            try:
                if previous_image_id is not None:
                    restore_application_image(previous_image_id)
                if restore_dependencies:
                    run_compose(
                        previous,
                        "up",
                        "-d",
                        "--no-build",
                        "mysql",
                        "redis",
                        check=False,
                    )
                activate_runtime(previous, restart_only=True)
                wait_until_healthy(DEFAULT_HEALTH_TIMEOUT, previous)
                print("Previous runtime restored successfully.", flush=True)
            except BaseException as rollback_error:
                print(
                    f"Warning: automatic runtime rollback failed: {rollback_error}",
                    file=sys.stderr,
                    flush=True,
                )
        raise


def restart_application(ingress: IngressConfig, *, timeout: int) -> None:
    prepare_ingress(ingress)
    replace_runtime(
        ingress,
        timeout=timeout,
        restart_only=True,
    )


@contextmanager
def suspended_runtime_services(
    ingress: IngressConfig = HTTP_INGRESS,
) -> Iterator[None]:
    # Keep the error page available even while Redis and the app are down.
    services = [APPLICATION_SERVICE, "mysql", "redis"]
    log("Stopping runtime services during the low-memory build")
    try:
        run_compose(
            ingress,
            "stop",
            "--timeout",
            "30",
            *services,
        )
        yield
    except BaseException:
        log("Restoring the previous application services after deployment failure")
        run_compose(
            ingress,
            "start",
            "mysql",
            "redis",
            APPLICATION_SERVICE,
            check=False,
        )
        raise


def deploy_application(
    build_timeout: int,
    *,
    health_timeout: int = DEFAULT_HEALTH_TIMEOUT,
    build_profile: BuildProfile = VERIFIED_BUILD_PROFILE,
    ingress: IngressConfig = HTTP_INGRESS,
    prune_cache: bool | None = None,
) -> None:
    prepare_ingress(ingress)
    validate_build_disk_space()
    previous_ingress = detect_running_ingress(ingress)
    previous_image_id = snapshot_application_image()
    runtime_context = (
        suspended_runtime_services(previous_ingress)
        if build_profile.suspend_runtime_services
        else nullcontext()
    )
    with runtime_context:
        build_application_image(
            build_timeout,
            build_profile=build_profile,
            ingress=ingress,
        )
        try:
            validate_application_image(ingress)
        except BaseException:
            if previous_image_id is not None:
                restore_application_image(previous_image_id)
            raise
        replace_runtime(
            ingress,
            timeout=health_timeout,
            restart_only=False,
            previous_ingress=previous_ingress,
            previous_image_id=previous_image_id,
            restore_dependencies=build_profile.suspend_runtime_services,
        )
    cleanup_exited_migrate_container(ingress)
    should_prune = is_production_root() if prune_cache is None else prune_cache
    if should_prune:
        cleanup_docker_artifacts()


def container_status(
    service: str = APPLICATION_SERVICE,
    ingress: IngressConfig = HTTP_INGRESS,
) -> str:
    container_result = run_compose(
        ingress,
        "ps",
        "--all",
        "--quiet",
        service,
        capture_output=True,
        check=False,
    )
    container_id = container_result.stdout.strip()
    if container_result.returncode != 0 or not container_id:
        return ""

    inspect_result = run(
        [
            "docker",
            "inspect",
            "--format",
            "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}",
            container_id,
        ],
        capture_output=True,
        check=False,
    )
    if inspect_result.returncode != 0:
        return ""
    return inspect_result.stdout.strip()


def show_recent_logs(ingress: IngressConfig = HTTP_INGRESS) -> None:
    run_compose(
        ingress,
        "logs",
        "--tail",
        "100",
        *ingress.services,
        check=False,
    )


def wait_until_healthy(
    timeout: int,
    ingress: IngressConfig = HTTP_INGRESS,
) -> None:
    if ingress.https_enabled:
        log("Waiting for the application and HTTPS endpoint to become healthy")
    else:
        log("Waiting for the game hall container to become healthy")
    deadline = time.monotonic() + timeout
    last_statuses = {service: "unknown" for service in ingress.services}
    tls_ready = not ingress.https_enabled

    while time.monotonic() < deadline:
        for service in ingress.services:
            current_status = container_status(service, ingress)
            if current_status:
                last_statuses[service] = current_status

        failed_services = {
            service: status
            for service, status in last_statuses.items()
            if status in {"unhealthy", "exited", "dead"}
        }
        if failed_services:
            show_recent_logs(ingress)
            fail(f"Game hall services failed: {failed_services}")

        containers_ready = all(
            status in {"healthy", "running"}
            for status in last_statuses.values()
        )
        if containers_ready:
            tls_ready = https_responds(ingress)
        if containers_ready and tls_ready:
            run_compose(ingress, "ps")
            if ingress.https_enabled:
                print(
                    f"\nGame hall restarted successfully at "
                    f"https://{ingress.domain}."
                )
            else:
                print("\nGame hall restarted successfully.")
            return

        time.sleep(2)

    show_recent_logs(ingress)
    fail(
        f"Game hall did not become healthy within {timeout} seconds "
        f"(services: {last_statuses}, HTTPS ready: {tls_ready})"
    )


def main(
    *,
    build_profile: BuildProfile = VERIFIED_BUILD_PROFILE,
) -> int:
    args = parse_args()
    validate_execution_permissions()
    with deployment_lock():
        validate_environment()
        ingress = load_ingress_config()
        if ingress.https_enabled:
            log(f"HTTPS ingress enabled for {ingress.domain}")

        if args.restart_only:
            restart_application(ingress, timeout=args.timeout)
        else:
            if args.no_pull:
                log("Skipping Git updates because --no-pull was specified")
            elif update_sources():
                reexec_updated_entrypoint(args)
                return 0

            deploy_application(
                args.build_timeout,
                health_timeout=args.timeout,
                build_profile=resolve_build_profile(build_profile, args),
                ingress=ingress,
                prune_cache=should_prune_cache(args),
            )
    return 0


def run_cli(
    *,
    build_profile: BuildProfile = VERIFIED_BUILD_PROFILE,
) -> int:
    try:
        return main(build_profile=build_profile)
    except KeyboardInterrupt:
        print("\nInterrupted.", file=sys.stderr)
        return 130
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(run_cli())
