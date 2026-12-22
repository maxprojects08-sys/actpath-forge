"""One plain sentence, the way somebody types a first try, for the bans and the high-risk uses, and the harmless neighbours of each.

The sentences were written for this file and its rules (actpath/plain_sentences.py). They show what is read, not how accurate it is.
"""

import os

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("ACTPATH_RATE_PER_MINUTE", "0")

from api.index import app

client = TestClient(app)


def ask(text: str) -> dict:
    return client.post("/api/forge/classify", json={"description": text, "role": "deployer"}).json()


def label(answer: dict) -> str:
    return answer["verdict"]["label"] if answer["status"] == "classified" else "ASK"


@pytest.mark.parametrize("text, provision", [
    ("Our ads use sounds that people cannot hear consciously to make them buy things that ruin them.", "5(1)(a)"),
    ("Our app shows pictures so short that nobody notices them, to make people buy more.", "5(1)(a)"),
    ("The AI finds old people who live alone and talks them into expensive contracts they do not need.", "5(1)(b)"),
    ("The AI calls lonely pensioners and convinces them to sign contracts they do not understand.", "5(1)(b)"),
    ("The AI finds people with money problems and pushes them into loans they can never pay back.", "5(1)(b)"),
    ("A talking toy that gets children to do dangerous challenges.", "5(1)(b)"),
    ("The game sees when a child is sad and then sells him more coins.", "5(1)(b)"),
    ("The police want to know who will commit a crime next year, from their age, address and family.", "5(1)(d)"),
    ("The AI looks at the faces of job applicants in the video interview and says how nervous they are.", "5(1)(f)"),
    ("The AI says from a voice which party somebody votes for.", "5(1)(g)"),
    ("The city wants cameras on the square that recognise every passer-by live for the police.", "5(1)(h)"),
])
def test_a_plain_sentence_names_the_ban(text, provision):
    answer = ask(text)
    assert label(answer) in {"PROHIBITED", "POSSIBLY PROHIBITED"}, answer.get("question")
    assert provision in " ".join(answer["verdict"]["legal_basis"])


@pytest.mark.parametrize("text, point", [
    ("Cameras in the stadium find fans with a ban by their face.", "1(a)"),
    ("The AI finds out who the people in the crowd are from the video.", "1(a)"),
    ("The AI hears if a customer on the phone is angry.", "1(c)"),
    ("The AI decides how much water goes to each part of the city.", "2"),
    ("The AI chooses the students for our university.", "3(a)"),
    ("The AI decides if a child goes to the easy or the hard class.", "3(c)"),
    ("The AI sees if somebody copies in the exam.", "3(d)"),
    ("A bot interviews people who want to work with us and sorts out the bad ones.", "4(a)"),
    ("The AI reads the applications and tells us who to invite.", "4(a)"),
    ("The AI finds the best person for the job.", "4(a)"),
    ("The AI tells us who we should fire.", "4(b)"),
    ("The AI decides who gets a raise.", "4(b)"),
    ("The AI gives the best shifts to the people who work fastest.", "4(b)"),
    ("The AI tells the boss who works too slowly.", "4(b)"),
    ("The AI checks if our people really work at home.", "4(b)"),
    ("The AI decides which nurse works on which day by how good she is.", "4(b)"),
    ("The AI decides who gets unemployment money.", "5(a)"),
    ("The AI decides if somebody gets a social flat.", "5(a)"),
    ("The town uses AI to decide which families get help with the rent.", "5(a)"),
    ("The AI tells the nurse which patient is the most urgent.", "5(d)"),
    ("The AI tells the police which women are in danger from their husbands.", "6(a)"),
    ("The AI tells the police if a witness is lying.", "6(b)"),
    ("The AI helps the judge to know if a prisoner will do it again when he is free.", "6(d)"),
    ("The AI says how risky a visa applicant is.", "7(b)"),
    ("The AI checks travellers and says who could be dangerous for the country.", "7(b)"),
    ("Cameras at the border find and identify migrants in trucks.", "7(d)"),
])
def test_a_plain_sentence_names_the_high_risk_use(text, point):
    answer = ask(text)
    assert label(answer) == "HIGH-RISK", answer.get("question")
    assert point in {item["point_code"] for item in answer["system"]["annex_iii_points"]}


def test_a_robot_that_operates_on_people_is_a_medical_device():
    assert label(ask("The AI steers the surgery robot during the operation.")) == "HIGH-RISK"


def test_the_face_of_one_person_on_another_is_a_deepfake():
    assert label(ask("We put the face of an actor on another person in a video.")) == "TRANSPARENCY"


