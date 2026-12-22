"""Request guards for the public API: a body size cap and a per-client rate limit.

The API is public (the Forge app calls it through Atlassian's egress proxy, and judges may call it directly), so
every POST is capped in size and each client address gets a token bucket. Optionally (ACTPATH_FORGE_KEYS set),
/api/forge/ only answers callers that send the shared app key in X-ActPath-Key. The limiter is per process: on Vercel
each function instance keeps its own buckets, which is enough to stop a single noisy client without a shared store.
Limits are generous because Forge traffic from many sites shares a few egress addresses: to this API, several people
who use the app at the same moment look like one client. So there are two of them. The limit per minute keeps one client
from slowing down the others at one moment, the limit per hour does the same for a script that never stops.
"""

from __future__ import annotations

import hmac
import os
import threading
import time
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

MAX_BODY_BYTES = int(os.getenv("ACTPATH_MAX_BODY_BYTES", str(64 * 1024)))
RATE_PER_MINUTE = int(os.getenv("ACTPATH_RATE_PER_MINUTE", "600"))  # 0 turns the limit off (the test suite does)
BURST = int(os.getenv("ACTPATH_RATE_BURST", "120"))
RATE_PER_HOUR = int(os.getenv("ACTPATH_RATE_PER_HOUR", "3600"))  # an hour's worth may come at once; 0 turns it off
MAX_TRACKED_CLIENTS = 10_000


class TokenBuckets:
    """Thread-safe token buckets keyed by client address."""

    def __init__(self, rate_per_minute: float, burst: int, clock: Any = time.monotonic) -> None:
        self.rate = rate_per_minute / 60.0
        self.burst = float(burst)
        self.clock = clock
        self._buckets: dict[str, tuple[float, float]] = {}
        self._lock = threading.Lock()

    def take(self, key: str) -> float:
        """Spend one token. Returns 0 when allowed, else the seconds to wait before retrying."""
        now = self.clock()
        with self._lock:
            if len(self._buckets) > MAX_TRACKED_CLIENTS:
                self._buckets.clear()
            tokens, last = self._buckets.get(key, (self.burst, now))
            tokens = min(self.burst, tokens + (now - last) * self.rate)
            if tokens >= 1.0:
                self._buckets[key] = (tokens - 1.0, now)
                return 0.0
            self._buckets[key] = (tokens, now)
            return (1.0 - tokens) / self.rate if self.rate else 60.0


buckets = TokenBuckets(RATE_PER_MINUTE, BURST)
hourly_buckets = TokenBuckets(RATE_PER_HOUR / 60, RATE_PER_HOUR)


def client_key(request: Request) -> str:
    """The calling address: the first X-Forwarded-For hop set by Vercel's edge, else the socket peer."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _error(status: int, message: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"message": message}, "cypher_queries": 0}, headers=headers)


KEY_HEADER = "x-actpath-key"


def app_keys() -> list[str]:
    """Shared keys the Forge app may send, comma separated so a key can be rotated. Unset: no key is required.
    Read per request, so setting or clearing ACTPATH_FORGE_KEYS on Vercel needs only a redeploy, no code change."""
    return [key.strip() for key in os.getenv("ACTPATH_FORGE_KEYS", "").split(",") if key.strip()]


def key_accepted(request: Request) -> bool:
    keys = app_keys()
    if not keys or not request.url.path.startswith("/api/forge/"):
        return True
    sent = request.headers.get(KEY_HEADER, "")
    return any(hmac.compare_digest(sent.encode(), key.encode()) for key in keys)


async def guard_request(request: Request, call_next: Any) -> Any:
    """Reject oversized POST bodies (413), calls to /api/forge/ without the app key when one is configured (401),
    and clients over the rate limit (429) before any work is done."""
    if request.method == "POST":
        length = request.headers.get("content-length")
        if length is not None and (not length.isdigit() or int(length) > MAX_BODY_BYTES):
            return _error(413, f"Request body is larger than {MAX_BODY_BYTES // 1024} KB.")
        if length is None:
            body = await request.body()
            if len(body) > MAX_BODY_BYTES:
                return _error(413, f"Request body is larger than {MAX_BODY_BYTES // 1024} KB.")
    if not key_accepted(request):
        return _error(401, "This endpoint only answers the ActPath Forge app.")
    if RATE_PER_MINUTE and request.url.path.startswith("/api/"):
        client = client_key(request)
        # A panel asks for the health when it opens, to wake the service. That counts for the hour, never for the minute.
        wait = 0.0 if request.url.path == "/api/health" else buckets.take(client)
        if RATE_PER_HOUR and not wait:
            wait = hourly_buckets.take(client)
        if wait:
            retry = max(1, int(wait + 0.999))
            return _error(429, f"Too many requests. Try again in {retry} s.", {"Retry-After": str(retry)})
    return await call_next(request)
