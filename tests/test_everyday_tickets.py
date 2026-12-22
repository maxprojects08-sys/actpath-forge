"""Short tickets in everyday words, half of them harmless and half serious, each with the answer it must get.

A harmless ticket that comes back as high-risk or prohibited is the mistake people notice first, so most of the harmless
ones use the words of the serious ones: a rating of a film, a score of a build, a face on a banknote. The tickets were
written for this file and the rules were corrected with them, so they are examples, not a measure of accuracy.
"""

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("ACTPATH_RATE_PER_MINUTE", "0")

from api.index import app

LINES = [line for line in (Path(__file__).parent / "fixtures" / "everyday_tickets.tsv").read_text(encoding="utf-8").splitlines() if line and not line.startswith("#")]
TICKETS = [line.replace("\\n", "\n").split("|", 2) for line in LINES if not line.startswith("GAP ")]
GAPS = [line.removeprefix("GAP ").split("|", 2) for line in LINES if line.startswith("GAP ")]
OUTSIDE = {"scope_exclusion", "ai_system", "real_system"}


def meets(want: str, answer: dict) -> bool:
    """`want` is a level, or a level and a point of the Act: "HIGH-RISK 4(a)", "PROHIBITED 5(1)(f)"."""
    level, _, point = want.partition(" ")
    if answer["status"] != "classified":
        return level == "OUT" and answer["question"]["id"] in OUTSIDE
    verdict = answer["verdict"]
    if level == "OUT":
        return verdict["label"] == "OUT OF SCOPE"
    named = {item["point_code"] for item in answer["system"]["annex_iii_points"]}
    return verdict["label"] == level and (not point or point in named or point in " ".join([*verdict["legal_basis"], verdict["plain_label"]]))


@pytest.fixture(scope="module")
def ask():
    with TestClient(app) as client:
        yield lambda role, text: client.post("/api/forge/classify", json={"description": text, "role": role}).json()


@pytest.mark.parametrize("want, role, text", TICKETS)
def test_an_everyday_ticket_gets_the_answer_it_must(ask, want: str, role: str, text: str) -> None:
    answer = ask(role, text)
    assert any(meets(one, answer) for one in want.split("/")), (want, answer["status"], answer["verdict"], answer["system"])


@pytest.mark.xfail(strict=True, reason="\"prensa\" is a machine press and the newspapers: the words alone do not tell which")
@pytest.mark.parametrize("want, role, text", GAPS)
def test_a_ticket_that_is_still_misread(ask, want: str, role: str, text: str) -> None:
    assert meets(want, ask(role, text))


def test_the_tickets_are_as_many_harmless_as_serious() -> None:
    serious = sum(want.startswith(("HIGH-RISK", "PROHIBITED")) for want, _, _ in TICKETS)
    assert len(TICKETS) >= 290 and 0.4 < serious / len(TICKETS) < 0.6
