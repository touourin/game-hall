"""Run release smoke tests against a disposable, loopback-only Compose project."""
import argparse
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def isolated_services():
    key = secrets.token_hex(20)
    with tempfile.TemporaryDirectory(prefix="hall-smoke-") as scratch:
        config = Path(scratch, "compose.json")
        config.write_text(json.dumps({"services": {
            "mysql": {
                "image": "mysql:8.4", "tmpfs": ["/var/lib/mysql"],
                "environment": {"MYSQL_ROOT_PASSWORD": secrets.token_hex(24),
                                "MYSQL_USER": "tester", "MYSQL_PASSWORD": key,
                                "MYSQL_DATABASE": "test_hall"},
                "ports": ["127.0.0.1::3306"],
                "healthcheck": {"test": ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1"],
                                "interval": "2s", "retries": 60},
            },
            "redis": {
                "image": "redis:7.4-alpine", "tmpfs": ["/data"],
                "ports": ["127.0.0.1::6379"],
                "command": ["redis-server", "--appendonly", "yes", "--requirepass", key],
            },
        }}))
        compose = ["docker", "compose", "--project-name", "hall-test-" + secrets.token_hex(5),
                   "--env-file", os.devnull, "-f", str(config)]

        def endpoint(name, port):
            host = subprocess.check_output([*compose, "port", name, port], text=True).strip()
            if not host.startswith("127.0.0.1:"):
                raise RuntimeError("Non-local test service")
            return host

        try:
            subprocess.run([*compose, "up", "--wait", "--wait-timeout", "145"], check=True)
            yield {
                "DATABASE_URL": f"mysql+pymysql://tester:{key}@{endpoint('mysql','3306')}/test_hall?charset=utf8mb4",
                "REDIS_URL": f"redis://:{key}@{endpoint('redis','6379')}/0",
                "GAME_HALL_SIGNING_SECRET": secrets.token_hex(36),
                "LOG_DIR": scratch, "PYTHONDONTWRITEBYTECODE": "1",
                "GAME_HALL_RELEASE_DIR": str(Path(scratch, "ctl")),
                "GAME_HALL_RELEASE_CONTROL": "1", "PATH": os.environ["PATH"],
                "HOME": scratch, "LANG": "en_US.UTF-8",
            }
        finally:
            subprocess.run([*compose, "down", "-v", "--timeout", "8"], check=True)


def test_server(env, validation):
    python = [sys.executable, "-m"]
    subprocess.run([*python, "alembic", "-c", "backend/alembic.ini", "upgrade", "head"],
                   env=env, check=True)
    subprocess.run([*python, "backend.app.room_state", "init-empty"], env=env, check=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    process = subprocess.Popen([*python, "uvicorn", "backend.app.main:app", "--port", str(port),
                                "--host", "127.0.0.1", "--no-access-log"], env=env)
    try:
        for _ in range(80):
            if process.poll() is not None:
                raise RuntimeError("Isolated application exited")
            try:
                with urllib.request.urlopen(base + "/api/health", timeout=2):
                    break
            except OSError:
                time.sleep(.5)
        else:
            raise TimeoutError("Isolated server failed readiness")
        for suite in validation:
            subprocess.run(["npm", "--prefix", "frontend", "run", "smoke:" + suite],
                           env={**env, "ARCADE_SMOKE_URL": base}, check=True, timeout=600)
    finally:
        process.terminate()
        try:
            process.wait(35)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            raise


if __name__ == "__main__":
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--suite", choices=["rooms", "arcade"])
    suite = parser.parse_args().suite
    with isolated_services() as local_env:
        test_server(local_env, [suite] if suite else ["rooms", "arcade"])
