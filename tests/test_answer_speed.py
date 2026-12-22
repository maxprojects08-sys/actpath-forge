"""What makes an answer quick, and that being quick keeps nothing of what a person wrote."""

from __future__ import annotations

import re
import time
from typing import Any

import anyio
import httpx
import pytest
from fastapi.testclient import TestClient

from actpath import extraction, intent_match
import api.forge
import api.index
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


def test_a_failed_head_start_leaves_the_health_answer_alone(monkeypatch: pytest.MonkeyPatch) -> None:
    def broken() -> None:
        raise RuntimeError("no words today")

    monkeypatch.setattr(api.index, "_warm_up", broken)
    answer = TestClient(app).get("/api/health")
    assert answer.status_code == 200
    assert answer.json()["ok"] is True


def test_the_health_answer_does_not_wait_for_the_head_start(monkeypatch: pytest.MonkeyPatch) -> None:
    events: list[str] = []
    monkeypatch.setattr(api.index, "_warm_up", lambda: events.append("head start"))

    async def ask() -> None:
        async def receive() -> dict[str, Any]:
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message: Any) -> None:
            if message["type"] == "http.response.body" and message.get("body"):
                events.append("answer")

        await app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET", "scheme": "http",
                   "path": "/api/health", "raw_path": b"/api/health", "root_path": "", "query_string": b"", "headers": [],
                   "client": ("127.0.0.1", 1), "server": ("test", 80)}, receive, send)

    anyio.run(ask)
    assert events == ["answer", "head start"]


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


def test_people_who_ask_at_once_get_their_answers_one_by_one(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[str] = []

    def check(request: Any) -> dict[str, Any]:
        seen.append(f"start {len(seen)}")
        time.sleep(0.05)
        return {"status": "classified"}

    monkeypatch.setattr(api.forge, "forge_classify", check)

    async def ask(client: httpx.AsyncClient) -> None:
        answer = await client.post("/api/forge/classify", json={"description": "A chatbot answers customers."})
        assert answer.json() == {"status": "classified"}
        seen.append("answer")

    async def four_people() -> None:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            async with anyio.create_task_group() as people:
                for _ in range(4):
                    people.start_soon(ask, client)

    anyio.run(four_people)
    kinds = [event.split()[0] for event in seen]
    assert kinds.count("start") == kinds.count("answer") == 4
    # The first answer leaves before the last check begins: nobody waits for all the others.
    last_start = len(kinds) - 1 - kinds[::-1].index("start")
    assert kinds.index("answer") < last_start
