"""Accept GitHub Actions notifications over Caddy's private Unix socket."""
from __future__ import annotations

import argparse
import base64
import http.client
import json
import os
import re
import socketserver
import tempfile
import time
from http.server import BaseHTTPRequestHandler
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa

ISSUER = "token.actions.githubusercontent.com"
ROUTE = "/_deploy/notify"
AUDIENCE = "https://departedspirit.com" + ROUTE
MAIN = "touourin/game-hall"
OWNER_ID = "101259523"
REPOS = {MAIN: "1318263237", MAIN + "-community-games": "1323509188"}
REF = "refs/heads/main"
MAX_TOKEN = 8192


def require(ok):
    if not ok:
        raise ValueError("invalid notification")


def decode(part: str) -> bytes:
    require(re.fullmatch(r"[A-Za-z0-9_-]+", part))
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


def fetch_keys():
    # A fixed HTTPS origin, no redirects, no token-supplied key URLs.
    connection = http.client.HTTPSConnection(ISSUER, timeout=6)
    try:
        connection.request("GET", "/.well-known/jwks")
        with connection.getresponse() as response:
            if response.status != 200:
                raise OSError("JWKS unavailable")
            keys = json.loads(response.read(131072))["keys"]
        return {
            key["kid"]: rsa.RSAPublicNumbers(
                int.from_bytes(decode(key["e"]), "big"),
                int.from_bytes(decode(key["n"]), "big"),
            ).public_key()
            for key in keys
            if key["alg"] == "RS256" and key["use"] == "sig" and key["kty"] == "RSA"
        }
    except (http.client.HTTPException, KeyError, TypeError, ValueError) as error:
        raise OSError("invalid JWKS") from error
    finally:
        connection.close()


class Keys:
    def __init__(self):
        self.keys, self.expiry, self.retry = {}, 0, 0

    def get(self, kid):
        now = time.monotonic()
        if now >= self.retry and (now >= self.expiry or kid not in self.keys):
            # Unknown key IDs must not trigger an outbound request per message.
            self.retry = now + 60
            self.keys = fetch_keys()
            self.expiry = now + 3600
        if now >= self.expiry or not self.keys:
            raise OSError("JWKS unavailable")
        require(kid in self.keys)
        return self.keys[kid]


KEYS = Keys()


def verify(token: str) -> dict:
    """Verify again in the worker. All other inbox fields are untrusted."""
    require(isinstance(token, str) and len(token) <= MAX_TOKEN)
    head, body, sig = token.split(".")
    try:
        header = json.loads(decode(head))
        require(header["alg"] == "RS256" and header["typ"] == "JWT" and "crit" not in header)
        require(re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", header["kid"]))
        signature, payload = decode(sig), decode(body)
        require(256 <= len(signature) <= 512)
        key = KEYS.get(header["kid"])
        key.verify(signature, f"{head}.{body}".encode(), padding.PKCS1v15(), hashes.SHA256())
        c = json.loads(payload)
        now = time.time()
        require(c["iss"] == f"https://{ISSUER}" and c["aud"] == AUDIENCE)
        require(all(type(c[k]) is int for k in ("iat", "nbf", "exp")))
        require(c["nbf"] <= now < c["exp"] <= c["iat"] + 600 and c["iat"] <= now + 10)
        repo, sha = c["repository"], c["sha"]
        require(REPOS[repo] == c["repository_id"] and c["repository_owner"] == "touourin"
                and c["repository_owner_id"] == OWNER_ID and c["repository_visibility"] == "public")
        owner, name = repo.split("/")
        immutable = f"{owner}@{OWNER_ID}/{name}@{REPOS[repo]}"
        require(c["sub"] in (f"repo:{repo}:ref:{REF}", f"repo:{immutable}:ref:{REF}"))
        require(c["ref"] == REF and c["ref_type"] == "branch" and c["runner_environment"] == "github-hosted")
        require(re.fullmatch("[a-f0-9]{40}", sha) and c["workflow_sha"] == sha)
        require(c["run_attempt"] == "1" and re.fullmatch("[1-9][0-9]{0,18}", c["run_id"]))
        require(re.fullmatch(r"[A-Za-z0-9_-]{1,64}(?:\[bot\])?", c["actor"]))
        force = c["event_name"] == "workflow_dispatch"
        require((force and repo == MAIN and re.fullmatch("[A-Za-z0-9-]+", c["actor"]))
                or c["event_name"] == "push")
        path = "force-release.yml" if force else "release.yml"
        workflow = f"{repo}/.github/workflows/{path}@{REF}"
        require(c["workflow_ref"] == workflow and c.get("job_workflow_ref", workflow) == workflow
                and c.get("job_workflow_sha", sha) == sha)
        return {"mode": "github" if force else "automatic", "repository": repo, "sha": sha,
                "run_id": int(c["run_id"]), "run_attempt": 1, "actor": c["actor"], "issued": c["iat"]}
    except (TypeError, KeyError, InvalidSignature, RecursionError) as error:
        raise ValueError("invalid notification") from error


def sync(path):
    fd = os.open(path, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def enqueue(inbox: Path, token: str) -> int:
    event = verify(token)
    name = f"{REPOS[event['repository']]}-{event['run_id']}.json"
    seen = inbox.parent / "seen"
    seen.mkdir(mode=0o700, exist_ok=True)
    if (seen / name).exists() or (inbox / name).exists():
        return 200
    if sum(1 for _ in inbox.glob("*.json")) >= 64:
        return 503
    # Only the private inbox receives a bearer token. Publish complete files
    # atomically, even if the worker wakes while the first bytes are written.
    f = tempfile.NamedTemporaryFile(dir=inbox, mode="w", delete=False)
    try:
        with f:
            json.dump(dict(event, jwt=token), f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(f.name, inbox / name)
        sync(inbox)
    finally:
        Path(f.name).unlink(missing_ok=True)
    (seen / name).touch(mode=0o600)
    sync(seen)
    for marker in seen.glob("*.json"):
        if marker.stat().st_mtime < time.time() - 86400:
            marker.unlink()
    return 202


class Notify(BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, *args):
        pass  # Never log bearer tokens, requests, or untrusted input.

    def do_POST(self):
        if self.path != ROUTE:
            status = 404
        elif self.headers.get_all("Content-Length", []) not in ([], ["0"]) or "Transfer-Encoding" in self.headers:
            status = 400
        else:
            try:
                auth, = self.headers.get_all("Authorization", [])
                require(auth.startswith("Bearer "))
                status = enqueue(self.server.inbox, auth[7:])
            except ValueError:
                status = 403
            except OSError:
                status = 503
        self.send_response_only(status)
        self.send_header("Content-Length", "0")
        self.end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--socket", type=Path, default=Path("/opt/game-hall/.maintenance/notify/notify.sock"))
    parser.add_argument("--inbox", type=Path, default=Path("/var/lib/game-hall-notify/inbox"))
    args = parser.parse_args()
    if os.geteuid() == 0:
        parser.error("run as the unprivileged notification user")
    os.umask(0o077)
    args.inbox.mkdir(mode=0o700, exist_ok=True)
    if args.socket.is_socket():
        args.socket.unlink()
    with socketserver.UnixStreamServer(str(args.socket), Notify) as server:
        server.inbox = args.inbox
        server.serve_forever()


if __name__ == "__main__":
    main()
