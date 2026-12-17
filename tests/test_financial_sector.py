"""Financial services: confirmed context annotates high-risk duties, never the verdict."""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from actpath.audit import run_audit
from actpath.audit_types import AuditProfile
from actpath.eval.reference_rules import duties, evaluate
from actpath.financial_sector import FINANCIAL_SIGNAL
from api.index import app
from scripts.build_graph import DEFAULT_SOURCE
from scripts.import_act_text import CONSOLIDATED, ORIGINAL, ORIGINAL_URL

CLIENT = TestClient(app)
CREDIT = ("Our bank builds an AI model that evaluates the creditworthiness of individual loan applicants "
          "and sets their credit score.")
NODES = {n["id"]: n for n in json.loads(DEFAULT_SOURCE.read_text(encoding="utf-8"))["nodes"]}
PROVIDER = {
    "provider_quality_management": "Article 17(4)",
    "provider_documentation_retention": "Article 18(3)",
    "provider_logs_retention": "Article 19(2)",
    "provider_post_market_monitoring": "Article 72(4)",
}
DEPLOYER = {"deployer_monitoring_and_notice": "Article 26(5)"}


def assert_official_excerpt(article: str, quote: str, url: str) -> None:
    number, paragraph = map(int, article.removeprefix("Article ").rstrip(")").split("("))
    anchor = f"{number:03}.{paragraph:03}"
    assert url == f"{ORIGINAL_URL}#{anchor}"
    # Check the target exists and our graph excerpt is verbatim in both editions.
    for path, target in ((ORIGINAL, anchor), (CONSOLIDATED, f"art_{number}")):
        element = ET.parse(path).find(f'.//*[@id="{target}"]')
        assert element is not None
        assert quote in " ".join(" ".join(element.itertext()).split())


def classify(**body):
    response = CLIENT.post("/api/forge/classify", json={"description": CREDIT, "all_duties": True, **body})
    assert response.status_code == 200, response.text
    return response.json()


def test_confirmation_is_opt_in_and_does_not_change_verdict_dates_or_duties():
    plain = classify()
    assert plain["status"] == "classified" and plain["verdict"]["label"] == "HIGH-RISK"
    assert not any("financial_sector_note" in d for d in plain["duties"])
    assert "market_surveillance_authority" not in plain
    prompt = classify(financial_sector_guidance=True)
    assert prompt["status"] == "needs_input" and prompt["question"]["id"] == "financial_sector"
    assert prompt["verdict"] is None and not prompt["duties"]
    assert prompt["system"]["role"] == "provider"
    assert {o["value"] for o in prompt["question"]["options"]} == {"regulated_direct", "regulated_other", "no", "unsure"}
    for option in prompt["question"]["options"]:
        result = classify(financial_sector_guidance=True, answers=option["facts"])
        assert result["question"] is None
        for key in ("verdict", "duty_count", "duty_ids", "deadlines", "next_deadline"):
            assert result[key] == plain[key]
        assert [{k: v for k, v in d.items() if k != "financial_sector_note"} for d in result["duties"]] == plain["duties"]
        assert ("market_surveillance_authority" in result) == (option["value"] == "regulated_direct")
        if option["value"] in ("no", "unsure"):
            assert result == plain
        else:
            assert {d["id"]: d["financial_sector_note"]["article"] for d in result["duties"]
                    if "financial_sector_note" in d} == PROVIDER


