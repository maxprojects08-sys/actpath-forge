"""The first line a reader sees: whose words led to which provision."""

import pytest
from fastapi.testclient import TestClient

from api.forge import quote
from api.index import app

client = TestClient(app)


def answer(description: str, role: str) -> dict:
    response = client.post("/api/forge/classify", json={"description": description, "role": role, "all_duties": True})
    assert response.status_code == 200, response.text
    return response.json()


def triggers(description: str) -> list[dict]:
    return answer(description, "provider")["verdict"]["triggers"]


@pytest.mark.parametrize(("text", "phrase", "around", "expected"), [
    ("Customer support chatbot\n\nChatbot answering questions", "chatbot", 2, "Customer support chatbot"),
    ("Daily report\nOur chatbot answers customers\nMore text", "chatbot", 2, "Our chatbot answers customers"),
    ("Our chatbot answers customers", "chatbot", 1, "Our chatbot answers"),
    ("Title\r\nIt ranks applicants\r\nEnd", "ranks applicants", 2, "It ranks applicants"),
    ("Nothing here", "chatbot", 2, None),
])
def test_a_quote_stays_on_the_line_that_holds_the_words(text: str, phrase: str, around: int, expected: str | None) -> None:
    assert quote(text, phrase, around) == expected


@pytest.mark.parametrize("text", [
    "Customer support chatbot\n\nChatbot answering questions about orders on our website",
    "Workplace emotion recognition\n\nWe read the faces of our employees in video calls to measure stress and mood",
])
def test_the_title_never_runs_into_the_description(text: str) -> None:
    shown = triggers(text)
    assert shown and all("\n" not in t["quote"] and t["quote"] in text for t in shown)


def test_a_possible_prohibition_is_named_before_the_transparency_notice() -> None:
    provisions = [t["provision"] for t in triggers(
        "Workplace emotion recognition\n\nWe read the faces of our employees in video calls to measure stress and mood")]
    assert provisions[0] == "Article 5(1)(f)"
    assert provisions.index("Article 50(3)") > provisions.index("Annex III point 1(c)")


@pytest.mark.parametrize(("role", "own", "of_the_other"), [
    ("deployer", "Article 50(4)", "Article 50(2)"),  # whoever uses it says that it is made with AI
    ("provider", "Article 50(2)", "Article 50(4)"),  # whoever builds it marks what comes out
])
@pytest.mark.parametrize("text", [
    "Our marketing team uses AI to create deep fake videos of real people for advertisements.",
    "We publish AI-generated news articles on matters of public interest without human editorial review.",
])
def test_the_quoted_words_stand_under_the_duty_of_that_role(text: str, role: str, own: str, of_the_other: str) -> None:
    result = answer(text, role)
    quoted = [t["provision"] for t in result["verdict"]["triggers"]]
    assert own in quoted and of_the_other not in quoted
    assert own in [d["article"] for d in result["duties"]]
