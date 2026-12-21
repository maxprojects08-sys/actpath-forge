"""Screen role-specific transparency duties and exceptions from Article 50."""

import json
import re
from pathlib import Path

import pytest

from actpath.article50 import ARTISTIC_DEEPFAKE_DISCLOSURE, article50_facts
from actpath.eval.reference_rules import evaluate
from actpath.extraction import suggest_from_description
from actpath.graph_audit import graph_audit
from actpath.intake import apply_intent_matcher, suggest_analysis_facts
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices
from scripts.build_graph import DEFAULT_SOURCE

AS_OF = "2026-12-15"
CASES = json.loads(Path(__file__).with_name("golden_art50_extra.json").read_text(encoding="utf-8"))


@pytest.mark.slow
@pytest.mark.parametrize("case", CASES, ids=lambda case: case["id"])
def test_article_50_golden_case(case, legal_database):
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
    graph_duties = [row for row in graph["transparency"] if row["article"] == case["article"]]
    actual = (bool(graph_duties), case["article"] in reference.articles)
    expected = (case["duty_applies"], case["duty_applies"])
    assert actual == expected, (
        f"{case['basis']} Role: {profile.role}, intake transparency codes: {profile.transparency_codes}."
    )
    if case["id"] == "4-satirical-film-realistic-deepfake":
        summary = " ".join(row["summary"] for row in graph_duties)
        assert ARTISTIC_DEEPFAKE_DISCLOSURE in summary
        summary = summary.casefold()
        assert re.search(r"artistic|satiric|fictional", summary) and re.search(r"hamper|enjoy", summary), case["basis"]


def test_authorisation_for_a_different_purpose_does_not_remove_disclosure():
    unrelated = "The venue's AI audio generator is legally permitted. An unrelated archive concerns a criminal investigation."
    multiple_uses = "An AI generates material for criminal investigations authorised by law. It also generates advertising audio."
    for description in (unrelated, multiple_uses):
        assert "authorised_criminal_offence_use" not in article50_facts(description.casefold(), deepfake=False)


def test_editor_review_alone_cannot_cancel_explicit_public_interest_disclosure():
    description = "Our newspaper publishes AI-written public-interest news. An editor reviews every article."
    assert suggest_from_description(description)["public_interest_text"]
    accountable = description + " The publisher accepts editorial responsibility."
    assert not suggest_from_description(accountable)["public_interest_text"]
