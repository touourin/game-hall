"""Read-only GHCR access. No production mount or container is created here."""
from __future__ import annotations

import base64
import http.client
import json
import shutil
import socket
import subprocess
import time
from pathlib import Path
from urllib.parse import urlencode

from scripts.release_source import IMAGE, require, validate

CONFIG = Path("/etc/game-hall-release")
MIN_FREE = 6 * 1024**3


class Engine(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(self.timeout)
        self.sock.connect("/var/run/docker.sock")


def verify_image(record):
    validate(record)
    info = json.loads(subprocess.check_output(
        ["docker", "image", "inspect", "--format", "{{json .}}", record["image"]],
        text=True, timeout=12, stderr=subprocess.DEVNULL,
    ))
    labels = info["Config"]["Labels"]
    require(record["image"] in info["RepoDigests"] and info["Os"] == "linux" and
            info["Architecture"] == "amd64" and labels["org.opencontainers.image.revision"] == record["main"]
            and labels["net.game-hall.community"] == record["community"] and
            labels["org.opencontainers.image.source"] == "https://github.com/touourin/game-hall",
            "image metadata differs from trusted receipt")


def pull(record, config=CONFIG):
    validate(record)
    auth = json.loads((config / "docker/config.json").read_text())["auths"]["ghcr.io"]["auth"]
    user, password = base64.b64decode(auth).decode().split(":", 1)
    require(user and password, "missing registry credentials")
    header = base64.urlsafe_b64encode(json.dumps({
        "username": user, "password": password, "serveraddress": "ghcr.io",
    }).encode()).decode()
    # The daemon pulls only the fixed GHCR repository and the attested digest.
    params = urlencode({"fromImage": IMAGE, "tag": record["image"].split("@")[1]})
    disk = subprocess.check_output(["docker", "info", "--format", "{{.DockerRootDir}}"],
                                   text=True, timeout=10).strip()
    initial = low = shutil.disk_usage(disk).free
    require(initial >= MIN_FREE, "insufficient staging space")
    begin = time.monotonic()
    layers, cached, complete = {}, set(), set()
    conn = Engine("localhost", timeout=90)
    try:
        conn.request("POST", "/v1.44/images/create?" + params, body=b"",
                     headers={"X-Registry-Auth": header})
        response = conn.getresponse()
        require(response.status == 200, f"registry pull failed ({response.status})")
        while line := response.readline(65536):
            message = json.loads(line)
            require("error" not in message, "registry layer transfer failed")
            layer, status = message.get("id"), message.get("status")
            if status == "Downloading":
                size = message.get("progressDetail", {}).get("current", 0)
                layers[layer] = max(size, layers.get(layer, 0))
            elif status == "Already exists":
                cached.add(layer)
            elif status in ("Pull complete", "Download complete"):
                complete.add(layer)
            low = min(low, shutil.disk_usage(disk).free)
            require(low >= MIN_FREE // 2 and time.monotonic() - begin < 1200, "pull budget exceeded")
    finally:
        conn.close()
    verify_image(record)
    return {"elapsed": round(time.monotonic() - begin, 2), "download_bytes_observed": sum(layers.values()),
            "downloaded_layers": len(complete), "cached_layers": len(cached),
            "minimum_free_bytes": low, "peak_disk_growth": initial - low}
