"""The quiz "Beat the law" tells the player what the engine answers, for every case and for every changed detail.

forge/test/quiz-cases.test.js checks the other half offline: the stored answers are the ones on screen.
"""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from api.index import app
from scripts.build_quiz import STORED, ask

pytestmark = pytest.mark.slow  # 48 questions to the engine, about half a second each

QUIZ = json.loads(STORED.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as session:
        yield session


@pytest.mark.parametrize("which", ["case", "flip"])
@pytest.mark.parametrize("item", QUIZ, ids=lambda item: item["id"])
def test_the_engine_still_gives_the_stored_answer(client, item, which):
    stored = item[which]
    assert ask(client, stored["role"], stored["text"]) == stored, "run python -m scripts.build_quiz and check the quiz"
