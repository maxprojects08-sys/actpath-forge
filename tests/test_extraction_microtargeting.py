"""Annex III 8(b): microtargeting is targeting inside a compound word, typos included."""
import pytest

from actpath.extraction import suggest_from_description


@pytest.mark.parametrize("text", ["Electoral microtargeting", "Electoral mcirotargeting", "Electoral microtargetnig"])
def test_electoral_microtargeting_is_8b(text):
    assert "8(b)" in suggest_from_description(text)["annex_iii_points"]


def test_denied_microtargeting_is_not_8b():
    assert "8(b)" not in suggest_from_description("We do no microtargeting; it counts election ballots.")["annex_iii_points"]
