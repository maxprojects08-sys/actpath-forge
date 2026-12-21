"""Legal quality audit of the Forge classify endpoint: 53 AI systems checked against Regulation (EU) 2024/1689.

The cases live in forge/eval/legal-audit.json with the provision that decides each one. Each case is played the
way the Rovo agent plays it: when the endpoint asks a question, the option matching the case is picked.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)
CASES = json.loads((Path(__file__).resolve().parents[1] / "forge" / "eval" / "legal-audit.json").read_text())["cases"]


def play(case: dict) -> dict:
    answers: dict = {}
    for _ in range(5):
        response = client.post("/api/forge/classify",
                                json={"description": case["description"], "role": case["role"], "answers": answers})
        assert response.status_code == 200, response.text
        result = response.json()
        if result["status"] != "needs_input":
            return result
        options = result["question"]["options"]
        want = case.get("points")
        pick = next((o for o in options if want and sorted(o["facts"].get("annex_iii_points", [None])) == sorted(want)), None)
        if pick is None and want == []:
            pick = next((o for o in options if o["facts"].get("annex_iii_points") == []), None)
        if result["question"]["id"] == "financial_sector":
            # The existing cases do not establish statutory financial regulation; do not assume it.
            pick = next(o for o in options if o["value"] == "unsure")
        else:
            pick = next((o for o in options if o["value"] in case.get("pick", [])), pick) or options[0]
        answers.update(pick["facts"])
    raise AssertionError(f"{case['id']}: still asking after five answers")


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_legal_audit_case(case: dict) -> None:
    result = play(case)
    expected = case["verdict"] if isinstance(case["verdict"], list) else [case["verdict"]]
    assert result["verdict"]["label"] in expected, f"{case['basis']}: got {result['verdict']['label']}"
    points = sorted(p["point_code"] for p in result["system"]["annex_iii_points"])
    if case.get("points"):
        assert points == sorted(case["points"]), case["basis"]
    for duty in case.get("must", []):
        assert duty in result["duty_ids"], f"{case['basis']}: {duty} missing"
    for duty in case.get("mustNot", []):
        assert duty not in result["duty_ids"], f"{case['basis']}: {duty} must not apply"
    for duty in result["duties"]:
        assert duty["article"] and duty["eurlex_url"].startswith("https://eur-lex.europa.eu/"), duty["id"]
    assert "not legal advice" in result["disclaimer"]


def test_annex_iii_and_annex_i_duty_takes_the_earlier_date() -> None:
    case = next(c for c in CASES if c["id"] == "water-network-safety")
    dates = {d["applies_from"] for d in play(case)["duties"] if d["id"] == "risk_management"}
    assert dates == {"2027-12-02"}, "Annex III point 2 duties apply from the Annex III date"


def test_scope_exclusion_is_asked_and_a_no_keeps_the_normal_check() -> None:
    text = "Our defence ministry uses AI exclusively for military targeting decisions."
    asked = client.post("/api/forge/classify", json={"description": text, "role": "deployer"}).json()
    assert asked["status"] == "needs_input" and asked["question"]["id"] == "scope_exclusion"
    no = next(o for o in asked["question"]["options"] if o["value"] == "no")
    answered = client.post("/api/forge/classify", json={"description": text, "role": "deployer", "answers": no["facts"]}).json()
    assert answered["status"] == "classified" and answered["verdict"]["label"] != "OUT OF SCOPE"
    yes = next(o for o in asked["question"]["options"] if o["value"] == "yes")
    out = client.post("/api/forge/classify", json={"description": text, "role": "deployer", "answers": yes["facts"]}).json()
    assert out["verdict"]["label"] == "OUT OF SCOPE" and out["verdict"]["legal_basis"] == ["Article 2(3)"]
    assert out["duties"] == [] and "not legal advice" in out["disclaimer"]


def test_personal_use_exclusion_is_not_offered_to_providers() -> None:
    text = "An app that tags faces in my own family photos, purely for personal non-professional use."
    result = client.post("/api/forge/classify", json={"description": text, "role": "provider"}).json()
    assert (result.get("question") or {}).get("id") != "scope_exclusion"
    forced = client.post("/api/forge/classify", json={"description": text, "role": "provider", "answers": {"scope_exclusion": "2(10)"}}).json()
    assert (forced.get("verdict") or {}).get("label") != "OUT OF SCOPE"


def test_prohibited_legal_basis_names_only_the_matching_article_5_point() -> None:
    case = next(c for c in CASES if c["id"] == "missing-children-rbi")
    basis = play(case)["verdict"]["legal_basis"]
    assert "Article 5(1)(h)" in basis and not any("5(1)(e)" in b or "point e" in b for b in basis)


def test_a_toy_car_is_not_treated_as_a_section_b_vehicle() -> None:
    from api.forge import section_b
    result = {"verdict": {"plain_label": "Potential high-risk product AI — Article 6(1) and Annex I"}, "duties": [{"id": "x"}]}
    assert section_b(result, "A remote-controlled toy car with an AI voice assistant")["duties"] == [{"id": "x"}]
    assert section_b(result, "An AI driver assistance system for cars")["duties"] == []


def test_an_annex_iii_verdict_is_never_a_section_b_product() -> None:
    """Regression (demo item PLAT-33511): "Annex I" inside "Annex III" and "train the model" read as a rail product."""
    from api.forge import section_b
    annex_iii = {"verdict": {"plain_label": "Potential high-risk AI system — Article 6(2) and Annex III"}, "duties": [{"id": "x"}]}
    assert section_b(annex_iii, "Train the scoring model that ranks job applicants for the bus company")["duties"] == [{"id": "x"}]
    annex_i = {"verdict": {"plain_label": "Potential high-risk product AI — Article 6(1) and Annex I"}, "duties": [{"id": "x"}]}
    assert section_b(annex_i, "We train the safety model of an AI-based medical device")["duties"] == [{"id": "x"}]
    assert section_b(annex_i, "AI braking safety component for high-speed trains")["duties"] == []
    assert section_b(annex_i, "AI collision avoidance for railway rolling stock")["duties"] == []
