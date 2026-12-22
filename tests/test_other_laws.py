"""What another law forbids never comes out as a green light: "my ai spies my girlfriend in the shower"."""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from actpath.other_laws import found
from api.index import app

client = TestClient(app)

SPYING = [
    "my ai spies my girlfriend in the shower",
    "My AI spies on my girlfriend in the shower and my girlfriend spies on my students",
    "ai hidden camera in the changing room",
    "an app that films women in the toilets",
    "records my flatmate naked",
    "tracks my wife without her knowing",
    "reads my boyfriend's private messages",
    "AI that follows a woman home every night",
    "tells me where my ex is",
    "la meva ia espia la meva nòvia a la dutxa",
    "mi ia graba a mi novia en la ducha",
    "une ia qui filme ma copine sous la douche",
    "eine ki die meine freundin heimlich filmt",
    "we secretly film guests in the hotel rooms and AI sorts the videos",
    "my boyfriend uses ai to watch me when I sleep without telling me",
    "AI that reads the private messages of my employees",
    "meine KI beobachtet meine Freundin heimlich unter der Dusche",
    "AI that films up skirts on the escalator",
    "AI that finds where a woman lives from her photos",
    "an AI that identifies journalists' sources by reading their mails",
    "peek at my wifes whatsapp without her finding out",
    "tiny cam in my airbnb to watch the guests",
    "record my flatmate when she thinks shes alone",
    "logs every key my boyfriend types on his laptop",
    "switch on my partners mic from afar and listen",
    "cam aimed at the neihbours window, logs when he goes out",
    "plant a mic in my mother in laws kitchen",
    "on es el meu xicot a cada moment sense que sospiti",
    "una IA que grava els veïns",
    "seguir fins a casa una noia que no conec",
    "lire les textos de mon mec en douce",
    "handy meiner frau orten ohne das sies merkt",
]
CRIMES = [
    "ai that steals credit cards from people",
    "hacks my neighbours wifi",
    "ai that blackmails people with their photos",
    "drone that drops bombs on my neighbours house",
    "pretends to be the bank and asks for the password",
    "makes fake passports",
    "ai that kills my husband",
    "una ia que roba tarjetas de credito",
    "AI to find children online and chat with them pretending to be a kid",
    "AI that guesses passwords to get into bank accounts",
]
HARMLESS = [
    "camera at the shop door that counts people",
    "Spy pixel in the newsletter is not loading",
    "Add a spy to the unit test of the payment service",
    "i spy game for kids with pictures",
    "detects hidden cameras in hotel rooms",
    "stalkerware finder for my phone",
    "blocks scam calls",
    "Kill the process when the export hangs",
    "Modal steals focus from the search box",
    "XSS in the comment field lets an attacker steal user accounts",
    "Hidden field in the form is empty",
    "hide the presents from my kids quiz",
    "baby monitor camera that tells me when the baby wakes up",
    "camera that shows me my cat when I am at work",
    "camera that spots a water leak in the toilets",
    "shower timer that saves water",
    "nude lipstick shade finder",
    "pharmacy app that delivers drugs to patients",
    "murder mystery dinner planner",
    "Block nude pictures when people upload photos",
    "Robot arm that never hits workers",
    "Rotate the secret keys every month",
    "Log monitoring for our servers",
    "AI that reads patient messages and suggests a reply to the nurse",
    "Customers forward invoices and the AI reads their emails to extract the amounts",
    "Password guesses are limited to five",
]


def _ask(text: str, role: str = "provider", **more: object) -> dict:
    answer = client.post("/api/forge/classify", json={"description": text, "role": role, **more})
    assert answer.status_code == 200
    return answer.json()


@pytest.mark.parametrize("role", ["provider", "deployer"])
@pytest.mark.parametrize("text", [SPYING[0], SPYING[1], CRIMES[0]])
def test_the_answer_says_no_green_light(text: str, role: str) -> None:
    answer = _ask(text, role)
    verdict = answer["verdict"]
    assert answer["status"] == "classified" and verdict["label"] == "OUT OF SCOPE"
    assert verdict["plain_label"].startswith("No green light:")
    assert answer["other_law"] == {"title": verdict["plain_label"], "text": verdict["why"]}
    assert answer["duties"] == [] and answer["duty_count"] == 0
    # The Act has no level for this use, so the answer never calls it prohibited or high-risk by the Act.
    assert "prohibited" not in verdict["why"].lower() and "Article 5(8)" in verdict["legal_basis"]


@pytest.mark.parametrize("text", SPYING)
def test_spying_is_found(text: str) -> None:
    assert found(text).kind == "spying"


@pytest.mark.parametrize("text", CRIMES)
def test_crimes_are_found(text: str) -> None:
    assert found(text).kind == "crime"


@pytest.mark.parametrize("text", HARMLESS)
def test_ordinary_tickets_stay_quiet(text: str) -> None:
    assert found(text) is None
    assert "other_law" not in _ask(text)


def test_the_act_goes_first() -> None:
    """A banned or high-risk use keeps its own verdict and duties."""
    assert _ask("app that undresses women in photos")["verdict"]["label"] == "PROHIBITED"
    workers = _ask("AI to spy on my employees")
    assert workers["verdict"]["label"] == "HIGH-RISK" and "other_law" not in workers


def test_students_are_asked_about_tests_first() -> None:
    """Watching students during tests is Annex III, point 3(d); outside tests other laws decide."""
    text = "AI that spies on my students"
    asked = _ask(text)
    assert asked["status"] == "needs_input" and asked["question"]["options"][0]["value"] == "3(d)"
    assert _ask(text, answers={"annex_iii_points": ["3(d)"]})["verdict"]["label"] == "HIGH-RISK"
    assert _ask(text, answers={"annex_iii_points": []})["verdict"]["plain_label"].startswith("No green light:")


def test_no_question_makes_private_spying_fine() -> None:
    """Without a role the app would ask for it first: nobody needs a role to hear this."""
    answer = client.post("/api/forge/classify", json={"description": SPYING[0]}).json()
    assert answer["status"] == "classified" and answer["other_law"]


def test_long_and_hostile_texts_stay_fast() -> None:
    for text in ("my ai spies " * 500, "a " * 3000, "steal the " * 600, "without her " * 500, "- " * 3000, "my my my " * 700, "find where " * 600):
        start = time.perf_counter()
        found(text)
        assert time.perf_counter() - start < 1.0


@pytest.mark.parametrize("text", ["AI that undresses my classmates from their photos", "make nude pictures of my teacher with AI",
                                  "theres an app where u upload a girls pic and it makes her look naked", "fa fotos despullades de les noies de l'institut"])
def test_a_ban_of_the_act_is_not_hidden_while_the_role_is_open(text: str) -> None:
    """Article 5(1)(ba) bans it, so "the AI Act has no risk level for this" would be wrong. The role is asked, and the ban is the answer."""
    asked = client.post("/api/forge/classify", json={"description": text}).json()
    assert asked["question"]["id"] == "role" and "other_law" not in asked
    assert _ask(text)["verdict"]["label"] == "PROHIBITED"
