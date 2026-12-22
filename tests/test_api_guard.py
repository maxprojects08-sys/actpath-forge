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
    assert client.get("/api/health", headers=headers).status_code == 200  # the health does not count for the minute


def test_a_script_that_never_stops_is_slowed_down_after_an_hours_worth(monkeypatch):
    now = [0.0]
    monkeypatch.setattr(guard, "RATE_PER_MINUTE", 600)
    monkeypatch.setattr(guard, "buckets", guard.TokenBuckets(rate_per_minute=600, burst=120, clock=lambda: now[0]))
    monkeypatch.setattr(guard, "hourly_buckets", guard.TokenBuckets(rate_per_minute=60, burst=5, clock=lambda: now[0]))
    script, visitor = {"x-forwarded-for": "203.0.113.9"}, {"x-forwarded-for": "203.0.113.10"}
    assert [client.get("/api/health", headers=script).status_code for _ in range(6)] == [200] * 5 + [429]
    refused = client.get("/api/demos", headers=script)
    assert refused.status_code == 429 and refused.headers["retry-after"] == "1"
    assert client.get("/api/demos", headers=visitor).status_code == 200  # other clients are unaffected
    now[0] += 1.0
    assert client.get("/api/demos", headers=script).status_code == 200


def test_the_limit_per_hour_leaves_room_for_many_sites_and_stays_below_the_one_per_minute():
    # One backlog X-ray of 80 work items sends about 100 requests, and all sites share a few addresses.
    assert guard.hourly_buckets.burst >= 30 * 100
    # A check computes for about 50 ms, so a script that never stops keeps the service busy a twentieth of the time.
    assert guard.hourly_buckets.rate * 0.05 <= 0.05


def test_health_reports_deployment_metadata(monkeypatch):
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef")
    monkeypatch.setenv("VERCEL_REGION", "fra1")
    data = client.get("/api/health").json()
    assert data["ok"] is True and data["commit"] == "0123456"
    assert data["region"] == "fra1" and data["api_version"]
