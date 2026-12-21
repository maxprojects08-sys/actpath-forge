"""Regression test: the denied-practice masking must not be vulnerable to catastrophic backtracking.

``mask_denied_practices`` runs on every ``POST /api/forge/classify`` call, before any other work. A valid
description (<= 10,000 characters) that names a practice many times with no sentence punctuation used to drive the
``_NEGATED_PRACTICE`` regex into catastrophic backtracking (minutes), so a single caller could hang the serverless
function past its 30 s limit. These inputs must now mask in well under a second, and realistic denial/removal
wording must still be masked exactly as before.
"""

from __future__ import annotations

import signal
import time

import pytest

from api.forge import mask_denied_practices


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
