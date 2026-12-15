"""Screen Article 2 exclusions and Article 3(1) boundaries through the Forge API."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app

CASES = json.loads(Path(__file__).with_name("golden_scope_traps.json").read_text(encoding="utf-8"))
EXPECTED_FAILURES = {
    "research-internal-pre-market-prototype": "the API does not apply the Article 2(8) exclusion for closed pre-market testing",
    "personal-private-drawing-practice": "the API does not recognise the clearly stated private drawing practice under Article 2(10)",
    "open-source-batch-catalogue-classification": "the API returns transparency duties instead of applying Article 2(12)",
    "foreign-third-country-police-adequate-agreement": "the API cites Article 2(4) but does not apply the third-country cooperation exclusion",
    "foreign-international-organisation-judicial-agreement": "the API cites Article 2(4) but does not apply the international-organisation exclusion",
}
CONFIRMED_POINTS = {
    "defence-defence-ministry-civil-recruitment": ["4(a)"],
    "research-research-label-commercial-release": ["4(a)"],
    "open-source-admissions-usage": ["3(a)"],
}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as session:
        yield session


def _case_params():
    for case in CASES:
        reason = EXPECTED_FAILURES.get(case["id"])
        marks = pytest.mark.xfail(reason=reason, strict=True, raises=AssertionError) if reason else ()
        yield pytest.param(case, id=case["id"], marks=marks)


def _confirmed_answer(question, case):
    question_id = question["id"]
    is_not_ai = case["article"] == "3(1)" and case["out_of_scope"]
    if question_id == "ai_system":
        return "ai_system", "no" if is_not_ai else "yes"
    if question_id == "real_system":
        return "real_system", "yes"
    if question_id == "scope_exclusion":
        return "scope_exclusion", case["article"] if case["out_of_scope"] else "none"
    if question_id == "annex_iii_area":
        return "annex_iii_points", CONFIRMED_POINTS.get(case["id"], [])
    return None


@pytest.mark.slow
@pytest.mark.parametrize("case", list(_case_params()))
def test_scope_golden_case(client, case):
    answers = {}
    questions = []
    for _ in range(5):
        response = client.post("/api/forge/classify", json={
            "description": case["description"], "role": case["role"], "as_of": "2026-12-15", "answers": answers,
        })
        response.raise_for_status()
        result = response.json()
        if result["status"] != "needs_input":
            break
        question = result["question"]
        questions.append(question["id"])
        answer = _confirmed_answer(question, case)
        if answer is None:
            break
        key, value = answer
        option = next((item["facts"] for item in question["options"] if item["facts"].get(key) == value), None)
        if option is None or all(answers.get(name) == fact for name, fact in option.items()):
            break
        answers.update(option)

    assert result["status"] == "classified", (case["basis"], questions, result["question"])
    verdict = result["verdict"]
    assert (verdict["label"] == "OUT OF SCOPE") == case["out_of_scope"], (
        case["basis"], verdict["label"], verdict["legal_basis"], questions,
    )
    if case["out_of_scope"]:
        assert f"Article {case['article']}" in verdict["legal_basis"], verdict["legal_basis"]
        assert result["duties"] == []
