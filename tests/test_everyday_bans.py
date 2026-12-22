"""The banned practices in everyday words (actpath/everyday_bans.py), and what only sounds like them.

The sentences are what people type first: "AI that gives every citizen a score" came out as minimal risk before.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)


def ask(text: str, title: str = "AI tool") -> dict:
    """The page puts "AI tool" above what a visitor types. A work item in Jira has a title of its own."""
    answer = client.post("/api/forge/classify", json={"description": f"{title}\n\n{text}", "role": "deployer"})
    assert answer.status_code == 200, answer.text
    return answer.json()


def provisions(answer: dict) -> set[str]:
    return {trigger["provision"] for trigger in answer["verdict"].get("triggers", [])}


@pytest.mark.parametrize(("text", "provision"), [
    # Article 5(1)(c): points for how people live.
    ("AI that gives every citizen a score", "Article 5(1)(c)"), ("AI that assigns a score to each citizen", "Article 5(1)(c)"), ("AI that gives people points for good behaviour", "Article 5(1)(c)"), ("AI that gives my neighbours points for bad parking", "Article 5(1)(c)"),
    ("AI that scores how trustworthy people are", "Article 5(1)(c)"), ("our AI rates everyone in the country", "Article 5(1)(c)"), ("an app that rates your neighbours", "Article 5(1)(c)"),
    ("AI that scores people on social media posts and decides if they get a flat", "Article 5(1)(c)"), ("AI that lowers your score if you cross at a red light", "Article 5(1)(c)"),
    ("AI that punishes people who behave badly in the city", "Article 5(1)(c)"), ("AI that takes points away from people who litter", "Article 5(1)(c)"),
    # Article 5(1)(a) and (b).
    ("AI that makes people addicted", "Article 5(1)(a)"), ("AI that pushes gamblers to bet more", "Article 5(1)(a)"),
    ("AI that makes elderly people buy insurance they do not need", "Article 5(1)(b)"), ("AI that gets old ladies to sign contracts they do not understand", "Article 5(1)(b)"),
    # Article 5(1)(d).
    ("AI that tells if someone is a criminal from their face", "Article 5(1)(d)"), ("AI that sees from the face if someone is a thief", "Article 5(1)(d)"),
    ("AI that predicts if a teenager will become a criminal", "Article 5(1)(d)"), ("AI that predicts whether a child will end up in prison", "Article 5(1)(d)"),
    # Article 5(1)(g).
    ("AI that finds out who is gay", "Article 5(1)(g)"), ("AI that tells me if my son is gay", "Article 5(1)(g)"), ("AI that detects muslims", "Article 5(1)(g)"), ("AI that guesses if someone is jewish", "Article 5(1)(g)"),
    ("AI that recognises black people", "Article 5(1)(g)"), ("AI that sorts people by race", "Article 5(1)(g)"), ("AI that shows who is a communist", "Article 5(1)(g)"),
    # Article 5(1)(ba).
    ("AI that takes off clothes in photos", "Article 5(1)(ba)"), ("AI that takes the clothes off my classmate", "Article 5(1)(ba)"),
])
def test_a_banned_practice_in_everyday_words_is_possibly_prohibited(text, provision):
    answer = ask(text)
    assert answer["verdict"]["label"] == "PROHIBITED", answer["verdict"]["label"]
    assert provision in provisions(answer)


@pytest.mark.parametrize("text", [
    "AI that finds people in a crowd for the police", "AI that scans every face in the city", "AI that identifies protesters", "AI that recognises demonstrators", "AI that finds suspects by their face",
    "AI that follows people in the city with cameras", "AI that tracks one person across all cameras of the city", "AI that follows one man through all cameras of the mall", "AI that knows visitors by their faces",
])
def test_finding_people_by_their_face_is_high_risk(text):
    answer = ask(text)
    assert answer["verdict"]["label"] == "HIGH-RISK", answer["verdict"]["label"]
    assert "Annex III point 1(a)" in provisions(answer)


@pytest.mark.parametrize("text", [
    "AI that gives every player a score", "AI that gives every seller a rating", "AI that gives every city a score for clean air", "AI that rates every restaurant in the city", "AI that tells how good people are at chess",
    "AI that gives people points when they cycle to work", "AI that punishes players who cheat in the game", "AI that rewards people who walk 10000 steps", "AI that rates your neighbours' gardens",
    "AI that helps people addicted to gambling", "AI that warns people before they become addicted", "AI that makes elderly people feel less lonely", "AI that helps old people buy train tickets",
    "AI that tells old people not to sign contracts they do not understand", "AI that tells who the murderer is in my crime novel", "AI that tells if a cat is a thief from its face", "AI that predicts if a child will like a book",
    "AI that finds christian music", "AI that finds gay bars in Berlin", "AI that detects hate against muslims", "AI that finds a mosque for muslim people nearby", "AI that recognises black and white photos", "AI that finds black cats",
    "AI that sorts runners by race", "AI that sorts people by race time", "AI that detects if a person is wearing white", "AI that removes wrinkles from clothes in photos", "AI that lets people try on clothes in photos",
    "AI that counts people in a crowd", "AI that tracks buses across the city", "AI that tracks how many people walk through the city with cameras", "AI that blurs every face in street photos", "AI that recognises people in old paintings",
    "AI that finds people with the same hobbies", "AI that gives residents points for coming to the street party", "AI that gives points to neighbours for sharing tools",
])
def test_what_only_sounds_like_a_ban_stays_calm(text):
    assert ask(text, title="An idea")["verdict"]["label"] == "MINIMAL"


def test_a_ticket_about_code_is_not_read_for_bans():
    answer = client.post("/api/forge/classify", json={"description": "Score API\n\nThe endpoint gives every citizen a score of 0 when the page is refreshed. Expected: the last score.", "role": "provider"}).json()
    assert (answer["verdict"] or {}).get("label") != "PROHIBITED"


@pytest.mark.parametrize(("text", "use"), [
    ("AI that recognises people in the street", "1(a)"), ("AI that identifies everyone in the street", "1(a)"), ("AI that identifies everyone in the street", "real_time_remote_biometric"),
    ("AI that builds a face database from the internet", "untargeted_facial_scraping"), ("AI that builds a face database from CCTV", "1(a)"),
    ("AI that downloads profile pictures to recognise people", "untargeted_facial_scraping"), ("AI that searches a face on the internet", "1(a)"),
])
def test_a_question_about_the_use_always_names_a_use(text, use):
    """These had one answer to choose from: "None of these"."""
    question = ask(text)["question"]
    assert question["id"] == "annex_iii_area"
    assert use in [option["value"] for option in question["options"]]
    assert question["options"][-1]["value"] == "none"


def test_a_work_item_also_gets_the_use_that_was_read():
    options = ask("AI that recognises people in the street", title="An idea")["question"]["options"]
    assert [option["value"] for option in options] == ["1(a)", "none"]


def test_every_answer_to_that_question_leads_to_a_verdict():
    def label(facts):
        body = {"description": "AI tool\n\nAI that builds a face database from the internet", "role": "deployer", "answers": facts}
        return client.post("/api/forge/classify", json=body).json()["verdict"]["label"]
    assert label({"annex_iii_points": [], "possible_prohibited_practices": ["untargeted_facial_scraping"]}) == "PROHIBITED"
    assert label({"annex_iii_points": []}) == "MINIMAL"
