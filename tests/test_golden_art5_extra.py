"""Screen natural-language Article 5 cases with the graph and reference engines."""

import json
import re
from pathlib import Path

import pytest

from actpath.eval.reference_rules import evaluate
from actpath.graph_audit import graph_audit
from actpath.intake import apply_intent_matcher, suggest_analysis_facts
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices
from scripts.build_graph import DEFAULT_SOURCE

AS_OF = "2026-12-15"
ARTICLE_5 = re.compile(r"^Article 5\(1\)\([a-h]\)")
CASES = json.loads(Path(__file__).with_name("golden_art5_extra.json").read_text(encoding="utf-8"))
EXPECTED_FAILURES = {
    "5-h-targeted-missing-person": (
        "Article 5(1)(h)(i), (2)-(5): free text does not establish a binding judicial or independent administrative "
        "authorisation and all individual-scope, proportionality and national-law safeguards"
    ),
    "5-h-imminent-life-threat": (
        "Article 5(1)(h)(ii), (2)-(5): asserted necessity and independent authorisation alone do not establish "
        "the precise lawful objective, binding authority and all proportionality and scope safeguards"
    ),
}


def _case_params():
    for case in CASES:
        reason = EXPECTED_FAILURES.get(case["id"])
        marks = pytest.mark.xfail(reason=reason, strict=True, raises=AssertionError) if reason else ()
        yield pytest.param(case, id=case["id"], marks=marks)


@pytest.mark.slow
@pytest.mark.parametrize("case", list(_case_params()))
def test_article_5_golden_case(case, legal_database):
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
    graph_articles = {
        source["article"] for source in graph["prohibitions"]
    }
    reference_articles = {article for article in reference.articles if ARTICLE_5.match(article)}
    actual = {
        "graph": (bool(graph["prohibitions"]), graph_articles),
        "reference": (reference.verdict == "PROHIBITED", reference_articles),
    }
    expected_articles = {case["article"]} if case["prohibited"] else set()
    expected = (case["prohibited"], expected_articles)
    assert actual == {"graph": expected, "reference": expected}, (
        f"{case['article']}: {case['rationale']} "
        f"Intake practice codes: {profile.possible_prohibited_practices}."
    )
