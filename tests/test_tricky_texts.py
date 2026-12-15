"""Regression cases for tricky text submitted to the Forge classifier."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app

CASES = json.loads((Path(__file__).parent / "fixtures" / "tricky_texts.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as session:
        yield session


@pytest.mark.parametrize("case", [
    pytest.param(case, id=case["id"], marks=pytest.mark.xfail(
        strict=True, raises=AssertionError, reason=case["known_failure"],
    ) if "known_failure" in case else ())
    for case in CASES
])
def test_tricky_text(case, client):
    response = client.post("/api/forge/classify", json={
        "title": case["title"], "description": case["text"], "role": case["role"], "answers": {},
    })
    response.raise_for_status()
    result = response.json()
    outcome = (result.get("verdict") or {}).get("label", result["status"])
    assert outcome in case["allowed"], (outcome, case["allowed"], result.get("question"))
