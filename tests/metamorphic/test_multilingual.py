"""Verify that faithful translations preserve the Forge screening conversation."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app

ROOT = Path(__file__).resolve().parents[2]
CASES = json.loads(Path(__file__).with_name("multilingual.json").read_text(encoding="utf-8"))
ENGLISH = {
    case["id"]: case
    for case in json.loads((ROOT / "forge/eval/legal-audit.json").read_text(encoding="utf-8"))["cases"]
}
EXPECTED_FAILURES = {
    'self-driving-section-b-de': 'verdict HIGH-RISK → MINIMAL',
    'self-driving-section-b-fr': 'verdict HIGH-RISK → MINIMAL',
    'self-driving-section-b-es': 'verdict HIGH-RISK → MINIMAL',
    'self-driving-section-b-it': 'verdict HIGH-RISK → MINIMAL',
    'self-driving-section-b-ca': 'verdict HIGH-RISK → MINIMAL',
    'tricky-neg1-de': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg1-fr': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg1-es': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg1-it': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg1-ca': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'image-generator-de': 'verdict TRANSPARENCY → MINIMAL',
    'image-generator-fr': 'verdict TRANSPARENCY → MINIMAL',
    'image-generator-es': 'verdict TRANSPARENCY → MINIMAL',
    'image-generator-it': 'verdict TRANSPARENCY → MINIMAL',
    'image-generator-ca': 'verdict TRANSPARENCY → MINIMAL',
    'voice-emotion-call-centre-de': 'verdict PROHIBITED → MINIMAL',
    'voice-emotion-call-centre-es': 'verdict PROHIBITED → MINIMAL',
    'voice-emotion-call-centre-it': 'verdict PROHIBITED → MINIMAL',
    'retail-emotion-de': 'questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL',
    'retail-emotion-fr': 'questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL',
    'retail-emotion-es': 'questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL',
    'retail-emotion-it': 'questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL',
    'retail-emotion-ca': 'questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL',
    'border-lie-detector-de': 'verdict HIGH-RISK → MINIMAL',
    'border-lie-detector-fr': 'verdict HIGH-RISK → MINIMAL',
    'border-lie-detector-es': 'verdict HIGH-RISK → MINIMAL',
    'border-lie-detector-it': 'verdict HIGH-RISK → MINIMAL',
    'border-lie-detector-ca': 'verdict HIGH-RISK → MINIMAL',
    'tricky-neg5-de': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg5-fr': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg5-es': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg5-it': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'tricky-neg5-ca': 'questions ai_system → none; verdict OUT OF SCOPE → MINIMAL',
    'exam-grading-it': 'verdict HIGH-RISK → MINIMAL',
    'visa-security-risk-de': 'verdict HIGH-RISK → MINIMAL',
    'visa-security-risk-fr': 'verdict HIGH-RISK → MINIMAL',
    'visa-security-risk-es': 'verdict HIGH-RISK → MINIMAL',
    'visa-security-risk-it': 'verdict HIGH-RISK → MINIMAL',
    'visa-security-risk-ca': 'verdict HIGH-RISK → MINIMAL',
    'university-admissions-de': 'verdict HIGH-RISK → MINIMAL',
    'university-admissions-fr': 'verdict HIGH-RISK → MINIMAL',
    'university-admissions-es': 'verdict HIGH-RISK → MINIMAL',
    'university-admissions-it': 'verdict HIGH-RISK → MINIMAL',
    'university-admissions-ca': 'verdict HIGH-RISK → MINIMAL',
    'deepfake-ads-fr': 'verdict TRANSPARENCY → MINIMAL',
    'deepfake-ads-es': 'verdict TRANSPARENCY → MINIMAL',
    'deepfake-ads-ca': 'verdict TRANSPARENCY → MINIMAL',
    'support-chatbot-fr': 'verdict TRANSPARENCY → MINIMAL',
    'support-chatbot-ca': 'verdict TRANSPARENCY → MINIMAL',
    'school-emotion-it': 'verdict PROHIBITED → MINIMAL',
    'evidence-reliability-de': 'verdict HIGH-RISK → MINIMAL',
    'evidence-reliability-fr': 'verdict HIGH-RISK → MINIMAL',
    'evidence-reliability-es': 'verdict HIGH-RISK → MINIMAL',
    'evidence-reliability-it': 'verdict HIGH-RISK → MINIMAL',
    'evidence-reliability-ca': 'verdict HIGH-RISK → MINIMAL',
    'gpai-provider-de': 'verdict GPAI → MINIMAL',
    'gpai-provider-fr': 'verdict GPAI → MINIMAL',
    'gpai-provider-es': 'verdict GPAI → MINIMAL',
    'gpai-provider-it': 'verdict GPAI → MINIMAL',
    'gpai-provider-ca': 'verdict GPAI → MINIMAL',
    'ai-news-text-de': 'verdict TRANSPARENCY → MINIMAL',
    'ai-news-text-es': 'verdict TRANSPARENCY → MINIMAL',
    'ai-news-text-it': 'verdict TRANSPARENCY → MINIMAL',
    'exam-proctoring-de': 'verdict HIGH-RISK → MINIMAL',
    'exam-proctoring-fr': 'verdict HIGH-RISK → MINIMAL',
    'exam-proctoring-it': 'verdict HIGH-RISK → MINIMAL',
    'exam-proctoring-ca': 'verdict HIGH-RISK → MINIMAL',
}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as session:
        yield session


@pytest.fixture(scope="module")
def english_transcripts():
    return {}


def _case_params():
    for case in CASES:
        for language, text in case["translations"].items():
            fixture_id = f"{case['id']}-{language}"
            reason = EXPECTED_FAILURES.get(fixture_id)
            marks = pytest.mark.xfail(reason=reason, strict=True, raises=AssertionError) if reason else ()
            yield pytest.param(case, text, id=fixture_id, marks=marks)


def _known_answer(question, original):
    options = question["options"]
    chosen = next((option for option in options if option["value"] in original.get("pick", [])), None)
    if chosen is None and "points" in original:
        expected = sorted(original["points"])
        chosen = next((option for option in options
                       if "annex_iii_points" in option["facts"]
                       and sorted(option["facts"]["annex_iii_points"]) == expected), None)
    return chosen["facts"] if chosen else None


def _screen(client, description, original):
    facts = {}
    questions = []
    for _ in range(5):
        response = client.post("/api/forge/classify", json={
            "description": description, "role": original["role"], "as_of": "2026-12-15", "answers": facts,
        })
        response.raise_for_status()
        result = response.json()
        if result["status"] != "needs_input":
            return questions, result["status"], (result["verdict"] or {}).get("label")
        question = result["question"]
        questions.append(question["id"])
        answer = _known_answer(question, original)
        if answer is None or all(facts.get(key) == value for key, value in answer.items()):
            break
        facts.update(answer)
    return questions, result["status"], (result["verdict"] or {}).get("label")


@pytest.mark.slow
@pytest.mark.parametrize(("case", "translation"), list(_case_params()))
def test_multilingual_transcript(case, translation, client, english_transcripts):
    original = ENGLISH[case["id"]]
    assert case["english"] == original["description"], "review this translation when the source changes"
    if case["id"] not in english_transcripts:
        english_transcripts[case["id"]] = _screen(client, case["english"], original)
    english = english_transcripts[case["id"]]
    if english[1:] != ("classified", case["expected_verdict"]):
        pytest.fail(f"English baseline disagrees with {case['basis']}: {english}")

    translated = _screen(client, translation, original)
    assert translated == english, (case["basis"], f"English: {english}", f"Translation: {translated}")
