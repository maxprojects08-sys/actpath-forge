"""Legal quality audit of the Forge classify endpoint: 42 AI systems checked against Regulation (EU) 2024/1689.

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