@pytest.mark.parametrize("role,point,expected", [
    ("provider", "5(b)", PROVIDER),
    ("deployer", "5(c)", DEPLOYER),
    # Annex III 4(a) is recruitment, not the Article 72(4) point 5 financial extension.
    ("provider", "4(a)", {k: v for k, v in PROVIDER.items() if v != "Article 72(4)"}),
])
def test_same_notes_in_both_engines_and_verbatim_source_for_each(role, point, expected):
    profile = AuditProfile("Example", "Example", "Example", role=role, annex_iii_points=(point,),
                           financial_sector="regulated_direct")
    audit = run_audit(profile)
    ref = evaluate(profile, DEFAULT_SOURCE)
    baseline = evaluate(replace(profile, financial_sector=None), DEFAULT_SOURCE)
    assert (ref.verdict, ref.articles, ref.key_date) == (baseline.verdict, baseline.articles, baseline.key_date)
    notes = {d["id"]: d["financial_sector_note"] for d in audit.obligations if "financial_sector_note" in d}
    assert notes == ref.financial_sector_notes == {
        d.id: d.financial_sector_note for d in duties(profile, DEFAULT_SOURCE) if d.financial_sector_note
    }
    assert {k: n["article"] for k, n in notes.items()} == expected
    assert any(q["name"] == "financial_sector_sources" and q["status"] == "succeeded" for q in audit.query_runs)
    for note in notes.values():
        article = note["article"].removeprefix("Article ").split("(")[0]
        assert note["quote"] in NODES[f"text_art_{article}"]["verbatim_text"]
        assert "financial institutions" in note["quote"]
        assert_official_excerpt(note["article"], note["quote"], note["eurlex_url"])
    if role == "provider":
        assert "(g), (h) and (i)" in notes["provider_quality_management"]["quote"]
        if point == "5(b)":
            assert "equivalent level of protection" in notes["provider_post_market_monitoring"]["quote"]
            assert "point 5 of Annex III" in notes["provider_post_market_monitoring"]["quote"]
    else:
        assert notes["deployer_monitoring_and_notice"]["quote"].startswith("For deployers that are financial institutions")
        assert "notification or suspension" in notes["deployer_monitoring_and_notice"]["summary"]
    authority = audit.market_surveillance_authority
    assert authority == ref.market_surveillance_authority
    assert authority["quote"] == NODES["text_art_74_par_6"]["verbatim_text"]
    assert authority["exception_quote"] == NODES["text_art_74_par_7"]["verbatim_text"]
    assert_official_excerpt(authority["article"], authority["quote"], authority["eurlex_url"])
    assert_official_excerpt(authority["exception_article"], authority["exception_quote"], authority["exception_url"])


@pytest.mark.parametrize("as_of,known_on", [
    ("2025-01-01", None),
    ("2028-07-27", "2025-01-01"),
    ("2026-07-27", "2026-07-27"),
])
def test_financial_sources_are_available_as_known_without_altering_schedules(as_of, known_on):
    profile = AuditProfile("Bank", CREDIT, CREDIT, role="provider", annex_iii_points=("5(b)",),
                           as_of_date=as_of, as_known_on=known_on, financial_sector="regulated_direct")
    audit = run_audit(profile)
    ref = evaluate(profile, DEFAULT_SOURCE)
    plain = evaluate(replace(profile, financial_sector=None), DEFAULT_SOURCE)
    assert ref.key_date == plain.key_date
    notes = {d["id"]: d["financial_sector_note"] for d in audit.obligations if "financial_sector_note" in d}
    assert notes == ref.financial_sector_notes and notes.keys() == PROVIDER.keys()
    assert all(n["eurlex_url"].startswith(ORIGINAL_URL + "#") for n in notes.values())
    authority = audit.market_surveillance_authority
    assert authority == ref.market_surveillance_authority
    assert authority["eurlex_url"] == f"{ORIGINAL_URL}#074.006"
    assert authority["exception_url"] == f"{ORIGINAL_URL}#074.007"


@pytest.mark.parametrize("changes", [
    {"role": "provider", "answers": {"provides_gpai_model": True}},
    {"description": "Our bank uses a vendor machine learning model to filter spam in our internal mailbox.",
     "annex_iii_points": [], "role": "deployer"},
    {"description": "Our bank uses AI to infer employee emotions at work from webcam images during performance reviews.",
     "role": "deployer"},
    {"description": "Our bank uses an AI to convert CVs to a common format before recruiters read them.",
     "role": "deployer", "annex_iii_points": ["4(a)"],
     "answers": {"exception_task_codes": ["narrow_procedural"], "human_final_decision": True}},
])
def test_financial_context_does_not_interrupt_or_annotate_other_tiers(changes):
    body = {"financial_sector_guidance": True, **changes}
    result = classify(**body)
    assert result["status"] == "classified" and result["verdict"]["label"] != "HIGH-RISK"
    assert result == classify(**{**body, "answers": {**body.get("answers", {}), "financial_sector": "regulated_direct"}})


def test_trigger_words_are_only_hints_and_answers_must_be_explicit_codes():
    for hint in ("a bank", "credit institution", "insurer", "investment firm", "regulated by the ECB",
                 "supervised by EBA", "regulated by EIOPA", "regulated by the national supervisor"):
        assert FINANCIAL_SIGNAL.search(hint)
    assert not FINANCIAL_SIGNAL.search("bankruptcy or riverbank")
    assert classify(description="We build AI to rank job applicants.", financial_sector_guidance=True,
                    role="provider")["status"] == "classified"
    for value in (True, "yes", ["regulated_direct"], "private-bank-identifier"):
        response = CLIENT.post("/api/forge/classify", json={"description": CREDIT, "answers": {"financial_sector": value}})
        assert response.status_code == 400
        assert "private-bank-identifier" not in response.text
