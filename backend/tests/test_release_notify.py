import base64
import json
import socket
import socketserver
import tempfile
import threading
import time
from pathlib import Path
from unittest.mock import Mock

import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from scripts import release_notify as notify


MAIN, COMMUNITY = notify.REPOS
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def encode(value):
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def signed(repo=MAIN, force=False, header=None, **claims):
    now = int(time.time())
    path = "force-release.yml" if force else "release.yml"
    data = {
        "repository": repo, "repository_id": notify.REPOS[repo], "repository_owner": "touourin",
        "repository_owner_id": "101259523", "repository_visibility": "public",
        "iss": "https://token.actions.githubusercontent.com", "aud": notify.AUDIENCE,
        "ref": notify.REF, "ref_type": "branch", "runner_environment": "github-hosted",
        "sub": f"repo:{repo}:ref:{notify.REF}", "actor": "operator",
        "workflow_ref": f"{repo}/.github/workflows/{path}@{notify.REF}",
        "sha": "f" * 40, "workflow_sha": "f" * 40, "run_id": "3543", "run_attempt": "1",
        "event_name": "workflow_dispatch" if force else "push",
        "iat": now, "nbf": now - 600, "exp": now + 300, **claims,
    }
    head = {"kid": "test", "alg": "RS256", "typ": "JWT", **(header or {})}
    parts = ".".join(encode(json.dumps(obj).encode()) for obj in (head, data))
    sig = KEY.sign(parts.encode(), padding.PKCS1v15(), hashes.SHA256())
    return parts + "." + encode(sig)


@pytest.fixture(autouse=True)
def keys(monkeypatch):
    fetch = Mock(return_value={"test": KEY.public_key()})
    monkeypatch.setattr(notify, "fetch_keys", fetch)
    monkeypatch.setattr(notify, "KEYS", notify.Keys())
    return fetch


@pytest.mark.parametrize("repo,force", [(MAIN, False), (COMMUNITY, False), (MAIN, True)])
def test_only_authenticated_claims_enter_queue(tmp_path, repo, force):
    inbox = tmp_path / "inbox"
    inbox.mkdir()
    token = signed(repo, force)
    assert notify.enqueue(inbox, token) == 202
    path, = inbox.iterdir()
    assert path.name == f"{notify.REPOS[repo]}-3543.json"
    assert path.stat().st_mode & 0o777 == 0o600
    data = json.loads(path.read_text())
    assert data.pop("jwt") == token
    assert notify.verify(token) == data == {
        "repository": repo, "mode": "github" if force else "automatic",
        "sha": "f" * 40, "actor": "operator", "issued": data["issued"],
        "run_id": 3543, "run_attempt": 1,
    }
    path.unlink()
    assert notify.enqueue(inbox, signed(repo, force)) == 200
    assert not list(inbox.iterdir())
    assert not (tmp_path / "seen" / path.name).read_bytes()


@pytest.mark.parametrize("repo,subject", [
    (MAIN, "touourin@101259523/game-hall@1318263237"),
    (COMMUNITY, "touourin@101259523/game-hall-community-games@1323509188"),
])
def test_immutable_subject_still_requires_exact_workflow(repo, subject):
    sub = f"repo:{subject}:ref:refs/heads/main"
    workflow = f"{repo}/.github/workflows/release.yml@refs/heads/main"
    assert notify.verify(signed(repo, sub=sub, job_workflow_ref=workflow))["repository"] == repo
    for changes in ({"sub": sub.replace("101259523", "1")}, {"sub": sub.replace("@13", "@99")},
                    {"sub": sub, "workflow_ref": workflow.replace(repo, "other/repo")}):
        with pytest.raises(ValueError):
            notify.verify(signed(repo, **changes))


@pytest.mark.parametrize("changes", [
    {"force": True, "actor": "github-actions[bot]"},
    {"repo": COMMUNITY, "force": True}, {"run_attempt": "2"}, {"ref": "refs/heads/feature"},
    {"iss": "https://example.org"}, {"aud": "https://example.org"}, {"sub": "repo:fork"},
    {"repository_owner_id": "0"}, {"repository_id": notify.REPOS[COMMUNITY]},
    {"repository": "fork/game-hall"}, {"runner_environment": "self-hosted"},
    {"workflow_sha": "a" * 40}, {"job_workflow_ref": "fork/workflow"}, {"job_workflow_sha": "a" * 40},
    {"workflow_ref": f"{MAIN}/.github/workflows/force-release.yml@{notify.REF}"},
    {"event_name": "pull_request"}, {"event_name": "workflow_dispatch"}, {"run_id": "../42"},
    {"header": {"alg": "none"}}, {"header": {"kid": "other"}}, {"header": {"crit": ["x"]}},
    {"exp": 1}, {"nbf": 9000000000}, {"iat": 9000000000}, {"iat": 1},
])
def test_other_contexts_are_denied(changes):
    with pytest.raises(ValueError):
        notify.verify(signed(**changes))


def test_invalid_signature_and_key_refresh_limit(keys):
    first, second = signed(), signed(actor="other")
    with pytest.raises(ValueError):
        notify.verify(first.rsplit(".", 1)[0] + "." + second.rsplit(".", 1)[1])
    for i in range(3):
        with pytest.raises(ValueError):
            notify.verify(signed(header={"kid": str(i)}))
    keys.assert_called_once()


def test_jwks_outage_fails_closed(keys):
    keys.side_effect = OSError
    for _ in range(2):
        with pytest.raises(OSError):
            notify.verify(signed())
    keys.assert_called_once()


def test_private_socket_accepts_only_empty_authenticated_posts(tmp_path):
    token = signed()
    # Keep the Unix address under the platform-specific path length limit.
    with tempfile.TemporaryDirectory(dir="/tmp") as runtime, socketserver.UnixStreamServer(
        str(Path(runtime) / "notify"), notify.Notify
    ) as server:
        server.inbox = tmp_path / "inbox"
        server.inbox.mkdir()
        thread = threading.Thread(target=server.serve_forever, args=(0.01,))
        thread.start()

        def post(auth, length=0, path=notify.ROUTE):
            request = (f"POST {path} HTTP/1.1\r\nHost: local\r\nAuthorization: Bearer {auth}\r\n"
                       f"Content-Length: {length}\r\n\r\n")
            with socket.socket(socket.AF_UNIX) as client:
                client.settimeout(3)
                client.connect(server.server_address)
                client.sendall(request.encode())
                return int(client.recv(512).split()[1])

        try:
            assert post(token, path="/other") == 404
            assert post(token, length=2) == 400
            assert post(token + "\r\nAuthorization: Bearer " + token) == 403
            assert post("garbage") == 403
            assert post("z" * 9000) == 403
            assert not list(server.inbox.iterdir())
            assert post(token) == 202
            assert post(token) == 200
        finally:
            server.shutdown()
            thread.join()
