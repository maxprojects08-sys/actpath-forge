"""Annex I detail is optional, as-of, source-bound, and never an alternative risk classifier."""

import json
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from actpath.audit_types import AuditProfile
from actpath.db import cached_reads
from actpath.eval.reference_rules import product_route as reference_route
from actpath.graph_audit import product_route
from api.index import app
from scripts.build_graph import DEFAULT_SOURCE


BASE = AuditProfile("CE", "AI safety component in a medical device.", "Safety",
                    annex_i_product=True, as_of_date="2026-12-16")
NODES = {n["id"]: n for n in json.loads(DEFAULT_SOURCE.read_text(encoding="utf-8"))["nodes"]}


def test_both_engines_agree_on_all_current_entries_and_verbatim_quotes():
    # The current Annex I starts at point 2; 2026/1744 moved machinery to B.21.
    profile = replace(BASE, system_description="An unnamed AI safety component.")
    with cached_reads():
        question = product_route(profile, "check")
        assert question["status"] == "needs_input"
        assert [o["value"] for o in question["question"]["options"]] == [*map(str, range(2, 22)), "unsure"]
        for point in range(2, 22):
            guide = product_route(profile, str(point))
            assert guide == reference_route(profile, str(point), DEFAULT_SOURCE)
            law = NODES[f"text_anx_i_point_{point - 1:03}"]
            assert guide["section"] == ("A" if point <= 12 else "B")
            assert guide["url"] == law["source_url"]
            assert law["verbatim_text"].startswith(guide["act"] + " of the European Parliament")
            assert guide["applies_from"] == NODES["date_annex_i"]["effective_date"]
            assert guide["date_url"] == NODES["text_art_113"]["source_url"]
            assert guide["source"] == "answer"
            for quote in guide["quotes"]:
                node = next(n for n in NODES.values() if n.get("source_url") == quote["url"]
                            and n["article"] == quote["article"] and n["id"].startswith("text_art_"))
                assert quote["text"] == node["verbatim_text"]
            if point <= 12:
                assert [q["article"] for q in guide["quotes"]] == ["Article 43(3)", "Article 11(2)"]
            else:
                assert guide["quotes"][0]["article"] == "Article 2(2)"
                if point == 21:
                    assert len(guide["quotes"]) == 1
                else:
                    assert guide["act"] in guide["quotes"][1]["text"]


@pytest.mark.parametrize(("description", "point"), [
    ("An AI toy car", "2"), ("AI inside an in vitro diagnostic medical device", "12"),
    ("Medical device software", "11"), ("Safety for forestry vehicles", "15"),
    ("Marine equipment", "16"), ("Unmanned aircraft", "20"), ("Machinery", "21"),
    ("A safety component.\n\nContext from Teamwork Graph (linked work):\nMedical device", None),
    ("Not a medical device", None), ("A toy used with a medical device", None),
    ("A car", None), ("An aircraft", None), ("A safety component", None),
])
def test_distinct_product_or_ask(description, point):
    route = reference_route(replace(BASE, system_description=description), "check", DEFAULT_SOURCE)
    assert route["status"] == ("matched" if point else "needs_input")
    assert route.get("point") == point


def test_a_historical_screen_never_borrows_a_later_consolidation():
    with cached_reads():
        for profile in (replace(BASE, as_of_date="2025-08-07"), replace(BASE, as_known_on="2025-08-07")):
            guide = product_route(profile, "check")
            assert guide == reference_route(profile, "check", DEFAULT_SOURCE)
            assert guide == {"status": "unavailable", "applies_from": NODES["date_annex_i_original"]["effective_date"]}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def classify(client, product, choice="check", **props):
    request = {"description": f"AI as a safety component in a {product} assessed by a notified body.",
               "role": "provider", "as_of": BASE.as_of_date, "annex_iii_points": [], **props}
    if choice is not None:
        request.setdefault("answers", {})["annex_i_act"] = choice
    response = client.post("/api/forge/classify", json=request)
    assert response.status_code == 200, response.text
    return response.json()


def test_product_guide_is_opt_in_and_does_not_replace_the_classification(client):
    off = classify(client, "medical device", None)
    on = classify(client, "medical device")
    assert "product_route" not in off
    assert on["product_route"]["act"] == "Regulation (EU) 2017/745"
    assert on["product_route"]["source"] == "text"
    assert on["verdict"] == off["verdict"] and on["duties"] == off["duties"]
    assert on["duty_ids"] == off["duty_ids"]
    assert on["provenance"]["cypher_queries"] == off["provenance"]["cypher_queries"] + 2
    excluded = classify(client, "medical device", answers={"annex_i_product": False})
    assert "product_route" not in excluded
    prohibited = classify(client, "medical device", answers={"possible_prohibited_practices": ["social_scoring"]})
    assert prohibited["verdict"]["label"] == "PROHIBITED" and "product_route" not in prohibited


def test_motor_vehicle_one_question_then_specific_scope_or_unsure(client):
    asked = classify(client, "car")
    assert asked["status"] == "needs_input" and asked["verdict"] is None
    assert asked["question"]["id"] == "annex_i_act"
    options = asked["question"]["options"]
    assert [o["value"] for o in options] == ["18", "19", "unsure"]
    chosen = classify(client, "car", None, answers=options[1]["facts"])
    assert chosen["product_route"]["act"] == "Regulation (EU) 2019/2144"
    assert chosen["product_route"]["quotes"][1]["article"] == "Article 109"
    assert chosen["verdict"]["legal_basis"][0] == "Article 2(2)"
    assert not chosen["duty_ids"] and not chosen["deadlines"] and not chosen["next_deadline"]
    unsure = classify(client, "car", None, answers=options[-1]["facts"])
    assert unsure["question"] is None and unsure["product_route"]["status"] == "unconfirmed"
    assert "act" not in unsure["product_route"]


def test_mixed_product_route_does_not_erase_annex_iii_duties_or_use_their_earlier_date(client):
    both = classify(client, "high-speed train", annex_iii_points=["2"])
    assert both["product_route"]["section"] == "B" and both["duty_ids"]
    assert both["product_route"]["separate_annex_iii"] is True
    assert both["product_route"]["applies_from"] == NODES["date_annex_i"]["effective_date"]
    assert next(d["applies_from"] for d in both["duties"] if d["id"] == "risk_management") == NODES["date_annex_iii"]["effective_date"]


@pytest.mark.parametrize("value", ["1", "399", "19", "<script>", True, ["2"]])
def test_invalid_or_unrelated_selection_cannot_choose_a_different_law(client, value):
    response = client.post("/api/forge/classify", json={
        "role": "provider", "description": BASE.system_description, "answers": {"annex_i_act": value},
    })
    assert response.status_code == 400
