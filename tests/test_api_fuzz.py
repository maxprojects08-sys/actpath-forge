"""T64 reconstructed: 500 individual seeded in-process public API contracts.

No network service, changed engine, real user records or new dependency. Expected
HTTP statuses follow the checked-in request models and request body guard.
"""
from __future__ import annotations

import json
import random

import pytest
from fastapi.testclient import TestClient

from api import guard
from api.index import app

SEED = 20261217
ROUTES = (
    ("/api/intake", {"description": "A machine learning spam filter."}),
    ("/api/forge/classify", {"description": "A machine learning spam filter.", "role": "deployer"}),
    ("/api/screen", {"profile": {"role": "deployer"}}),
    ("/api/timeline", {"profile": {"role": "deployer"}}),
    ("/api/what-if", {"profile": {"role": "deployer"}, "changes": {"role": "provider"}}),
    ("/api/explore/run", {"query_id": "invalid-query", "params": {}}),
)
ALPHABET = "é漢字🙂مرحباאבג\u200føñ"


def cases():
    rng = random.Random(SEED)
    for i in range(240):
        path, valid = ROUTES[i % len(ROUTES)]
        marker = f"unknown_{i}_{rng.getrandbits(32):08x}"
        yield pytest.param(path, {**valid, marker: i}, 422, "json", id=f"unknown-{i:03d}")
    for i in range(160):
        path, _ = ROUTES[i % len(ROUTES)]
        # Every body is an array, not the object the request model requires.
        body = [i, rng.getrandbits(32), {"text": rng.choice(ALPHABET)}]
        yield pytest.param(path, body, 422, "json", id=f"shape-{i:03d}")
    for i in range(60):
        path, _ = ROUTES[i % len(ROUTES)]
        body = json.dumps({"description": str(i) + "x" * (guard.MAX_BODY_BYTES + rng.randint(1, 150))})
        yield pytest.param(path, body.encode("utf8"), 413, "bytes", id=f"size-{i:03d}")
    for i in range(20):
        text = f"Request {i}: " + "".join(rng.choices(ALPHABET, k=12))
        yield pytest.param("/api/intake", {"description": text}, 200, "json", id=f"unicode-{i:03d}")
    for i in range(20):
        # Fixed date and neutral profile, no inferred legal facts. Compare all
        # returned duty IDs, verdict, and dates, not transport timing metadata.
        body = {"profile": {"system_name": f"Test filter {i}-{rng.getrandbits(24):06x}", "role": "deployer"},
                "as_of": "2026-12-17"}
        yield pytest.param("/api/screen", body, 200, "repeat", id=f"determinism-{i:03d}")


@pytest.fixture(scope="module")
def client():
    with TestClient(app, raise_server_exceptions=False) as instance:
        yield instance


def stable(value):
    """Exclude only observed wall-clock timing, not substantive results."""
    if isinstance(value, dict):
        return {key: stable(item) for key, item in value.items() if key not in {"elapsed_ms", "duration_ms", "ms", "total_ms"}}
    if isinstance(value, list):
        return [stable(item) for item in value]
    return value


@pytest.mark.parametrize("path,body,status,mode", list(cases()))
def test_seeded_public_contract(client, path, body, status, mode):
    if mode == "bytes":
        response = client.post(path, content=body, headers={"content-type": "application/json"})
    else:
        response = client.post(path, json=body)
    assert response.status_code == status, response.text[:800]
    assert response.status_code < 500
    payload = response.json()
    assert isinstance(payload, dict)
    if mode == "repeat":
        following = client.post(path, json=body)
        assert following.status_code == 200, following.text[:800]
        assert stable(following.json()) == stable(payload)
