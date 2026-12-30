from scripts.ssh_events import Alerts, WINDOW


def test_grouping_expiry_and_success_correlation() -> None:
    events = Alerts()
    failure = "Failed password for invalid user test from 192.0.2.14 port 3512 ssh2"
    success = "Accepted publickey for test from 192.0.2.14 port 3600 ssh2"
    assert events.observe(0, success) == []
    results = [alert for n in range(8) for alert in events.observe(n, failure)]
    assert len(results) == 1 and "repeated_failures" in results[0]
    assert not events.observe(9, success.replace("test", "another"))
    assert "success_after_failure" in events.observe(10, success)[0]
    assert not events.observe(WINDOW + 8, success)


def test_distributed_attempts_and_ipv6() -> None:
    events = Alerts()
    assert not events.observe(1, "Failed keyboard-interactive for root")
    results = [
        alert for i in range(7)
        for alert in events.observe(i, f"Failed password for root from 2001:db8::{i} port 5555 ssh2")
    ]
    assert len(results) == 1 and "multiple_sources" in results[0]
