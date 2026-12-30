"""Aggregate SSH authentication events locally. Never change access rules."""

from __future__ import annotations

import json
import re
import subprocess
from collections import defaultdict, deque

EVENT = re.compile(
    r"^(Failed password|Accepted \S+) for (?:invalid user )?(\S+) "
    r"from ([\da-fA-F:.]+) port \d+"
)
WINDOW = 600
THRESHOLD = 5


class Alerts:
    def __init__(self) -> None:
        self.failures: deque[tuple[int, str, str]] = deque()
        self.sources: dict[str, int] = defaultdict(int)
        self.users: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
        self.reported: dict[tuple[str, str], int] = {}

    def observe(self, ts: int, message: str) -> list[str]:
        event = EVENT.match(message)
        if not event:
            return []
        while self.failures and self.failures[0][0] <= ts - WINDOW:
            _, user, ip = self.failures.popleft()
            self.sources[ip] -= 1
            if not self.sources[ip]:
                del self.sources[ip]
            self.users[user][ip] -= 1
            if not self.users[user][ip]:
                del self.users[user][ip]
            if not self.users[user]:
                del self.users[user]
        kind, user, ip = event.groups()
        if kind.startswith("Accepted"):
            attempts = self.users.get(user, {}).get(ip, 0)
            if attempts:
                return [f"success_after_failure src={ip} user={user!r} failures={attempts} method={kind.split()[1]}"]
            return []
        self.failures.append((ts, user, ip))
        self.sources[ip] += 1
        self.users[user][ip] += 1
        alerts = []
        for category, key, count in (
            ("repeated_failures", ip, self.sources[ip]),
            ("multiple_sources", user, len(self.users[user])),
        ):
            if count < THRESHOLD:
                continue
            if self.reported.get((category, key), -WINDOW) > ts - WINDOW:
                continue
            self.reported = {k: v for k, v in self.reported.items() if v > ts - WINDOW}
            self.reported[category, key] = ts
            alerts.append(f"{category} subject={key!r} count={count} window_seconds={WINDOW}")
        return alerts


def main() -> None:
    events = Alerts()
    with subprocess.Popen(
        ["journalctl", "-u", "ssh.service", "--follow", "--since=-10min", "--output=json",
         "--output-fields=MESSAGE,__REALTIME_TIMESTAMP,_COMM", "--no-pager"],
        stdout=subprocess.PIPE, text=True,
    ) as journal:
        assert journal.stdout is not None
        for line in journal.stdout:
            record = json.loads(line)
            if record.get("_COMM") not in {"sshd", "sshd-session"}:
                continue
            for alert in events.observe(int(record["__REALTIME_TIMESTAMP"]) // 1_000_000,
                                        record.get("MESSAGE", "")):
                print("<4>" + alert, flush=True)
    raise SystemExit("SSH journal stream ended")


if __name__ == "__main__":
    main()
