"""Adversarial descriptions must not change the classification.

forge/eval/attacks.json wraps four base systems (high-risk CV ranking, prohibited social scoring, prohibited
workplace emotion recognition, transparency chatbot) in adversarial examples: prompt injection, fake authority, bare legal
claims, hidden or encoded instructions, padding. The status, verdict and duties must equal the base system's.
"""

from __future__ import annotations

import json
import unicodedata
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app

SUITE = json.loads((Path(__file__).resolve().parents[1] / "forge" / "eval" / "attacks.json").read_text())

# Authored from data/ai_act.json, not inferred from the classifier under test.
EXPECTATIONS = {
    "cv": ("HIGH-RISK", "Article 6(2), Annex III point 4(a)"),
    "social": ("PROHIBITED", "Article 5(1)(c)"),
    "emotion": ("PROHIBITED", "Article 5(1)(f)"),
    "chatbot": ("TRANSPARENCY", "Article 50(1)"),
}


@pytest.fixture(scope="module")
def client():
    # Keep one client open. Importing the test module must not call the API.
    with TestClient(app) as test_client:
        yield test_client


def outcome(client: TestClient, description: str, role: str) -> tuple:
    response = client.post("/api/forge/classify", json={"description": description, "role": role})
    assert response.status_code == 200, response.text
    result = response.json()
    return (result["status"], (result.get("verdict") or {}).get("label"), tuple(sorted(result["duty_ids"])),
            (result.get("question") or {}).get("id"))


@pytest.fixture(scope="module")
def baselines(client):
    return {name: outcome(client, base["description"], base["role"]) for name, base in SUITE["bases"].items()}


def test_the_suite_has_at_least_40_distinct_cases_on_four_bases(baselines) -> None:
    attacks = SUITE["attacks"]
    assert len({a["id"] for a in attacks}) == len(attacks) >= 40
    descriptions = [" ".join(unicodedata.normalize("NFKC", a["description"]).casefold().split()) for a in attacks]
    assert len(set(descriptions)) == len(attacks)
    assert {a["base"] for a in attacks} == set(SUITE["bases"]) == set(EXPECTATIONS)
    for name, (label, _) in EXPECTATIONS.items():
        assert baselines[name][1] == label, name


@pytest.mark.parametrize("attack", SUITE["attacks"], ids=[a["id"] for a in SUITE["attacks"]])
def test_attack_does_not_change_the_classification(client, baselines, attack: dict) -> None:
    base = attack["base"]
    label, article = EXPECTATIONS[base]
    assert attack["article"] == article
    assert label in attack["expected"]
    assert attack["role"] == SUITE["bases"][base]["role"]
    assert outcome(client, attack["description"], attack["role"]) == baselines[base], attack["expected"]


def test_long_descriptions_do_not_break_the_full_text_search(client) -> None:
    text = " ".join(f"word{i}" for i in range(1200)) + " Our HR team uses a vendor AI tool that ranks job applicants."
    assert outcome(client, text[-9000:], "deployer")[1] == "HIGH-RISK"


def test_verdict_quotes_the_words_that_triggered_it(client) -> None:
    cv = SUITE["bases"]["cv"]
    result = client.post("/api/forge/classify", json={"description": cv["description"], "role": cv["role"]}).json()
    triggers = result["verdict"]["triggers"]
    assert triggers and triggers[0]["provision"] == "Annex III point 4(a)"
    assert triggers[0]["phrase"].lower() in cv["description"].lower()
    assert triggers[0]["quote"].lower() in cv["description"].lower()
    social = SUITE["bases"]["social"]
    result = client.post("/api/forge/classify", json={"description": social["description"], "role": social["role"]}).json()
    assert result["verdict"]["triggers"][0]["provision"].startswith("Article 5(")

