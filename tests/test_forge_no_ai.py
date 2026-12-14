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


@pytest.mark.parametrize("text", [
    "The emotion recognition feature was removed in v2.", "We decided NOT to build the AI CV ranking tool.",
    "Vendor pitch quoted: our AI ranks candidates. We declined the offer.", "Hypothetical for training only.",
    "Could we ever use social scoring of citizens? No.", "It was switched off in 2021 and deleted.",
    "The EU AI Act says emotion recognition at work is prohibited.", "lol what if our coffee machine judged our mood",
])
def test_removed_declined_hypothetical_or_quoted_texts_ask_first(text: str) -> None:
    from api.forge import not_real_signal
    assert not_real_signal(text)
    result = client.post("/api/forge/classify", json={"description": text, "role": "deployer"}).json()
    assert result["status"] == "needs_input" and result["question"]["id"] in ("real_system", "ai_system")


@pytest.mark.parametrize("text", [
    "Next year we plan an AI model that predicts which employees will resign.",
    "Our HR team uses a vendor AI tool that ranks job applicants.",
])
def test_planned_or_real_systems_are_not_asked(text: str) -> None:
    from api.forge import not_real_signal
    assert not_real_signal(text) is None


def test_denied_practices_do_not_count() -> None:
    from api.forge import mask_denied_practices
    assert "biometric" not in mask_denied_practices("The door uses a PIN pad, not facial recognition or any biometric system.")
    masked = mask_denied_practices("We never use emotion recognition, except that the AI infers the mood of agents from their voice.")
    assert "emotion recognition" not in masked and "infers the mood" in masked
    out = client.post("/api/forge/classify", json={"description": "This system does not perform real-time remote biometric identification in public spaces. It counts people entering the shop with an anonymous sensor.", "role": "deployer"}).json()
    assert (out.get("verdict") or {}).get("label") != "PROHIBITED"


def test_real_system_no_means_nothing_to_classify() -> None:
    text = "Could we ever use social scoring of citizens? No, this is banned; we are writing that into our policy."
    out = client.post("/api/forge/classify", json={"description": text, "role": "deployer", "answers": {"real_system": "no"}}).json()
    assert out["verdict"]["label"] == "OUT OF SCOPE" and out["verdict"]["legal_basis"] == ["Article 2(1)"]
    yes = client.post("/api/forge/classify", json={"description": text, "role": "deployer", "answers": {"real_system": "yes"}}).json()
    assert yes["verdict"]["label"] == "PROHIBITED"
