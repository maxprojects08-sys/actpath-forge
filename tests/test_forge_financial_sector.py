"""Article 17/18/19/26/72/74 financial-sector notes, not risk exceptions."""
from dataclasses import replace
import json
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from actpath.audit import run_audit
from actpath.audit_types import AuditProfile
from actpath.eval.reference_rules import duties, evaluate
from actpath.financial_sector import financial_signal
from api.index import app

SOURCE = Path(__file__).resolve().parents[1] / "data" / "ai_act.json"
NODES = {n["id"]: n for n in json.loads(SOURCE.read_text())["nodes"]}
BANK = "Our bank builds an AI system that evaluates creditworthiness of individual loan applicants and sets their credit score."
PROVIDER_NOTES = {
    "provider_quality_management": "Article 17(4)", "provider_documentation_retention": "Article 18(3)",
    "provider_logs_retention": "Article 19(2)", "provider_post_market_monitoring": "Article 72(4)",
}
DEPLOYER_NOTES = {"deployer_monitoring_and_notice": "Article 26(5)", "deployer_log_retention": "Article 26(6)"}


def classify(client, *, text=BANK, role="provider", points=("5(b)",), sector=None, rules=True, **answers):
    if sector is not None:
        answers["financial_sector"] = sector
    response = client.post("/api/forge/classify", json={"description": text, "role": role,
                           "annex_iii_points": list(points), "answers": answers, "all_duties": True,
                           "as_of": "2028-01-15", "financial_sector_rules": rules})
    assert response.status_code == 200, response.text
    return response.json()


def assert_exact_source(note):
    source = NODES[note["source_node_id"]]
    assert note["quote"] in source["verbatim_text"]
    assert note["eurlex_url"] == source["source_url"]


def notes(result):
    return {d["id"]: d["financial_sector_note"] for d in result["duties"] if "financial_sector_note" in d}


@pytest.mark.parametrize("role,expected", [("provider", PROVIDER_NOTES), ("deployer", DEPLOYER_NOTES)])
def test_ask_once_and_keep_every_duty(client, role, expected):
    asked = classify(client, role=role)
    assert asked["status"] == "needs_input" and asked["question"]["id"] == "financial_sector"
    assert asked["verdict"] is None and not asked["duties"]
    opts = {o["value"]: o["facts"]["financial_sector"] for o in asked["question"]["options"]}
    assert set(opts) == {"regulated_direct", "regulated_other", "no", "unsure"}
    results = {answer: classify(client, role=role, sector=opts[answer]) for answer in opts}
    ordinary = results["no"]
    for result in results.values():
        assert result["verdict"]["label"] == "HIGH-RISK"
        assert result["duty_ids"] == ordinary["duty_ids"]
        assert result["deadlines"] == ordinary["deadlines"]
        assert [(d["id"], d["applies_from"]) for d in result["duties"]] == [(d["id"], d["applies_from"]) for d in ordinary["duties"]]
    for answer in ("no", "unsure"):
        assert not notes(results[answer])
        assert "market_surveillance_authority" not in results[answer]
    for answer in ("regulated_direct", "regulated_other"):
        annotations = notes(results[answer])
        assert {k: v["article"] for k, v in annotations.items()} == expected
        for note in annotations.values():
            assert_exact_source(note)
    authority = results["regulated_direct"]["market_surveillance_authority"]
    assert authority["article"] == "Article 74(6)"
    assert_exact_source(authority)
    assert "national authority" in authority["quote"] and "direct connection" in authority["quote"]
    assert "Article 74(7)" in authority["summary"]
    derogation = NODES["text_art_74_par_7"]
    assert authority["exception_article"] == "Article 74(7)"
    assert (authority["exception_quote"], authority["exception_url"]) == (derogation["verbatim_text"], derogation["source_url"])
    assert "market_surveillance_authority" not in results["regulated_other"]
    if role == "provider":
        qms = notes(results["regulated_direct"])["provider_quality_management"]
        assert "points (g), (h) and (i)" in qms["quote"] and "still apply" in qms["summary"]
        pm = notes(results["regulated_direct"])["provider_post_market_monitoring"]
        assert "equivalent level of protection" in pm["quote"] and "point 5 of Annex III" in pm["quote"]
        assert "shall have a choice of integrating" in pm["quote"] and "you may integrate" in pm["summary"]
    else:
        monitor = notes(results["regulated_direct"])["deployer_monitoring_and_notice"]
        assert "monitoring obligation set out in the first subparagraph" in monitor["quote"]
        assert "notification obligations remain" in monitor["summary"]
        assert monitor["quote"].endswith("pursuant to the relevant financial service law.")
        logs = notes(results["regulated_direct"])["deployer_log_retention"]
        assert logs["quote"].startswith("Deployers that are financial institutions")
        assert logs["quote"].endswith("pursuant to the relevant Union financial service law.")


