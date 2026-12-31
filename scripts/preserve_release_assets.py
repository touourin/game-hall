#!/usr/bin/env python3
"""Retain hashed frontend assets without starting the image or replacing old files."""

from __future__ import annotations

import argparse
import filecmp
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.frontend_assets import FINGERPRINTED_ASSET


def publish_assets(source: Path, destination: Path) -> int:
    files = []
    for entry in source.iterdir():
        if entry.is_symlink() or not entry.is_file():
            raise ValueError(f"Unexpected asset type: {entry.name}")
        if not FINGERPRINTED_ASSET.fullmatch("/assets/" + entry.name):
            raise ValueError(f"Unexpected unversioned asset: {entry.name}")
        target = destination / entry.name
        if target.is_symlink() or (target.exists() and not filecmp.cmp(entry, target, shallow=False)):
            raise ValueError(f"Asset collision: {entry.name}")
        files.append((entry, target))
    if not files:
        raise ValueError("Missing versioned frontend assets")
    for entry, target in files:
        if not target.exists():
            entry.chmod(0o644)
            os.link(entry, target)
    return len(files)


def preserve(image: str, directory: Path) -> int:
    destination = directory / "assets"
    for path in (directory, destination):
        if path.is_symlink():
            raise ValueError(f"Refusing symlink: {path}")
        path.mkdir(exist_ok=True)
        path.chmod(0o755)
    with TemporaryDirectory(dir=directory) as staging:
        container = subprocess.check_output(
            ["docker", "create", "--pull=never", "--", image], text=True,
        ).strip()
        try:
            subprocess.run(
                ["docker", "cp", f"{container}:/app/frontend/dist/assets/.", staging],
                check=True,
            )
        finally:
            subprocess.run(["docker", "rm", "--volumes", container], check=True, stdout=subprocess.DEVNULL)
        return publish_assets(Path(staging), destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", required=True)
    parser.add_argument("--directory", type=Path, required=True)
    args = parser.parse_args()
    print(f"Verified {preserve(args.image, args.directory)} versioned frontend assets")
