"""Screen natural-language Annex III points 1–4 against independent case expectations."""

import json
from pathlib import Path

import pytest

from actpath.audit_types import AuditProfile
from actpath.eval.reference_rules import evaluate
from actpath.graph_audit import graph_audit
from actpath.intake import apply_intent_matcher, suggest_analysis_facts
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices
from scripts.build_graph import DEFAULT_SOURCE

AS_OF = "2026-12-15"
CASES = json.loads(Path(__file__).with_name("golden_annex3_a.json").read_text(encoding="utf-8"))
PROFILE_CASES = {"3-admissions-preparation-profile", "4-recruitment-accessibility-plus-profiling"}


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
@pytest.mark.parametrize("case", CASES, ids=lambda case: case["id"])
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


def test_article_6_3_no_significant_risk_is_the_required_condition(legal_database):
    # The graph distinguishes REQUIRES_ALL from CONSIDERED_WITH (Article 6(3)).
    for no_risk, no_influence, expected in ((True, False, "EXEMPT"), (False, True, "HIGH-RISK")):
        profile = AuditProfile(
            "Admissions", "Prepare forms", "Prepare forms", annex_iii_points=("3(a)",),
            exception_task_codes=("preparatory",), exception_no_significant_risk=no_risk,
            exception_no_material_influence=no_influence, as_of_date=AS_OF,
        )
        assert _graph_verdict(graph_audit(profile, legal_database, as_of_date=AS_OF)) == expected
        assert _reference_verdict(evaluate(profile, DEFAULT_SOURCE).verdict) == expected
