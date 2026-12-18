"""T76: Annex I product route (which product act, Article 43(3), Article 11(2), Article 2(2) Section B)."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from actpath.annex_i_route import annex_i_entries, candidates, section_of
from api.index import app

SOURCE = Path(__file__).resolve().parents[1] / "data" / "ai_act.json"
NODES = {n["id"]: n for n in json.loads(SOURCE.read_text())["nodes"]}
ENTRIES = annex_i_entries(NODES["text_anx_i"]["verbatim_text"])
MEDICAL = "We build AI software that is a safety component of a class II medical device; it reads ECG signals and requires a notified body."
CARS = "Our AI emergency braking system for passenger cars detects pedestrians."
ROBOT = "Our AI vision system is the safety function of an industrial robot arm; a notified body assesses it."
VAGUE = "We build an AI safety component for a CE-marked product that needs a notified body."


@pytest.fixture(scope="module")
def client():
    return TestClient(app)


def classify(client, text, *, route=True, as_of="2026-12-18", **answers):
    response = client.post("/api/forge/classify", json={"description": text, "role": "provider", "answers": answers,
                                                         "as_of": as_of, "annex_i_route": route, "all_duties": True})
    assert response.status_code == 200, response.text
    return response.json()


def assert_exact(part):
    node = NODES[part["source_node_id"]]
    assert part["quote"] == node["verbatim_text"].strip()
    assert part["eurlex_url"] == node["source_url"]


def test_annex_i_entries_come_from_the_legal_text():
    text = NODES["text_anx_i"]["verbatim_text"]
    assert sorted(ENTRIES) == list(range(2, 22)), "entry 1 (Directive 2006/42/EC) is deleted from Section A"
    for number, title in ENTRIES.items():
        assert f"{number}. {title}" in text
    assert "2017/745" in ENTRIES[11] and "medical devices" in ENTRIES[11]
    assert "2023/1230" in ENTRIES[21] and "machinery" in ENTRIES[21]
    assert [section_of(n) for n in (2, 12, 13, 21)] == ["A", "A", "B", "B"]
    assert text.index("Section B") < text.index("13. Regulation (EC) No 300/2008")


@pytest.mark.parametrize("text,expected", [
    (MEDICAL, [11]), ("in vitro diagnostic medical device software", [12]), ("an AI teddy bear toy", [2]),
    ("pressure vessel monitoring", [7]), ("a cargo ship collision avoidance", [16]), (CARS, [18, 19]),
    (ROBOT, [21]), (VAGUE, []), ("lift door safety controller", [4]),
])
def test_candidates_only_when_the_text_names_the_product(text, expected):
    assert candidates(text, ENTRIES) == expected


def test_section_a_route_quotes_the_law_and_keeps_every_duty(client):
    plain = classify(client, MEDICAL, route=False)
    routed = classify(client, MEDICAL)
    assert "product_route" not in plain
    assert routed["verdict"] == plain["verdict"] and routed["duty_ids"] == plain["duty_ids"]
    route = routed["product_route"]
    assert route["section"] == "A" and route["act"]["point"] == 11 and route["act"]["title"] == ENTRIES[11]
    assert route["conformity"]["article"] == "Article 43(3)" and route["documentation"]["article"] == "Article 11(2)"
    assert_exact(route["conformity"]) and assert_exact(route["documentation"])
    assert "single set of technical documentation" in route["documentation"]["quote"]
    assert route["application_date"] == {"date": NODES["date_annex_i"]["effective_date"], "article": NODES["date_annex_i"]["article"],
                                         "source_node_id": "date_annex_i"}


def test_application_date_follows_the_law_as_known_on_a_day(client):
    """Before Regulation (EU) 2026/1744 was recorded, the original Article 113(3)(c) date applied."""
    response = client.post("/api/forge/classify", json={
        "description": MEDICAL, "role": "provider", "annex_i_route": True, "as_of": "2026-06-01",
        "answers": {}})
    assert response.status_code == 200
    route = response.json()["product_route"]
    assert route["application_date"]["source_node_id"] == "date_annex_i_original"
    assert route["application_date"]["date"] == NODES["date_annex_i_original"]["effective_date"]


def test_unnamed_product_asks_one_question_listing_section_a_acts(client):
    asked = classify(client, VAGUE)
    assert asked["status"] == "needs_input" and asked["question"]["id"] == "annex_i_act"
    values = [o["value"] for o in asked["question"]["options"]]
    assert values == [str(n) for n in range(2, 13)] + ["none"]
    picked = classify(client, VAGUE, annex_i_act="9")
    assert picked["product_route"]["act"]["point"] == 9
    unsure = classify(client, VAGUE, annex_i_act="none")
    assert unsure["product_route"]["act"] is None and "Confirm which act" in unsure["product_route"]["note"]
    assert unsure["duty_ids"] == picked["duty_ids"] == classify(client, VAGUE, route=False)["duty_ids"]


def test_section_b_quotes_article_2_2_and_runs_no_conformity_assessment(client):
    cars = classify(client, CARS)
    assert cars["duty_count"] == 0 and "Section B" in cars["verdict"]["plain_label"]
    route = cars["product_route"]
    assert route["section"] == "B" and route["scope"]["article"] == "Article 2(2)" and "conformity" not in route
    assert_exact(route["scope"])
    assert "Articles 102 to 112" in route["scope"]["quote"]
    assert [c["point"] for c in route["candidates"]] == [18, 19] and route["act"] is None
    assert "does not run an AI Act conformity assessment" in route["note"]


def test_machinery_is_section_b_in_the_consolidated_annex_only_with_the_setting_on(client):
    off = classify(client, ROBOT, route=False)
    on = classify(client, ROBOT)
    assert off["duty_count"] > 0 and "product_route" not in off, "default behaviour is unchanged"
    assert on["product_route"]["section"] == "B" and on["product_route"]["act"]["point"] == 21
    assert on["duty_count"] == 0 and "Section B" in on["verdict"]["plain_label"]


def test_invalid_answer_is_rejected_and_other_verdicts_are_untouched(client):
    response = client.post("/api/forge/classify", json={"description": MEDICAL, "role": "provider", "annex_i_route": True,
                                                         "answers": {"annex_i_act": "99"}})
    assert response.status_code in (400, 422)
    hiring = classify(client, "Our HR team uses an AI tool that ranks job applicants' CVs and shortlists candidates.")
    assert "product_route" not in hiring
