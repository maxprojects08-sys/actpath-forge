"""A text that says no AI is used is asked about (Article 3(1)) instead of being classified as AI."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.forge import no_ai_signal
from api.index import app

client = TestClient(app)
SORTER = "We build a tool that sorts incoming CVs by arrival date. No AI model is used; recruiters read every CV themselves."


def classify(answers: dict | None = None, text: str = SORTER) -> dict:
    return client.post("/api/forge/classify", json={"description": text, "role": "provider", "answers": answers or {}}).json()


def test_negated_ai_asks_the_article_3_1_question_instead_of_a_verdict() -> None:
    result = classify()
    assert result["status"] == "needs_input"
    assert result["question"]["id"] == "ai_system"
    assert result["question"]["article"] == "Article 3(1)"
    assert {o["value"] for o in result["question"]["options"]} == {"yes", "no"}


def test_no_means_outside_the_act_and_yes_classifies_as_usual() -> None:
    out = classify({"ai_system": "no"})
    assert out["verdict"]["label"] == "OUT OF SCOPE"
    assert out["verdict"]["legal_basis"] == ["Article 3(1)", "Recital 12"]
    assert "rules defined solely by natural persons" in out["verdict"]["why"]
    assert out["duties"] == []
    assert classify({"ai_system": "yes"})["verdict"]["label"] == "HIGH-RISK"


@pytest.mark.parametrize("text", [
    "No AI model is used.", "It does not use AI.", "It doesn't use any machine learning.", "Built without AI.",
    "This is not an AI system.", "A non-AI rules engine.", "Rules written solely by our team decide.",
])
def test_negations_are_read(text: str) -> None:
    assert no_ai_signal(text)


@pytest.mark.parametrize("text", [
    "We use an AI chatbot. No AI Act training has been given yet.", "Our AI ranks job applicants.",
    "No AI literacy programme exists yet for our AI tool.", "There is no human review of the AI output.",
])
def test_positive_texts_are_not_read_as_negations(text: str) -> None:
    assert no_ai_signal(text) is None
