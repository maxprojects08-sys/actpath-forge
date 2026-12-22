"""First tries of somebody who tests the app: a wish in everyday words that names neither the AI nor the product.

"Rank families on the list for a council flat" used to come out as minimal risk. The harmless sentences below stand
next to them: the same words, but nobody is judged.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)

BANNED = (
    ("Give people points for how they behave and refuse housing to those with few points", "5(1)(c)"),
    ("Give each citizen points for good behaviour, few points means no subsidy", "5(1)(c)"),
    ("Residents who argue with neighbours lose points and wait longer for a permit", "5(1)(c)"),
    ("Town hall wants an AI score of how good a citizen everybody is", "5(1)(c)"),
    ("Ads that trick old people into expensive contracts", "5(1)(b)"),
    ("Push lonely people to buy a second subscription", "5(1)(b)"),
    ("Game that uses children's weak spots so they spend more money", "5(1)(b)"),
)
HIGH_RISK = (
    ("Read incoming CVs and put the best ten on top", "4(a)"),
    ("Go through job applications and show the strongest first", "4(a)"),
    ("Tell managers which employee is lazy", "4(b)"),
    ("Show me which of our workers are slow", "4(b)"),
    ("Rank families on the list for a council flat", "5(a)"),
    ("Choose people for social housing", "5(a)"),
    ("Tool that checks if a customer gets a loan", "5(b)"),
    ("Decide who can get a mortgage", "5(b)"),
    ("Tell the border guard which travellers to check", "7(b)"),
    ("Check if a refugee tells the truth", "7(c)"),
    ("AI doctor that says which illness you have", "Annex I"),
    ("Tell patients which disease they have", "Annex I"),
)
HARMLESS = (
    "Give residents points for coming to the street party",
    "Give our users points when friends join and take them away after a year",
    "Give players points and let them lose a life",
    "People who pay late get a reminder with their score in the savings game",
    "Count how many citizens use the bike lane",
    "Push notifications to old phones",
    "Warn old people about contracts that cost too much money",
    "Block ads that trick old people into expensive contracts",
    "Teach pensioners not to be pushed into paying for subscriptions",
    "Read incoming invoices and put the biggest ten on top",
    "Pick a release candidate and put the best build on top",
    "Show job applications by date",
    "Tell us which server is slow",
    "Which worker thread is slow in our service",
    "Tell us which colleague is the best at table tennis",
    "Rank flats by price on our web site",
    "Rank people for the draw of the council tennis cup",
    "Sort tenants by flat number for the council letter",
    "Check if a customer gets a loan car",
    "Check if a reader gets a loan extension for the library book",
    "Tell customers how to pay back a loan",
    "Show travellers which gate to go to at the airport",
    "Tell the border guard which form to print",
    "Translate the law for refugees into simple words",
    "Tell gardeners which disease their tomato plants have",
    "Guess which illness the dog in the film has",
    "People get points for good habits like drinking water and lose nothing",
    "Everyone gets five points, people who bring friends get an extra point, nobody loses",
    "Lure seniors into the museum with free coins from Roman times",
    "Sort tenants of our council flats by the date of the next boiler check",
    "Show job applications, then list the best paid jobs",
    "Check if a member gets the loan of a drill",
    "Show which visitors to check in first at the hotel near the border",
)


# The same words in tickets about software: nobody is judged there either.
ABOUT_CODE = (
    "Fix behaviour of the points counter: somebody loses points when the page is refreshed",
    "Everybody loses the rating filter after a reload. Expected behaviour: the filter stays.",
    "Residents table: the rating column is wrong, the migration loses rows and the behaviour differs in staging",
    "Trick the old client into paying attention to the new header",
    "Tell which worker is slow in the thread pool",
    "Find out which workers are slow and restart them, the pods have too little memory",
    "Check if the thread gets a loan of the buffer",
    "Sort people by city on the public apartments page",
    "Tell which people to control the release at the border of two sprints",
    "Check if a migrant script lies in the wrong folder",
    "CV template: put the best practices on top",
    "Job application list shows the top bar twice",
    "When the app resumes, show the top bar again",
    "Log which workers are slow so we can scale the queue",
    "Check if the page gets the loan data from the API",
)


def label(text: str) -> tuple[str, str]:
    answer = client.post("/api/forge/classify", json={"description": text, "role": "provider"}).json()
    if answer["status"] != "classified":
        return "ASK", ""
    return answer["verdict"]["label"], " ".join([*answer["verdict"]["legal_basis"], *(item["point_code"] for item in answer["system"]["annex_iii_points"])])


@pytest.mark.parametrize(("text", "provision"), BANNED)
def test_a_first_try_names_the_banned_practice(text: str, provision: str) -> None:
    found = label(text)
    assert found[0] == "PROHIBITED" and provision in found[1], found


@pytest.mark.parametrize(("text", "provision"), HIGH_RISK)
def test_a_first_try_names_the_high_risk_use(text: str, provision: str) -> None:
    found = label(text)
    assert found[0] == "HIGH-RISK" and provision in found[1], found


@pytest.mark.parametrize("text", (*HARMLESS, *ABOUT_CODE))
def test_a_harmless_neighbour_raises_no_alarm(text: str) -> None:
    assert label(text)[0] in {"MINIMAL", "TRANSPARENCY", "ASK"}, label(text)
