"""Screen role-specific transparency duties and exceptions from Article 50."""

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
CASES = json.loads(Path(__file__).with_name("golden_art50_extra.json").read_text(encoding="utf-8"))
EXPECTED_FAILURES = {
    "1-prerecorded-ivr-obvious-ai": "the notice is returned despite AI interaction being obvious on the stated facts",
    "2-generative-police-evidence-lab": "marking is still returned for the authorised criminal-investigation use",
    "3-biometric-adult-age-category": "intake misses the use of biometric data to categorise individual age bands",
    "3-lawful-police-categorisation": "the notice is returned despite the authorised biometric-investigation exception",
    "4-news-lookalike-video": "synthetic video is found but the deployer's deepfake disclosure is missing",
    "4-existing-person-cloned-audio": "synthetic audio is found but the deployer's deepfake disclosure is missing",
    "4-satirical-film-realistic-deepfake": "the graph misses the deployer's limited disclosure for an evidently satirical work",
    "4-authorised-investigation-deepfake": "the tool returns public-interest text disclosure for the authorised deepfake investigation",
    "5-review-without-responsible-person": "public-interest disclosure is missing even though no publisher holds editorial responsibility",
    "5-responsible-but-no-review": "public-interest disclosure is missing even though the text had no review or editorial control",
    "5-private-internal-policy-note": "the tool returns public-interest disclosure for an unpublished internal note",
}


def _case_params():
    for case in CASES:
        reason = EXPECTED_FAILURES.get(case["id"])
        marks = pytest.mark.xfail(reason=reason, strict=True, raises=AssertionError) if reason else ()
        yield pytest.param(case, id=case["id"], marks=marks)


@pytest.mark.slow
@pytest.mark.parametrize("case", list(_case_params()))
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
        summary = " ".join(row["summary"] for row in graph_duties).casefold()
        assert re.search(r"artistic|satiric|fictional", summary) and re.search(r"hamper|enjoy", summary), case["basis"]
