"""Body size cap, rate limit, clear validation errors and deployment metadata on /api/health."""

from __future__ import annotations

from fastapi.testclient import TestClient

from api import guard
from api.index import app

client = TestClient(app)


def test_oversized_body_is_rejected_before_parsing():
    response = client.post("/api/forge/classify", content=b"{" + b" " * (guard.MAX_BODY_BYTES + 1) + b"}",
                           headers={"content-type": "application/json"})
    assert response.status_code == 413
    assert "larger than" in response.json()["error"]["message"]


def test_validation_errors_name_the_field():
    response = client.post("/api/forge/classify", json={"description": ""})
    assert response.status_code == 422
    assert response.json()["error"]["message"].startswith("description:")


def test_token_bucket_limits_a_client_and_refills():
    now = [0.0]
    buckets = guard.TokenBuckets(rate_per_minute=60, burst=2, clock=lambda: now[0])
    assert buckets.take("a") == 0 and buckets.take("a") == 0
    assert buckets.take("a") > 0
    assert buckets.take("b") == 0  # other clients are unaffected
    now[0] += 1.0
    assert buckets.take("a") == 0


def test_rate_limited_client_gets_429_with_retry_after(monkeypatch):
    monkeypatch.setattr(guard, "RATE_PER_MINUTE", 60)
    monkeypatch.setattr(guard, "buckets", guard.TokenBuckets(rate_per_minute=60, burst=1))
    headers = {"x-forwarded-for": "203.0.113.9"}
    assert client.get("/api/demos", headers=headers).status_code == 200
    response = client.get("/api/demos", headers=headers)
    assert response.status_code == 429
    assert int(response.headers["retry-after"]) >= 1
    assert client.get("/api/health", headers=headers).status_code == 200  # health is never limited


def test_health_reports_deployment_metadata(monkeypatch):
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef")
    monkeypatch.setenv("VERCEL_REGION", "fra1")
    data = client.get("/api/health").json()
    assert data["ok"] is True and data["commit"] == "0123456"
    assert data["region"] == "fra1" and data["api_version"]
