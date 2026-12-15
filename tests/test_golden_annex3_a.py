"""Screen natural-language Annex III points 1–4 against independent case expectations."""

import json
from pathlib import Path

import pytest

from actpath.eval.reference_rules import evaluate
from actpath.graph_audit import graph_audit
from actpath.intake import apply_intent_matcher, suggest_analysis_facts
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices
from scripts.build_graph import DEFAULT_SOURCE

AS_OF = "2026-12-15"
CASES = json.loads(Path(__file__).with_name("golden_annex3_a.json").read_text(encoding="utf-8"))
PROFILE_CASES = {"3-admissions-preparation-profile", "4-recruitment-accessibility-plus-profiling"}
EXPECTED_FAILURES = {
    "1-harbour-archived-identification": "intake misses permitted retrospective remote identification under point 1(a)",
    "1-disability-category-from-movement": "intake adds identification to a point 1(b) categorisation use",
    "1-shopper-emotion-inference": "intake flags permitted shopper emotion recognition as prohibited",
    "1-performance-audience-reaction": "intake flags permitted audience emotion recognition as prohibited",
    "1-sentiment-in-written-reviews": "intake treats non-biometric text sentiment as point 1(c) emotion recognition",
    "2-district-heating-overheat": "intake selects Annex I instead of point 2 for district heating",
    "2-critical-digital-fault-isolation": "intake selects Annex I instead of point 2 for critical digital infrastructure",
    "2-noncritical-office-log-presentation": "intake selects Annex I for a noncritical log summariser",
    "3-training-seat-placement": "intake misses assignment to vocational training under point 3(a)",
    "3-apprentice-learning-outcomes": "intake misses evaluation of vocational learning outcomes under point 3(b)",
    "3-language-level-gate": "intake adds recruitment to a point 3(c) education-access decision",
    "3-onsite-test-rule-monitoring": "intake misses monitoring prohibited collaboration during tests under point 3(d)",
    "3-teacher-grade-transcription": "intake drops both the education point and the narrow procedural derogation",
    "3-admissions-format-preparation": "intake recognises admissions but misses the preparatory derogation",
    "3-admissions-preparation-profile": "intake returns high risk but misses the disclosed applicant profiling",
    "3-archive-curriculum-search": "intake treats searching a curriculum archive as admission or institutional assignment",
    "4-compensation-contract-terms": "intake misses employment pay and renewal terms under point 4(b)",
    "4-contractor-task-allocation": "intake misses worker task allocation based on personal traits under point 4(b)",
    "4-recruitment-accessibility-preparation": "intake misses the preparatory derogation for accessibility formatting",
    "4-recruitment-accessibility-plus-profiling": "intake returns high risk but misses the disclosed recruitment profiling",
    "4-warehouse-box-sequencing": "intake treats sequencing cartons as worker management",
    "4-untargeted-vacancy-proofreading": "intake classifies proofreading without ad targeting as recruitment",
}


def _case_params():
    for case in CASES:
        reason = EXPECTED_FAILURES.get(case["id"])
        marks = pytest.mark.xfail(reason=reason, strict=True, raises=AssertionError) if reason else ()
        yield pytest.param(case, id=case["id"], marks=marks)


def _graph_verdict(graph):
    if graph["prohibitions"]:
        return "PROHIBITED"
    if any(row["is_high_risk"] for row in graph["risks"]):
        return "HIGH-RISK"
    return "EXEMPT" if graph["exception_applies"] else "NONE"


def _reference_verdict(verdict):
    if verdict == "NOT HIGH-RISK":
        return "EXEMPT"
    return "NONE" if verdict in {"MINIMAL", "TRANSPARENCY"} else verdict


@pytest.mark.slow
@pytest.mark.parametrize("case", list(_case_params()))
def test_annex_iii_golden_case(case, legal_database):
    description = case["description"]
    request = ForgeClassifyRequest(description=description, role=case["role"], as_of=AS_OF)
    intake_text = mask_denied_practices(description)
    facts = suggest_analysis_facts(intake_text, legal_database)
    rule_points = set(facts.get("annex_iii_points", ()))
    facts = apply_intent_matcher(facts, intake_text)
    payload, _ = build_profile(request, facts, rule_points)
    profile = payload.model_copy(update={"as_of_date": request.as_of}).to_audit_profile()

    graph = graph_audit(profile, legal_database, as_of_date=AS_OF)
    reference = evaluate(profile, DEFAULT_SOURCE)
    points = {row["point_code"] for row in graph["risks"] if row.get("point_code")}
    actual = (_graph_verdict(graph), _reference_verdict(reference.verdict), points)
    expected_points = {case["point"]} if case["point"] else set()
    expected = (case["expected"], case["expected"], expected_points)
    assert actual == expected, (
        f"{case['basis']} Intake selected points {profile.annex_iii_points} and Article 6(3) tasks "
        f"{profile.exception_task_codes}, profiling={profile.profiles_natural_persons}."
    )
    if case["id"] in PROFILE_CASES:
        assert profile.profiles_natural_persons, case["basis"]