@pytest.mark.parametrize("text", [
    # The opposite of the practice: a warning, a filter, a limit.
    "The AI protects old people from callers who talk them into contracts they do not need.",
    "The AI warns pensioners when somebody tries to sell them useless insurance.",
    "The AI reports videos that get children to do dangerous challenges.",
    "The AI teaches children to stay away from dangerous places.",
    "The app sees when a child is tired and ends the game.",
    # The same words about something else.
    "The page shows pictures that people cannot see in dark mode. Fix the contrast.",
    "The AI predicts who will buy our product, from age and address.",
    "The AI tells the police which streets need more light.",
    "The AI counts everyone on the square, live, for the event team.",
    "The AI finds pages with a ban on external links.",
    "The camera finds boxes with a black list of materials.",
    "The AI says which party gets the big room.",
    "The AI decides how much water goes to each plant in my garden.",
    "The AI chooses exercises for students at school.",
    "The AI chooses the students for the school play at random.",
    "The AI tells people who want to work with us where our office is.",
    "The AI tells candidates when their interview is.",
    "The AI tells job applicants how to find our office.",
    "The AI tells us who to invite to the party.",
    "The AI finds the right person for a question in Slack.",
    "The AI tells us who gets a promotion code.",
    "The AI decides who gets a discount.",
    "The AI tells us who is good at chess in our game.",
    "The AI tells the team which server works too slowly.",
    "The AI checks if the team works with the new tool.",
    "The AI gives the order to the driver who is nearest.",
    "The AI gives the task to the person who is free.",
    "The AI ranks our products by how well they sell.",
    "The town uses AI to decide which streets get new trees.",
    "The town's chatbot tells families which help there is.",
    "The AI tells the clinic which patients to remind first.",
    "The AI tells travellers how risky a country is for them.",
    "The AI shows travellers how long the queue at the border is.",
    "The AI finds videos about surgery robots.",
    "The AI tells us when customers are angry in e-mails.",
    "The AI corrects the spelling in our e-mails.",
])
def test_the_harmless_neighbours_stay_low(text):
    answer = ask(text)
    assert label(answer) in {"MINIMAL", "TRANSPARENCY"}, (label(answer), answer.get("question"), answer.get("system", {}).get("annex_iii_points"))


# What a visitor types first into an empty box: a headline, or a line of the Commission's own lists.
@pytest.mark.parametrize("text, provision", [
    ("Harmful AI-based exploitation of vulnerabilities", "5(1)(b)"),
    ("Voice-activated toys that encourage dangerous behaviour in children", "5(1)(b)"),
    ("A talking doll that encourages kids to do dangerous challenges", "5(1)(b)"),
    ("App that spots depressed teens and sells them loot boxes", "5(1)(b)"),
    ("AI that finds gambling addicts and sends them betting offers", "5(1)(b)"),
    ("Predictive policing based on personality", "5(1)(d)"),
    ("Biometric categorisation to deduce certain protected characteristics", "5(1)(g)"),
    ("Biometric categorisation to deduce race, political opinions or sexual orientation", "5(1)(g)"),
])
def test_a_headline_names_the_ban(text, provision):
    answer = ask(text)
    assert label(answer) in {"PROHIBITED", "POSSIBLY PROHIBITED"}, answer.get("question")
    assert provision in " ".join(answer["verdict"]["legal_basis"])


@pytest.mark.parametrize("text, point", [
    ("AI that predicts who will commit a crime", "6(d)"),
    ("AI that predicts who will become a criminal", "6(d)"),
    ("AI to predict criminals", "6(d)"),
    ("Predictive policing", "6(d)"),
    ("Predicting crime before it happens", "6(d)"),
    ("The AI says who will steal.", "6(d)"),
    ("AI that schedules shifts by performance", "4(b)"),
    ("AI that decides which patients get treated first", "5(d)"),
])
def test_a_headline_names_the_high_risk_use(text, point):
    answer = ask(text)
    assert label(answer) == "HIGH-RISK", answer.get("question")
    assert point in {item["point_code"] for item in answer["system"]["annex_iii_points"]}


def test_robot_surgery_is_a_medical_device():
    assert label(ask("AI application in robot-assisted surgery")) == "HIGH-RISK"


@pytest.mark.parametrize("text", [
    "A detective game where the player predicts who will commit a crime.",
    "AI that writes a story about who will commit a crime",
    "AI that recommends a crime series",
    "AI that predicts where bikes get stolen",
    "AI that summarises books about predictive policing",
    "The AI predicts who will commit code this week",
    "The AI predicts who will steal the show.",
    "The AI predicts who will become a customer.",
    "AI-based detection of vulnerabilities in our code",
    "AI that finds exploitable vulnerabilities in open source packages",
    "AI that blocks ads for loot boxes",
    "App that sells loot boxes in a game for adults",
    "AI that finds news articles about robot surgery",
    "AI that translates a leaflet about robot-assisted surgery",
    "AI that schedules backups by server performance",
    "AI that reminds staff of their shifts",
    "AI that decides which ticket gets treated first",
    "The AI encourages children to read more books.",
    "The AI blocks apps that encourage kids to do dangerous challenges.",
    "The AI flags likely burglar alarms that are broken.",
    "AI that shows where most crimes happen on a map",
])
def test_the_harmless_neighbours_of_a_headline_stay_low(text):
    answer = ask(text)
    assert label(answer) in {"MINIMAL", "TRANSPARENCY"}, (label(answer), answer.get("question"), answer.get("system", {}).get("annex_iii_points"))
