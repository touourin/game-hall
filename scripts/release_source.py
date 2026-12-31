"""GitHub trust checks shared by the CI resolver and the read-only host poller."""
from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import re
import urllib.error
import urllib.request
import zipfile
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

MAIN = "touourin/game-hall"
COMMUNITY = "touourin/game-hall-community-games"
IMAGE = "ghcr.io/" + MAIN
BUILD = "release.yml"
FORCE = "force-release.yml"
ROOT = Path(__file__).resolve().parents[1]
TTL = 120
FIELDS = ("number", "main", "community", "image", "migration", "plugins")


class Rejected(ValueError):
    pass


def require(value, reason):
    if not value:
        raise Rejected(reason)


def sha(value):
    require(isinstance(value, str) and re.fullmatch("[0-9a-f]{40}", value), "invalid commit")
    return value


def timestamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Github:
    def __init__(self, token):
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect)

    def get(self, repo, path, *, archive=False):
        require(repo in (MAIN, COMMUNITY), "unknown repository")
        request = urllib.request.Request(f"https://api.github.com/repos/{repo}/{path}", headers={
            "User-Agent": "game-hall-release", "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {self.token}", "X-GitHub-Api-Version": "2022-11-28",
        })
        try:
            with self.opener.open(request, timeout=12) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if not archive or error.code != 302:
                raise
            # Never forward credentials to the signed blob URL.
            url = error.headers["Location"]
            parsed = urlsplit(url)
            require(parsed.scheme == "https" and parsed.hostname and
                    parsed.hostname.endswith((".blob.core.windows.net", ".actions.githubusercontent.com",
                                              ".githubusercontent.com")), "untrusted artifact URL")
            with self.opener.open(url, timeout=15) as response:
                return response.read(65537)

    def head(self, repo):
        return sha(self.get(repo, "branches/main")["commit"]["sha"])

    def order(self, repo, before, after):
        if sha(before) == sha(after):
            return "identical"
        return self.get(repo, f"compare/{before}...{after}?per_page=1")["status"]

    def merged(self, repo, commit):
        require(self.order(repo, sha(commit), self.head(repo)) in ("ahead", "identical"),
                "commit not reachable from main")
        prs = self.get(repo, f"commits/{commit}/pulls")
        require(any(p["merged_at"] and p["merge_commit_sha"] == commit
                    and p["base"]["ref"] == "main" and p["base"]["repo"]["full_name"] == repo
                    for p in prs), "commit is not the result of a merged pull request")

    def runs(self, workflow):
        return self.get(MAIN, f"actions/workflows/{workflow}/runs?branch=main&status=success&per_page=30")["workflow_runs"]

    def trusted(self, run, workflow):
        require(run["repository"]["full_name"] == run["head_repository"]["full_name"] == MAIN
                and run["repository"]["id"] == run["head_repository"]["id"] == 1318263237
                and run["head_branch"] == "main" and run["conclusion"] == "success"
                and run["status"] == "completed" and run["path"] == ".github/workflows/" + workflow
                and run["run_attempt"] == 1, "untrusted workflow run")
        path = run["path"]
        file = self.get(MAIN, f"contents/{path}?ref={sha(run['head_sha'])}")
        require(base64.b64decode(file["content"]) == (ROOT / path).read_bytes(),
                "workflow differs from installed trust policy")

    def force(self, run, now):
        actual = self.get(MAIN, f"actions/runs/{int(run['id'])}")
        require(all(run[k] == actual[k] for k in ("id", "created_at", "head_sha", "run_attempt")),
                "request changed while pending")
        run = actual
        self.trusted(run, FORCE)
        actor = run["actor"]
        require(run["event"] == "workflow_dispatch" and actor["type"] == "User"
                and actor["id"] == run["triggering_actor"]["id"]
                and actor["login"] == run["triggering_actor"]["login"]
                and re.fullmatch(r"[A-Za-z0-9-]+", actor["login"])
                and self.head(MAIN) == run["head_sha"], "untrusted actor or stale main")
        require(0 <= now - timestamp(run["created_at"]) <= TTL, "expired request")
        jobs = self.get(MAIN, f"actions/runs/{int(run['id'])}/attempts/1/jobs")["jobs"]
        require(len(jobs) == 1 and jobs[0]["name"] == "Confirm disconnection"
                and jobs[0]["conclusion"] == "success"
                and any(s["name"] == "Confirmed" and s["conclusion"] == "success"
                        for s in jobs[0]["steps"]), "missing explicit confirmation")
        permission = self.get(MAIN, f"collaborators/{actor['login']}/permission")
        require(permission["user"]["id"] == actor["id"] and
                permission["permission"] in {"write", "admin", "maintain"}, "write permission required")

    def candidate(self, run, app_login):
        self.trusted(run, BUILD)
        require(run["event"] == "push" or (
            run["event"] == "workflow_dispatch" and run["actor"]["type"] == "Bot"
            and run["actor"]["login"] == app_login), "untrusted source")
        ident = int(run["id"])
        artifacts = self.get(MAIN, f"actions/runs/{ident}/artifacts?name=release")["artifacts"]
        require(len(artifacts) == 1 and not artifacts[0]["expired"] and
                artifacts[0]["workflow_run"]["id"] == ident, "missing release receipt")
        artifact = artifacts[0]
        data = self.get(MAIN, f"actions/artifacts/{int(artifact['id'])}/zip", archive=True)
        require(len(data) <= 65536 and "sha256:" + hashlib.sha256(data).hexdigest() == artifact["digest"],
                "artifact digest mismatch")
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                require(z.namelist() == ["release.json"] and z.infolist()[0].file_size < 32768, "invalid receipt")
                record = json.loads(z.read("release.json"))
        except (zipfile.BadZipFile, RuntimeError, json.JSONDecodeError) as error:
            raise Rejected("damaged receipt") from error
        validate(record)
        require(record["number"] == run["run_number"] and record["main"] == run["head_sha"]
                and record["run"] == ident and record["checks"] == "passed"
                and record["source"] == (MAIN if run["event"] == "push" else COMMUNITY), "receipt mismatch")
        self.merged(MAIN, record["main"])
        self.merged(COMMUNITY, record["community"])
        return {k: record[k] for k in FIELDS}


