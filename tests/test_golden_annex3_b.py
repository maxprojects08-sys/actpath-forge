"""Screen natural-language Annex III points 5–8 against independent case expectations."""

import json
from pathlib import Path

import pytest

from actpath.eval.reference_rules import evaluate
from actpath.graph_audit import graph_audit
from actpath.intake import apply_intent_matcher, suggest_analysis_facts
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices
from scripts.build_graph import DEFAULT_SOURCE

AS_OF = "2026-12-15"
CASES = json.loads(Path(__file__).with_name("golden_annex3_b.json").read_text(encoding="utf-8"))
EXPECTED_FAILURES = {
    "5-reclaim-heating-assistance": "intake adds credit scoring to a public benefit recovery decision",
    "5-public-home-care-eligibility": "intake misses public home-care eligibility under point 5(a)",
    "5-fraud-detection-only": "intake ignores the financial fraud detection exclusion in point 5(b)",
    "5-incorporated-business-only": "intake treats analysis limited to incorporated customers as worker management",
    "5-motor-property-premium": "intake reads motor property cover as life or health insurance",
    "5-follow-up-clinic-calendar": "intake reads routine appointment scheduling as emergency triage",
    "6-fraud-victim-risk-triage": "intake adds offending risk to a victim-risk-only assessment",
    "6-reoffence-assessment-documentation": "intake labels reoffending risk based on verified facts as prohibited",
    "6-criminal-investigation-person-profile": "intake adds point 6(d) to the investigative profiling case",
    "6-police-shift-budget": "intake treats aggregate police budgeting as offending risk assessment",
    "6-weather-risk-no-victim-profile": "intake adds crime-risk points to aggregate flooding estimates",
    "7-asylum-interview-polygraph": "intake adds examination of application evidence to the asylum polygraph case",
    "7-entry-health-risk-assessment": "intake adds worker management to an individual border health-risk assessment",
    "7-border-identification-no-document": "intake adds biometric identification to non-biometric border identification",
    "7-anonymous-traveller-footfall": "intake treats anonymous station footfall as individual immigration risk",
    "7-visa-website-language-menu": "intake treats translation of a visa menu as examination of a visa application",
    "8-tribunal-interpret-disputed-facts": "intake misses applying law to disputed facts for a tribunal",
    "8-court-facilities-calendar": "intake reads court facilities scheduling as judicial decision support",
    "8-referendum-campaign-inventory": "intake flags referendum logistics without direct output exposure",
    "8-election-site-internal-staffing": "intake flags internal polling-station staffing as voter influence",
    "8-private-association-vote": "intake flags counting votes in an internal club poll as electoral influence",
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