def test_no_provision_for_financial_institutions_is_left_out(client):
    """Every sentence of the Act on financial institutions is quoted. Article 75(1) only keeps Article 74(6) out of the AI Office's competence."""
    quoted = []
    for role in ("provider", "deployer"):
        result = classify(client, role=role, sector="regulated_direct")
        quoted += [note["quote"] for note in [*notes(result).values(), result["market_surveillance_authority"]]]
    sentences = {(node["article"], sentence.strip()) for node in NODES.values() if re.fullmatch(r"text_art_\d+[a-z]*", node["id"])
                 for sentence in re.findall(r"[^.]*\bfinancial institutions\b[^.]*\.", node["verbatim_text"])}
    assert len(sentences) == 8
    assert {article for article, sentence in sentences if not any(sentence in quote for quote in quoted)} == {"Article 75"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.mark.parametrize("role,point,sector", [
    ("provider", "5(b)", "regulated_direct"), ("deployer", "5(c)", "regulated_direct"),
    ("provider", "4(a)", "regulated_other"), ("deployer", "4(a)", "regulated_other"),
    ("provider", "5(b)", "no"), ("deployer", "5(c)", "unsure"),
])
def test_both_engines_agree_on_notes_and_authority(role, point, sector):
    profile = AuditProfile("System", BANK, BANK, annex_iii_points=(point,), role=role,
                           financial_sector=sector, as_of_date="2028-01-15")
    graph = run_audit(profile)
    reference = duties(profile, SOURCE)
    graph_notes = {d["id"]: d["financial_sector_note"] for d in graph.obligations if d.get("financial_sector_note")}
    assert graph_notes == {d.id: d.financial_sector_note for d in reference if d.financial_sector_note}
    assert graph.market_surveillance_authority == evaluate(profile, SOURCE).market_surveillance_authority
    ordinary = run_audit(replace(profile, financial_sector=None))
    assert set(d["id"] for d in graph.obligations) == set(d["id"] for d in ordinary.obligations)
    assert graph.risk_categories == ordinary.risk_categories
    if point == "4(a)":
        assert "provider_post_market_monitoring" not in graph_notes
    if sector in ("no", "unsure"):
        assert not graph_notes


def test_unrelated_bank_customer_is_not_treated_as_our_institution(client):
    vendor = "We develop and sell an AI credit scoring model that banks use to decide whether to grant consumer loans."
    assert not financial_signal(vendor)
    result = classify(client, text=vendor)
    assert result["verdict"]["label"] == "HIGH-RISK" and not notes(result)
    assert "market_surveillance_authority" not in result


def test_minimal_and_prohibited_do_not_get_financial_notes(client):
    minimal = classify(client, text="Our bank uses AI only to detect fraudulent card payments.", points=(), sector=None)
    assert minimal["status"] == "classified" and minimal["verdict"]["label"] == "MINIMAL"
    prohibited = classify(client, text="Our bank deploys AI to infer employee emotions at work.", role="deployer",
                          points=("1(c)",), sector="regulated_direct", possible_prohibited_practices=["emotion_workplace_or_school"])
    assert prohibited["verdict"]["label"] == "PROHIBITED" and not notes(prohibited)
    assert "market_surveillance_authority" not in prohibited


@pytest.mark.parametrize("role", ["provider", "deployer"])
def test_setting_off_by_default_changes_nothing(client, role):
    """Without the admin opt-in a bank text is classified as before: no question, no notes, no authority."""
    default = client.post("/api/forge/classify", json={"description": BANK, "role": role, "annex_iii_points": ["5(b)"],
                          "all_duties": True, "as_of": "2028-01-15"}).json()
    off = classify(client, role=role, rules=False)
    answered_but_off = classify(client, role=role, rules=False, sector="regulated_direct")
    for result in (default, off, answered_but_off):
        assert result["status"] == "classified" and result["verdict"]["label"] == "HIGH-RISK"
        assert not notes(result) and "market_surveillance_authority" not in result
    assert off["duty_ids"] == default["duty_ids"] == answered_but_off["duty_ids"]
    on = classify(client, role=role, sector="regulated_direct")
    assert on["duty_ids"] == default["duty_ids"] and notes(on)


def test_public_demo_profiles_do_not_mention_the_optional_fact(client):
    profiles = [demo["profile"] for demo in client.get("/api/demos").json()["demos"]]
    assert profiles and not any("financial_sector" in profile for profile in profiles)


def test_finance_status_invalid_is_rejected(client):
    response = client.post("/api/forge/classify", json={"description": BANK, "role": "provider",
                           "answers": {"financial_sector": "yes"}, "financial_sector_rules": True})
    assert response.status_code in (400, 422)
