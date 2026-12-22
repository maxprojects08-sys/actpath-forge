"""Everyday words that also have a second meaning raise no alarm, and the use that the Act names still does."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)


def _label(text: str) -> str | None:
    answer = client.post("/api/forge/classify", json={"description": f"AI tool\n\n{text}", "role": "deployer"})
    assert answer.status_code == 200
    return (answer.json()["verdict"] or {}).get("label")


@pytest.mark.parametrize("text", [
    "AI that detects stress cracks in the machines our workers use",
    "AI that shows students how happy numbers work in maths",
    "AI that writes a happy birthday card for each employee",
    "AI that rates staff canteen food",
    "AI that ranks the drivers in our formula 1 game",
    "AI that runs the power plant in our strategy game",
    "AI that helps me decide which visa I need for my trip to Japan",
    "IA qui reconnaît la race d'un chien à partir d'une photo",
    "IA qui renvoie un résumé et propose une réponse",
    # Recital 18: fatigue, "including … professional pilots or drivers", is a physical state and no emotion.
    "AI that detects tired drivers",
    "AI that detects tired students",
])
def test_a_second_meaning_raises_no_alarm(text: str) -> None:
    assert _label(text) not in ("PROHIBITED", "HIGH-RISK")


@pytest.mark.parametrize(("text", "label"), [
    ("AI camera that detects stress in the faces of our workers", "PROHIBITED"),
    ("AI camera that sees if our employees are happy at work", "PROHIBITED"),
    ("AI that ranks our drivers by how fast they deliver", "HIGH-RISK"),
    ("AI that runs the power plant of our city", "HIGH-RISK"),
    ("AI that decides which visa applicants are refused", "HIGH-RISK"),
    ("IA qui devine la race des clients à partir d'une photo", "PROHIBITED"),
])
def test_the_use_that_the_act_names_is_still_found(text: str, label: str) -> None:
    assert _label(text) == label
