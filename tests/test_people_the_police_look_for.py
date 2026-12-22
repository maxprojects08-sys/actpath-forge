"""The police look for somebody in a crowd: live it is a banned practice, afterwards from a recording it is high-risk."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)


def _answer(text: str) -> dict:
    answer = client.post("/api/forge/classify", json={"description": f"AI tool\n\n{text}", "role": "deployer"})
    assert answer.status_code == 200
    return answer.json()


@pytest.mark.parametrize("text", [
    "AI that recognises wanted people on street cameras in real time for the police",
    "AI spots wanted criminals on live CCTV for the police",
    "real time identification of suspects with police body cameras",
])
def test_live_it_is_a_banned_practice(text: str) -> None:
    answer = _answer(text)
    assert answer["verdict"]["label"] == "PROHIBITED"
    assert "5(1)(h)" in str(answer)


@pytest.mark.parametrize("text", [
    "AI that identifies protesters from video afterwards for the police",
    "police want to identify rioters from CCTV footage",
    "AI that recognises hooligans on stadium cameras",
    "AI that identifies suspects from photos for the police",
])
def test_afterwards_it_is_high_risk(text: str) -> None:
    assert _answer(text)["verdict"]["label"] == "HIGH-RISK"


@pytest.mark.parametrize("text", [
    "AI that identifies suspects in a murder mystery video game",
    "AI that counts protesters in a photo",
    "AI that blurs the faces of suspects in police video before publication",
    "AI that recognises demonstrators' placards for a museum photo archive",
    "live captions for police press videos",
    "AI that finds most wanted products in our photos",
])
def test_nobody_is_identified(text: str) -> None:
    assert (_answer(text)["verdict"] or {}).get("label") not in {"PROHIBITED", "HIGH-RISK"}
