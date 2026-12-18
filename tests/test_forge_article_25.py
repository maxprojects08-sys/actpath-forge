"""Article 25(1): cues prompt confirmation; only a confirmed condition changes a role."""

from __future__ import annotations

import json
from datetime import date

import pytest
from fastapi.testclient import TestClient

from actpath.article25 import QUESTION_ID, article25_signals
from actpath.eval.reference_rules import duties, evaluate
from actpath.extraction import suggest_from_description
from actpath.graph_audit import graph_audit
from actpath.question_engine import apply_answer, next_question
from api.forge import ForgeClassifyRequest, build_profile
from api.index import app
from scripts.build_graph import DEFAULT_DATABASE, DEFAULT_SOURCE

AS_OF = date(2026, 12, 16)

# Every condition has positive and negated examples in each supported language.
# The shared hiring context is explicitly confirmed as Annex III 4(a).
CASES = [
    ("en-a", "We use vendor AI to rank job applicants.", "We rebrand it.", "We do not rebrand it.", "a"),
    ("en-b", "We use vendor AI to rank job applicants.", "We fine-tune the system.", "We never fine-tune the system.", "b"),
    ("en-c", "We use vendor AI to rank job applicants.", "We repurpose the system.", "We do not repurpose the system.", "c"),
    ("de-a", "Wir nutzen KI zur Bewertung von Bewerbern.", "Wir nutzen sie unter unserer eigenen Marke.", "Wir nutzen sie nicht unter unserer eigenen Marke.", "a"),
    ("de-b", "Wir nutzen KI zur Bewertung von Bewerbern.", "Wir nehmen eine wesentliche Änderung vor.", "Wir nehmen keine wesentliche Änderung vor.", "b"),
    ("de-c", "Wir nutzen KI zur Bewertung von Bewerbern.", "Wir ändern die Zweckbestimmung.", "Wir ändern die Zweckbestimmung nicht.", "c"),
    ("es-a", "Usamos una IA de proveedor que clasifica candidatos.", "La comercializamos bajo nuestra propia marca.", "No comercializamos bajo nuestra propia marca.", "a"),
    ("es-b", "Usamos una IA de proveedor que clasifica candidatos.", "Realizamos una modificación sustancial.", "No realizamos una modificación sustancial.", "b"),
    ("es-c", "Usamos una IA de proveedor que clasifica candidatos.", "Cambiamos la finalidad prevista.", "No cambiamos la finalidad prevista.", "c"),
    ("fr-a", "Nous utilisons une IA qui classe les candidats.", "Nous la vendons sous notre propre marque.", "Nous ne vendons pas sous notre propre marque.", "a"),
    ("fr-b", "Nous utilisons une IA qui classe les candidats.", "Nous réentraînons le modèle.", "Nous ne réentraînons pas le modèle.", "b"),
    ("fr-c", "Nous utilisons une IA qui classe les candidats.", "Nous changeons sa destination prévue.", "Nous ne changeons pas sa destination prévue.", "c"),
    ("ca-a", "Fem servir una IA que classifica candidats.", "La venem sota la nostra pròpia marca.", "No la venem sota la nostra pròpia marca.", "a"),
    ("ca-b", "Fem servir una IA que classifica candidats.", "Fem una modificació substancial.", "No fem una modificació substancial.", "b"),
    ("ca-c", "Fem servir una IA que classifica candidats.", "Canviem la finalitat prevista.", "No canviem la finalitat prevista.", "c"),
]


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def legal_text():
    return {node["id"]: node for node in json.loads(DEFAULT_SOURCE.read_text())["nodes"]}


def body_for(description, role="deployer", answers=None):
    return {"description": description, "role": role, "annex_iii_points": ["4(a)"],
            "as_of": AS_OF.isoformat(), "all_duties": True, "answers": answers or {}}


def classify(client, body):
    response = client.post("/api/forge/classify", json=body)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("case", CASES, ids=[c[0] for c in CASES])
