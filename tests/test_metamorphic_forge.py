"""Offline metamorphic checks for the same classification endpoint that Forge calls."""
from functools import lru_cache
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import app
from metamorphic.generators import DEPLOYER_DUTIES, PROVIDER_DUTIES, cases

REPORT = Path(__file__).resolve().parents[1] / "evaluations" / "metamorphic.json"
KNOWN = {row["id"]: row["reason"] for row in json.loads(REPORT.read_text())["failures"]} if REPORT.exists() else {}
RANK = {"OUT OF SCOPE": 0, "MINIMAL": 1, "NOT HIGH-RISK": 1, "TRANSPARENCY": 2, "GPAI": 2,
        "HIGH-RISK": 3, "PROHIBITED": 4}
PROVIDER = set(PROVIDER_DUTIES)
DEPLOYER = set(DEPLOYER_DUTIES)
ELI = "https://eur-lex.europa.eu/"


@pytest.fixture(scope="module")
def classify():
    # Reuse identical read-only requests. Idempotence explicitly bypasses the cache.
    with TestClient(app, raise_server_exceptions=False) as client:
        @lru_cache(maxsize=None)
        def request(payload):
            response = client.post("/api/forge/classify", json=json.loads(payload))
            return response.status_code, response.json() if response.headers.get("content-type") == "application/json" else {
                "error": response.text,
            }

        yield request


def label(data):
    return (data.get("verdict") or {}).get("label")


def outcome(data):
    return data["status"], label(data), set(data.get("duty_ids", []))


def classified(data):
    assert data.get("status") == "classified" and label(data), data.get("question")


def active(data):
    return {duty["id"] for duty in data["duties"] if duty["in_force"]}


def expected_core(payload):
    if payload["role"] == "deployer":
        return DEPLOYER
    # Article 49(1) excludes Annex III point 2 from EU database registration.
    return PROVIDER - {"provider_registration"} if payload["annex_iii_points"] == ["2"] else PROVIDER


def check(case, classify):
    first_payload = json.dumps(case.before, sort_keys=True)
    code, before = classify(first_payload)
    if case.invariant == "before-law":
        # Art. 113 places entry into force on 2024-08-01. Refusing an unsupported date is also safe.
        assert (code == 200 and not active(before)) or code == 400
        return
    assert code == 200, before
    if case.after is not None:
        code, after = classify(json.dumps(case.after, sort_keys=True))
        assert code == 200, after

    if case.invariant == "monotonic":
        # Art. 6(2)-(3). None of these profiles claims the Art. 6(3) exception.
        classified(before)
        classified(after)
        assert RANK[label(after)] >= RANK[label(before)], (label(before), label(after))
    elif case.invariant == "dominance":
        # Art. 5(1). The dates follow both the original and the amended start dates.
        assert label(before) == label(after) == "PROHIBITED", (label(before), label(after))
    elif case.invariant == "profiling":
        # Art. 6(3), final subparagraph.
        assert label(before) == "HIGH-RISK", label(before)
    elif case.invariant == "role":
        # Core provider duties from Arts. 9, 11, 16, 43 and 49. Deployer duties from Art. 26.
        assert label(before) == "HIGH-RISK", label(before)
        duties = set(before["duty_ids"])
        required = expected_core(case.before)
        other = (PROVIDER | DEPLOYER) - required
        assert required <= duties and not duties & other, (required - duties, duties & other)
    elif case.invariant == "timing":
        # Art. 113 as amended by Regulation (EU) 2026/1744.
        classified(before)
        assert all(not d["in_force"] or d["applies_from"] and d["applies_from"] <= case.before["as_of"]
                   for d in before["duties"]), before["deadlines"]
    elif case.invariant == "role-duty":
        classified(before)
        required = expected_core(case.before)
        assert (case.duty in before["duty_ids"]) == (case.duty in required), case.duty
    elif case.invariant == "continuity":
        classified(before)
        classified(after)
        assert active(before) <= active(after), active(before) - active(after)
    elif case.invariant == "text":
        assert outcome(before) == outcome(after), (outcome(before), outcome(after))
    elif case.invariant == "repeat":
        assert classify.__wrapped__(first_payload) == (code, before)
    elif case.invariant == "implied-answer":
        assert before["status"] == "needs_input" and before["question"]["id"] == "role"
        option = next(option for option in before["question"]["options"] if option["value"] == "deployer")
        status, answered = classify(json.dumps({**case.before, "answers": option["facts"]}, sort_keys=True))
        assert status == 200 and outcome(answered) == outcome(after), (answered, after)
    elif case.invariant == "citation":
        classified(before)
        assert all((duty["eurlex_url"] or "").startswith(ELI) for duty in before["duties"])
        basis = set(before["verdict"]["legal_basis"])
        assert any(cite["article"] in basis and (cite["eurlex_url"] or "").startswith(ELI)
                   for cite in before["citations"]), (label(before), sorted(basis))
    elif case.invariant == "graph-evidence":
        classified(before)
        assert before["verdict"]["verified"]
        assert all(duty["verified"] for duty in before["duties"])
    else:
        raise AssertionError(f"Unknown invariant: {case.invariant}")


ALL_CASES = list(cases())


@pytest.mark.parametrize("case", [
    pytest.param(case, id=case.id,
                 marks=pytest.mark.xfail(strict=True, raises=AssertionError, reason=KNOWN[case.id]) if case.id in KNOWN else ())
    for case in ALL_CASES
])
def test_forge_legal_invariant(case, classify):
    check(case, classify)
