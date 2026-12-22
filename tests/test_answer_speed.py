"""What makes an answer quick, and that being quick keeps nothing of what a person wrote."""

from __future__ import annotations

import re

import pytest
from fastapi.testclient import TestClient

from actpath import extraction, intent_match
from api.index import _warm_up, app

# Words that are in no word list, next to words that set off many rules and topics.
TEXT = ("Zorblax ranks job applicants for Quintessa recruiters, drafts Frimblewick marketing emails with ChatGPT, answers "
        "Plonkington customers in a chatbot and watches Snizzlebeck employees for stress.")
OWN_WORDS = ("zorblax", "quintessa", "frimblewick", "plonkington", "snizzlebeck")


def test_the_word_patterns_kept_in_memory_never_hold_words_of_a_text(monkeypatch: pytest.MonkeyPatch) -> None:
    kept: list[str] = []

    def record(regex: str) -> re.Pattern[str]:
        kept.append(regex)
        return re.compile(regex)

    monkeypatch.setattr(extraction, "_pattern", record)
    facts = extraction.suggest_from_description(TEXT)
    assert facts["annex_iii_points"] and facts["topics"] and facts["fact_reasons"]
    assert len(set(kept)) > 512, "more patterns than the cache of re holds, which is why this module keeps its own"
    assert [regex for regex in kept if any(word in regex.casefold() for word in OWN_WORDS)] == []


def test_a_second_text_compiles_no_pattern_again() -> None:
    extraction.suggest_from_description(TEXT)
    compiled = extraction._pattern.cache_info().misses
    extraction.suggest_from_description(TEXT)
    assert extraction._pattern.cache_info().misses == compiled


def test_the_health_call_prepares_the_first_check() -> None:
    _warm_up.cache_clear()
    intent_match.default_index.cache_clear()
    extraction._pattern.cache_clear()
    client = TestClient(app)
    assert client.get("/api/health").status_code == 200
    ready = extraction._pattern.cache_info().currsize
    assert ready > 512 and intent_match.default_index.cache_info().currsize == 1
    # Once per process: the next panel that opens asks for nothing of this again.
    extraction._pattern.cache_clear()
    assert client.get("/api/health").status_code == 200
    assert extraction._pattern.cache_info().currsize == 0