def validate(record):
    require(isinstance(record, dict) and all(k in record for k in FIELDS), "incomplete receipt")
    sha(record["main"])
    sha(record["community"])
    require(type(record["number"]) is int and record["number"] > 0
            and isinstance(record["image"], str) and isinstance(record["migration"], str)
            and re.fullmatch(re.escape(IMAGE) + r"@sha256:[0-9a-f]{64}", record["image"])
            and re.fullmatch(r"[a-zA-Z0-9_]{1,64}", record["migration"])
            and isinstance(record["plugins"], list) and record["plugins"]
            and all(isinstance(p, str) and re.fullmatch(r"plugin-[a-z0-9-]{1,25}", p) for p in record["plugins"])
            and sorted(set(record["plugins"])) == record["plugins"],
            "invalid release metadata")


def resolve(api, env):
    require(env["GITHUB_REPOSITORY"] == MAIN and env["GITHUB_REF"] == "refs/heads/main"
            and env["GITHUB_RUN_ATTEMPT"] == "1", "invalid build context")
    main = sha(env["GITHUB_SHA"])
    if env["GITHUB_EVENT_NAME"] == "push":
        community = api.head(COMMUNITY)
    else:
        require(env["GITHUB_EVENT_NAME"] == "workflow_dispatch"
                and env["GITHUB_ACTOR"] == env["RELEASE_APP_LOGIN"]
                and env["GITHUB_ACTOR"].endswith("[bot]"), "invalid notification")
        community = sha(env["COMMUNITY_SHA"])
        # An older notification must not reserve a later build number for an
        # obsolete pair. Its successor already has a separate merge event.
        require(community == api.head(COMMUNITY), "superseded community notification")
    api.merged(MAIN, main)
    api.merged(COMMUNITY, community)
    return main, community


if __name__ == "__main__":
    main, community = resolve(Github(os.environ["GH_TOKEN"]), os.environ)
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print(f"main={main}\ncommunity={community}", file=output)
