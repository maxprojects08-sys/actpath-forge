"""Request guards for the public API: a body size cap and a per-client rate limit.

The API is public (the Forge app calls it through Atlassian's egress proxy, and judges may call it directly), so
every POST is capped in size and each client address gets a token bucket. The limiter is per process: on Vercel
each function instance keeps its own buckets, which is enough to stop a single noisy client without a shared store.
Limits are generous because Forge traffic from many sites can share a few egress addresses.
"""

from __future__ import annotations

import os
import threading
import time
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

MAX_BODY_BYTES = int(os.getenv("ACTPATH_MAX_BODY_BYTES", str(64 * 1024)))
RATE_PER_MINUTE = int(os.getenv("ACTPATH_RATE_PER_MINUTE", "240"))  # 0 turns the limit off (the test suite does)
BURST = int(os.getenv("ACTPATH_RATE_BURST", "60"))
MAX_TRACKED_CLIENTS = 10_000


class TokenBuckets:
    """Thread-safe token buckets keyed by client address."""

    def __init__(self, rate_per_minute: int, burst: int, clock: Any = time.monotonic) -> None:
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


def client_key(request: Request) -> str:
    """The calling address: the first X-Forwarded-For hop set by Vercel's edge, else the socket peer."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _error(status: int, message: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"message": message}, "cypher_queries": 0}, headers=headers)


async def guard_request(request: Request, call_next: Any) -> Any:
    """Reject oversized POST bodies (413) and clients over the rate limit (429) before any work is done."""
    if request.method == "POST":
        length = request.headers.get("content-length")
        if length is not None and (not length.isdigit() or int(length) > MAX_BODY_BYTES):
            return _error(413, f"Request body is larger than {MAX_BODY_BYTES // 1024} KB.")
        if length is None:
            body = await request.body()
            if len(body) > MAX_BODY_BYTES:
                return _error(413, f"Request body is larger than {MAX_BODY_BYTES // 1024} KB.")
    if RATE_PER_MINUTE and request.url.path.startswith("/api/") and request.url.path != "/api/health":
        wait = buckets.take(client_key(request))
        if wait:
            retry = max(1, int(wait + 0.999))
            return _error(429, f"Too many requests. Try again in {retry} s.", {"Retry-After": str(retry)})
    return await call_next(request)