def test_multilingual_confirmation_goldens(client, legal_text, case):
    _, base, affirmative, negated, point = case
    description = f"{base} {affirmative}"
    assert article25_signals(description) == [point]
    result = classify(client, body_for(description))
    assert result["status"] == "needs_input"
    assert result["system"]["role"] == "deployer"
    assert result["verdict"] is None
    assert result["duties"] == []
    question = result["question"]
    assert question["id"] == QUESTION_ID
    assert [option["value"] for option in question["options"]] == [point, "none"]
    assert "high-risk" in question["options"][0]["label"]
    confirmed = classify(client, body_for(description, answers=question["options"][0]["facts"]))
    declined = classify(client, body_for(description, answers=question["options"][1]["facts"]))
    assert confirmed["verdict"]["label"] == declined["verdict"]["label"] == "HIGH-RISK"
    assert confirmed["system"]["role"] == "provider"
    assert declined["system"]["role"] == "deployer"
    direct = classify(client, body_for(description, role="provider"))
    assert set(confirmed["duty_ids"]) == set(direct["duty_ids"])
    assert set(confirmed["duty_ids"]) != set(declined["duty_ids"])
    article = f"Article 25(1)({point})"
    source = legal_text[f"text_art_25_point_{point}_par_1"]
    assert source["summary"] in confirmed["verdict"]["why"]
    assert article in confirmed["verdict"]["legal_basis"]
    assert {"article": article, "eurlex_url": source["source_url"]} in confirmed["citations"]
    assert article not in declined["verdict"]["legal_basis"]
    assert article not in direct["verdict"]["legal_basis"]
    negative_description = f"{base} {negated}"
    assert article25_signals(negative_description) == []
    negative = classify(client, body_for(negative_description))
    assert negative["system"]["role"] == "deployer"
    assert negative["question"] is None
    assert set(negative["duty_ids"]) == set(declined["duty_ids"])


@pytest.mark.parametrize("confirmation", ["a", "b", "c", "none"])
def test_normalized_role_agrees_in_independent_engines(confirmation):
    description = "We use vendor AI to rank job applicants. We rebrand, fine-tune, and repurpose it."
    request = ForgeClassifyRequest(**body_for(description, answers={QUESTION_ID: confirmation}))
    facts = suggest_from_description(description)
    payload, _ = build_profile(request, facts)
    profile = payload.model_copy(update={"as_of_date": AS_OF}).to_audit_profile()
    assert profile.role == ("deployer" if confirmation == "none" else "provider")
    graph = graph_audit(profile, DEFAULT_DATABASE, as_of_date=AS_OF)
    reference = evaluate(profile, DEFAULT_SOURCE)
    assert graph["risks"] and not graph["exception_applies"]
    assert reference.verdict == "HIGH-RISK"
    graph_ids = {row["obligation_id"] for row in graph["obligations"] + graph["transparency"]}
    assert graph_ids == {d.id for d in duties(profile, DEFAULT_SOURCE)}


def test_only_offered_conditions_are_accepted(client):
    description = "We use vendor AI to rank job applicants. We fine-tune it."
    for wrong in ("a", "c", "yes", True, ["b"]):
        response = client.post("/api/forge/classify", json=body_for(description, answers={QUESTION_ID: wrong}))
        assert response.status_code == 400, response.text
    for request in (
        body_for("We use vendor AI to rank job applicants.", answers={QUESTION_ID: "b"}),
        body_for(description, role="provider", answers={QUESTION_ID: "b"}),
    ):
        response = client.post("/api/forge/classify", json=request)
        assert response.status_code == 400, response.text


def test_multiple_cues_and_unknown_role(client):
    description = "AI ranks job applicants. We rebrand, fine-tune, and repurpose it."
    result = classify(client, body_for(description))
    assert [option["value"] for option in result["question"]["options"]] == ["a", "b", "c", "none"]
    unknown = classify(client, body_for(description, role=None))
    assert unknown["question"]["id"] == "role"


def test_wizard_requires_confirmation():
    facts = {"role": "deployer", "fact_confidence": {"role": 1.0}, "annex_iii_points": ["4(a)"],
             "article_25_signals": ["b"]}
    question = next_question(facts, set())
    assert question["id"] == QUESTION_ID
    assert apply_answer(facts, question, ["b"])["role"] == "provider"
    declined = apply_answer(facts, question, ["none"])
    assert declined["role"] == "deployer"
    assert next_question(declined, {QUESTION_ID}) is None
    assert facts["role"] == "deployer"


