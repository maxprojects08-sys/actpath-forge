"""Regression test: the denied-practice masking must not be vulnerable to catastrophic backtracking.

``mask_denied_practices`` runs on every ``POST /api/forge/classify`` call, before any other work. A valid
description (<= 10,000 characters) that names a practice many times with no sentence punctuation used to drive the
``_NEGATED_PRACTICE`` regex into catastrophic backtracking (minutes), so a single caller could hang the serverless
function past its 30 s limit. These inputs must now mask in well under a second, and realistic denial/removal
wording must still be masked exactly as before.

The second part sends hostile descriptions through the whole check: a pattern anywhere in it can hang, not only the
masking. A row of dashes after a made-up picture took 48 seconds once, in a description of 56 characters.
"""

from __future__ import annotations

import signal
import time

import pytest

from fastapi.testclient import TestClient

from api.forge import mask_denied_practices
from api.index import app


class _Timeout(Exception):
    pass


def _run_within(seconds: float, text: str) -> str:
    """Run the masking under a hard wall-clock budget so a pathological regex fails instead of hanging the suite."""
    def _raise(_signum: int, _frame: object) -> None:
        raise _Timeout()

    previous = signal.signal(signal.SIGALRM, _raise)
    signal.setitimer(signal.ITIMER_REAL, seconds)
    try:
        return mask_denied_practices(text)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


# Valid descriptions (<= 10,000 characters) with no sentence punctuation. Each used to backtrack for minutes.
HOSTILE_INPUTS = [
    "biometric x " * 830,
    "emotion detection face recognition social scoring " * 205,
    "face recognition " + "x " * 4900 + "removed",
    "a" * 9990,
]


@pytest.mark.parametrize("text", HOSTILE_INPUTS)
def test_mask_denied_practices_is_not_catastrophic(text: str) -> None:
    # 5 s is far above the real cost (< 0.1 s) but well below the catastrophic cost (minutes on a loaded host).
    truncated = text[:10_000]
    start = time.perf_counter()
    _run_within(5.0, truncated)
    assert time.perf_counter() - start < 5.0


def test_mask_denied_practices_still_masks_removed_and_negated() -> None:
    """Behaviour pin: the masking the classifier relies on must be unchanged for realistic wording."""
    # A removal clause is blanked (so the rules do not read the practice as present).
    assert "emotion recognition" not in mask_denied_practices("The emotion recognition feature was removed in v2.")
    assert "facial recognition" not in mask_denied_practices("Our facial recognition module was switched off last week")
    # A negated practice is blanked.
    assert "facial recognition" not in mask_denied_practices("We do not use facial recognition for anything")
    # A practice that is genuinely in use (no negation, no removal) is left untouched.
    assert "facial recognition" in mask_denied_practices("The system performs facial recognition on every visitor")


# Each of these reached a pattern that could split the same text in many ways.
HOSTILE_DESCRIPTIONS = {
    "a row of dashes": "Our tool makes a deepfake " + "-" * 30,
    "a long row of dashes": "Our tool makes a deepfake " + "-" * 9_900,
    "a table line": "Our tool makes AI-generated images " + "|---" * 2_000,
    "dashes with spaces": "Our tool makes a deepfake " + "- " * 4_900,
    "apostrophes": "Our tool makes a deepfake " + "'" * 9_900,
    "apostrophes after a grading word": "Our AI marks " + "'" * 60 + " and the performance score " + "'" * 9_800,
    "empty lines": "Our AI" + "\n" * 9_900 + "x",
    "spaces": "Our AI" + " " * 9_900 + "x",
    "one long word": "Our AI " + "a" * 9_900,
    "hyphens in a word": "We build an AI that " + "high-" * 1_900,
    "a denied list": "The AI does not rank, " + "ly " * 3_300,
    "one word again and again": "AI " + "delete " * 1_400,
    "people again and again": "We build an AI that " + "monitor employees " * 540,
    "dashes after a choice": "Our HR AI ranks " + "-" * 9_900,
    "hyphens after a choice": "Our HR AI ranks " + "a-" * 4_900,
    "apostrophes after a choice": "Our HR AI ranks " + "'" * 9_900,
    "a choice again and again": "Our HR AI " + "rank the best " * 700,
    "a slash list": "Our HR AI marks " + "inactive/" * 1_090,
}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        test_client.post("/api/forge/classify", json={"description": "We build an AI that ranks job applicants."})  # loads the engine
        yield test_client


@pytest.mark.parametrize("name", HOSTILE_DESCRIPTIONS)
def test_the_whole_check_answers_a_hostile_description_in_time(client: TestClient, name: str) -> None:
    def _raise(_signum: int, _frame: object) -> None:
        raise _Timeout()

    previous = signal.signal(signal.SIGVTALRM, _raise)
    signal.setitimer(signal.ITIMER_VIRTUAL, 20.0)  # stops a hang; the limit itself is below
    start = time.process_time()
    try:
        response = client.post("/api/forge/classify", json={"description": HOSTILE_DESCRIPTIONS[name]})
    finally:
        signal.setitimer(signal.ITIMER_VIRTUAL, 0)
        signal.signal(signal.SIGVTALRM, previous)
    assert response.status_code == 200
    assert time.process_time() - start < 2.0
