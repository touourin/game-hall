"""Verify pushed Actions events against the two public repositories."""
from __future__ import annotations

import base64
import json
import re
import urllib.request
from datetime import datetime
from pathlib import Path

MAIN = "touourin/game-hall"
COMMUNITY = "touourin/game-hall-community-games"
IMAGE = "game-hall-candidate"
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
    def __init__(self):
        self.opener = urllib.request.build_opener(NoRedirect)

    def get(self, repo, path):
        require(repo in (MAIN, COMMUNITY), "unknown repository")
        request = urllib.request.Request(f"https://api.github.com/repos/{repo}/{path}", headers={
            "User-Agent": "game-hall-release", "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        })
        with self.opener.open(request, timeout=12) as response:
            return json.load(response)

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

    def authenticate(self, event):
        # Only accept the exact, locally reviewed workflow, not just its filename.
        repo, commit = event["repository"], sha(event["sha"])
        ident = int(event["run_id"])
        forced = event["mode"] == "github"
        require(repo in (MAIN, COMMUNITY) and (not forced or repo == MAIN), "invalid source")
        path = ".github/workflows/" + (FORCE if forced else BUILD)
        run = self.get(repo, f"actions/runs/{ident}")
        require(run["id"] == ident and run["run_attempt"] == event["run_attempt"] == 1
                and run["head_branch"] == "main" and run["head_sha"] == commit
                and run["repository"]["full_name"] == run["head_repository"]["full_name"] == repo
                and run["path"] == path and run["actor"]["login"] == event["actor"]
                and run["event"] == ("workflow_dispatch" if forced else "push")
                and (run["status"] == "in_progress" or
                     (run["status"] == "completed" and run["conclusion"] == "success")),
                "untrusted workflow run")
        workflow = self.get(repo, f"contents/{path}?ref={commit}")
        require(workflow["type"] == "file" and workflow["encoding"] == "base64"
                and base64.b64decode(workflow["content"]) == (ROOT / path).read_bytes(),
                "workflow differs from reviewed version")
        jobs = self.get(repo, f"actions/runs/{ident}/attempts/1/jobs")["jobs"]
        passed = [job["name"] for job in jobs if job["conclusion"] == "success"]
        if forced:
            require(run["actor"]["type"] == "User" and
                    run["actor"]["id"] == run["triggering_actor"]["id"] and
                    "Confirm disconnection" in passed and self.head(MAIN) == commit,
                    "unconfirmed or stale force request")
            return run
        pairs = [match.groups() for name in passed
                 if (match := re.fullmatch(r"Verified ([a-f0-9]{40}) ([a-f0-9]{40})", name))]
        require(len(pairs) == 1 and pairs[0][int(repo == COMMUNITY)] == commit,
                "missing tests for this pair")
        return dict(zip(("main", "community"), pairs[0]))


def validate(record):
    require(isinstance(record, dict) and all(k in record for k in FIELDS), "incomplete receipt")
    sha(record["main"])
    sha(record["community"])
    require(type(record["number"]) is int and record["number"] > 0
            and isinstance(record["image"], str) and isinstance(record["migration"], str)
            and re.fullmatch(re.escape(IMAGE) + r":[0-9a-f]{64}", record["image"])
            and re.fullmatch(r"[a-zA-Z0-9_]{1,64}", record["migration"])
            and isinstance(record["plugins"], list) and record["plugins"]
            and all(isinstance(p, str) and re.fullmatch(r"plugin-[a-z0-9-]{1,25}", p) for p in record["plugins"])
            and sorted(set(record["plugins"])) == record["plugins"],
            "invalid release metadata")
