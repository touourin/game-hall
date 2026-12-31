"""Versioned output shared by the server and the host-side release script."""

import re


# Vite uses eight base64url characters. Deepwild emits a SHA-256 prefix.
FINGERPRINTED_ASSET = re.compile(
    r"/assets/(?:[^/\\]+-[a-zA-Z0-9_-]{8}\.[a-zA-Z0-9]+|deepwild-[a-f0-9]{16}\.html)"
)
