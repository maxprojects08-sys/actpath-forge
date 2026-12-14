"""The compliance plan asks for every duty (all_duties), not the first 12 the panels show."""

from __future__ import annotations

from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)


def test_all_duties_returns_every_duty_for_the_compliance_plan() -> None:
    body = {"description": "We build an AI tool that ranks job applicants and sell it to employers.", "role": "provider"}
    short = client.post("/api/forge/classify", json=body).json()
    full = client.post("/api/forge/classify", json={**body, "all_duties": True}).json()
    assert short["duty_count"] == full["duty_count"] > 12
    assert len(short["duties"]) == 12
    assert len(full["duties"]) == full["duty_count"]
    assert [d["id"] for d in full["duties"]] == full["duty_ids"]