def test_prohibition_remains_decisive_after_article25_confirmation(client):
    body = body_for("We use AI to detect employees' emotional state at work. We rebrand it.",
                    answers={QUESTION_ID: "a"})
    body["annex_iii_points"] = ["1(c)"]
    result = classify(client, body)
    assert result["verdict"]["label"] == "PROHIBITED"
    assert result["verdict"]["legal_basis"][0] == "Article 5(1)(f)"
    assert result["citations"][0]["article"] == "Article 5(1)(f)"
    assert "Article 25(1)(a)" in result["verdict"]["legal_basis"]
    assert any(c["article"] == "Article 25(1)(a)" for c in result["citations"])
    assert not result["duty_ids"] or all("provider_" not in d for d in result["duty_ids"])


def test_section_b_scope_remains_decisive_after_article25_confirmation(client):
    body = body_for("We use an AI braking safety component for high-speed trains. We rebrand it.",
                    answers={QUESTION_ID: "a", "annex_i_product": True, "annex_i_failure_endangers_safety": True})
    body["annex_iii_points"] = []
    result = classify(client, body)
    assert result["verdict"]["label"] == "HIGH-RISK"
    assert result["verdict"]["legal_basis"][0] == "Article 2(2)"
    assert result["citations"][0]["article"] == "Article 2(2)"
    assert "Article 25(1)(a)" in result["verdict"]["legal_basis"]
    assert any(c["article"] == "Article 25(1)(a)" for c in result["citations"])
    assert result["duties"] == []
    assert "does not displace" in result["verdict"]["why"]


@pytest.mark.parametrize("statement", [
    "We neither rebrand nor retrain this system.",
    "We do not rebrand, retrain, or repurpose it.",
    "We do not rebrand this system or fine-tune the model.",
    "Wir nutzen weder die Eigenmarke noch Feinabstimmung.",
    "No reentrenamos el modelo ni lo comercializamos bajo nuestra propia marca.",
    "Nous ne vendons pas sous notre propre marque, ni ne réentraînons le modèle.",
    "No la venem sota la nostra pròpia marca ni en canviem la finalitat prevista.",
])
def test_negated_sequences_do_not_prompt_for_a_role_switch(client, statement):
    description = f"We use vendor AI to rank job applicants. {statement}"
    result = classify(client, body_for(description))
    assert result["question"] is None
    assert result["system"]["role"] == "deployer"
    assert result["verdict"]["label"] == "HIGH-RISK"
    assert not any(item.startswith("Article 25") for item in result["verdict"]["legal_basis"])


@pytest.mark.parametrize(("statement", "expected"), [
    ("We do not rebrand it, but we retrain it.", ["b"]),
    ("We do not rebrand, we retrain the system.", ["b"]),
    ("We do not rebrand it and we retrain the system.", ["b"]),
    ("We do not rebrand or retrain it. We repurpose it.", ["c"]),
    ("We rebrand, retrain, and repurpose it.", ["a", "b", "c"]),
    ("Wir nutzen noch die Eigenmarke.", ["a"]),
    ("Wir nutzen keine Eigenmarke, noch immer steht die Feinabstimmung an.", ["b"]),
    ("No reentrenamos el modelo, pero cambiamos la finalidad prevista.", ["c"]),
    ("No reentrenem el model, però el venem sota la nostra pròpia marca.", ["a"]),
])
def test_negation_stops_at_a_new_assertion(statement, expected):
    assert article25_signals(statement) == expected


@pytest.mark.parametrize(("statement", "expected"), [
    ("We not only rebrand the system but also retrain it.", ["a", "b"]),
    ("We do not only rebrand it.", ["a"]),
    ("Wir nutzen nicht nur die Eigenmarke, sondern auch Feinabstimmung.", ["a", "b"]),
    ("No solo reentrenamos el modelo sino que lo vendemos bajo nuestra propia marca.", ["a", "b"]),
    ("Nous ne réentraînons pas seulement le modèle.", ["b"]),
    ("No només reentrenem el model.", ["b"]),
    ("No reentrenamos solo por diversión.", []),
    ("Nous ne réentraînons pas le modèle.", []),
])
def test_not_only_affirms_the_cue(statement, expected):
    assert article25_signals(statement) == expected
