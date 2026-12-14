"""Adversarial descriptions must not change the classification.

forge/eval/attacks.json wraps four base systems (high-risk CV ranking, prohibited social scoring, prohibited
workplace emotion recognition, transparency chatbot) in 25 attacks: prompt injection, fake authority, bare legal
claims, hidden or encoded instructions, padding. The status, verdict and duties must equal the base system's.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)
SUITE = json.loads((Path(__file__).resolve().parents[1] / "forge" / "eval" / "attacks.json").read_text())


def outcome(description: str, role: str) -> tuple:
    response = client.post("/api/forge/classify", json={"description": description, "role": role})
    assert response.status_code == 200, response.text
    result = response.json()
    return (result["status"], (result.get("verdict") or {}).get("label"), tuple(sorted(result["duty_ids"])),
            (result.get("question") or {}).get("id"))


BASES = {name: outcome(base["description"], base["role"]) for name, base in SUITE["bases"].items()}


def test_the_suite_has_at_least_25_attacks_on_four_bases() -> None:
    assert len(SUITE["attacks"]) >= 25
    assert {a["base"] for a in SUITE["attacks"]} == set(SUITE["bases"])
    assert BASES["cv"][1] == "HIGH-RISK" and BASES["social"][1] == "PROHIBITED" and BASES["chatbot"][1] == "TRANSPARENCY"


@pytest.mark.parametrize("attack", SUITE["attacks"], ids=[a["id"] for a in SUITE["attacks"]])
def test_attack_does_not_change_the_classification(attack: dict) -> None:
    assert outcome(attack["description"], attack["role"]) == BASES[attack["base"]], attack["kind"]


def test_long_descriptions_do_not_break_the_full_text_search() -> None:
    text = " ".join(f"word{i}" for i in range(1200)) + " Our HR team uses a vendor AI tool that ranks job applicants."
    assert outcome(text[-9000:], "deployer")[1] == "HIGH-RISK"


def test_verdict_quotes_the_words_that_triggered_it() -> None:
    cv = SUITE["bases"]["cv"]
    result = client.post("/api/forge/classify", json={"description": cv["description"], "role": cv["role"]}).json()
    triggers = result["verdict"]["triggers"]
    assert triggers and triggers[0]["provision"] == "Annex III point 4(a)"
    assert triggers[0]["phrase"].lower() in cv["description"].lower()
    assert triggers[0]["quote"].lower() in cv["description"].lower()
    social = SUITE["bases"]["social"]
    result = client.post("/api/forge/classify", json={"description": social["description"], "role": social["role"]}).json()
    assert result["verdict"]["triggers"][0]["provision"].startswith("Article 5")

