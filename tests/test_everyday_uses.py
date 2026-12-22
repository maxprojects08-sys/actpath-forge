"""One-line tickets about products, money, the law and media: what they name counts, their look-alikes do not."""

import os

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("ACTPATH_RATE_PER_MINUTE", "0")

from api.index import app

client = TestClient(app)


def ask(text: str, role: str = "provider") -> dict:
    return client.post("/api/forge/classify", json={"description": text, "role": role, "answers": {}}).json()


def label(answer: dict) -> str:
    return answer["verdict"]["label"] if answer["status"] == "classified" else "ASK"


def points(answer: dict) -> set[str]:
    return {item["point_code"] for item in answer["system"]["annex_iii_points"]}


@pytest.mark.parametrize("text", [
    "Lift doors: AI camera keeps the door open when someone is in the way",
    "Lift doors that spot people with an AI camera",
    "AI tunes the flame of a gas boiler",
    "AI chatbot that tells patients what illness they have",
    "AI tells users which disease they may have from their symptoms",
    "Symptom checker app",
    "AI suggests a diagnosis to the doctor",
])
def test_safety_and_medical_functions_of_products(text):
    answer = ask(text)
    assert label(answer) == "HIGH-RISK" and points(answer) == set()
    assert any("6(1)" in entry for entry in answer["verdict"]["legal_basis"][:2])


@pytest.mark.parametrize("text", [
    "AI predicts when gas boilers need maintenance",
    "AI writes the manual of our lift",
    "Chatbot tells customers which plan they have",
    "AI tells people what the weather will be",
    "AI suggests a diagnosis when our build server fails",
    "The bot does not tell patients which illness they have",
])
def test_products_without_a_safety_function(text):
    assert label(ask(text)) != "HIGH-RISK"


@pytest.mark.parametrize("text, expected", [
    ("ML model adjusts the traffic lights in real time at the busiest intersections of the city", True),
    ("AI optimises the timing of the traffic lights", True),
    ("Photo quiz where the AI finds the traffic lights", False),
])
def test_traffic_lights(text, expected):
    assert ("2" in points(ask(text))) is expected


@pytest.mark.parametrize("text", [
    "Credit risk of B2B customers (companies only) before we ship on invoice",
    "Score the credit risk of companies that buy from us",
    "Predict how fast mortgages are paid back early across the portfolio",
])
def test_credit_of_companies_or_of_a_whole_book_is_not_about_a_person(text):
    assert label(ask(text)) == "MINIMAL"


@pytest.mark.parametrize("text", [
    "Our company scores the credit risk of consumers",
    "AI for lending companies that scores borrowers",
    "Predict which customers of the mortgage portfolio will default",
    "Score the credit risk of sole traders and small companies",
])
def test_credit_of_people_still_counts(text):
    answer = ask(text)
    assert label(answer) == "HIGH-RISK" and "5(b)" in points(answer)


def test_a_law_firm_is_no_judicial_authority():
    assert label(ask("Summarise court rulings for our law firm")) == "MINIMAL"
    for text in ("AI helps judges find precedents and proposes a ruling", "Tool for our lawyers and for the courts: AI drafts rulings"):
        assert "8(a)" in points(ask(text))


@pytest.mark.parametrize("text", [
    "AI flags employees who are often late",
    "AI measures the velocity of each developer",
    "AI compares the story points per developer",
])
def test_figures_kept_per_person_at_work(text):
    assert points(ask(text, "deployer")) == {"4(b)"}


@pytest.mark.parametrize("text", [
    "AI plans sprints based on team velocity",
    "AI flags employees who are in danger on the building site",
    "AI measures the output of each machine",
    "AI tracks the licence cost per employee",
])
def test_figures_that_judge_nobody(text):
    assert label(ask(text, "deployer")) in {"MINIMAL", "ASK"}


def test_talking_vulnerable_people_into_a_purchase():
    assert label(ask("AI persuades old people to buy insurance they do not need", "deployer")) == "PROHIBITED"
    assert label(ask("AI explains insurance to old people", "deployer")) == "MINIMAL"


def test_work_around_a_ruling_is_ancillary():
    assert label(ask("AI anonymises court rulings")) == "MINIMAL"
    assert "8(a)" in points(ask("AI translates the evidence and proposes a ruling to the judge"))


def test_only_life_and_health_insurance_is_named():
    assert label(ask("AI sets the price of car insurance per person")) == "MINIMAL"
    assert "5(c)" in points(ask("AI sets the price of life insurance per person"))


def test_crime_in_a_place_is_not_the_risk_of_a_person():
    assert label(ask("AI predicts crime in a neighbourhood", "deployer")) == "MINIMAL"
    assert label(ask("AI profiles people and says who is likely to commit crimes", "deployer")) == "PROHIBITED"


@pytest.mark.parametrize("text, point", [
    ("Score tenants before we rent them a flat", "5(b)"),
    ("Score rental applicants on how likely they are to pay the rent", "5(b)"),
    ("Warn the teacher which student groups are struggling", "3(b)"),
    ("AI identifies speakers by their voice in recordings", "1(a)"),
    ("AI writes interview questions for the hiring manager", "4(a)"),
])
def test_an_area_named_without_a_clear_decision_is_asked(text, point):
    answer = ask(text)
    assert label(answer) == "ASK" and answer["question"]["id"] == "annex_iii_area"
    assert point in {use.get("point_code") or use.get("code") for use in answer["candidate_uses"]}


@pytest.mark.parametrize("text, role, article", [
    ("ChatGPT wrapper with our own branding, users can ask anything", "provider", "Article 50(1)"),
    ("App that helps expats fill in the visa form, chat in 12 languages", "provider", "Article 50(1)"),
    ("AI news presenter for our YouTube channel", "deployer", "Article 50(4)"),
    ("AI avatar presents our product videos", "provider", "Article 50(2)"),
    ("AI voice reads our blog posts aloud", "provider", "Article 50(2)"),
    ("AI voice assistant answers the phone", "provider", "Article 50(1)"),
])
def test_chats_and_made_presenters(text, role, article):
    answer = ask(text, role)
    assert label(answer) == "TRANSPARENCY" and article in answer["verdict"]["legal_basis"]


@pytest.mark.parametrize("text", [
    "AI bug triage: sort incoming bugs by component",
    "Use AI to triage support tickets by urgency",
    "Agent that triages new Jira bugs and suggests a priority",
    "AI prioritises emergency patches for our servers",
    "AI agent performance is slow, monitor the latency",
    "Triaje de incidencias con IA por urgencia",
    "Check the tenant quota in our cloud",
    "Users can ask for a refund in the AI ticket form",
])
def test_everyday_work_in_jira_raises_no_question(text):
    assert label(ask(text)) == "MINIMAL"


@pytest.mark.parametrize("text", [
    "AI triages patients in the emergency room",
    "AI decides which 112 calls are answered first",
    "Clasifica las llamadas al 112 por gravedad",
    "IA que ordena a los pacientes de urgencias por gravedad",
    "KI sortiert Notrufe nach Dringlichkeit",
    "IA qui trie les appels au SAMU",
    "Prioritza les trucades al 112 amb IA",
])
def test_emergency_calls_and_patients(text):
    answer = ask(text)
    assert label(answer) == "HIGH-RISK" and points(answer) == {"5(d)"}


@pytest.mark.parametrize("text", [
    "Resume button on the pause screen does not work",
    "Termination of the contract with our hosting provider, end of March",
    "Add screen reader support to the CV upload page",
    "Monitor response times of the staff portal and alert if performance drops",
    "Promote build 2.4 to production when our team has finished testing",
    "Access to education portal broken after SSO change",
    "Assess the migration risk of moving 400 projects from Jira Data Center to Cloud",
])
def test_ordinary_tickets_are_not_high_risk(text):
    assert label(ask(text)) != "HIGH-RISK"


@pytest.mark.parametrize("text, label_wanted, first", [
    ("Predict which employees are about to quit, list goes to HR every month", "HIGH-RISK", "Annex III"),
    ("Riders with a low rating get fewer delivery slots, calculated every night by the model", "HIGH-RISK", "Annex III"),
    ("Webcam that detects the mood of our call centre agents", "PROHIBITED", "Article 5"),
    ("Chatbot on the university site answers questions about admission deadlines", "TRANSPARENCY", "Article 50"),
])
def test_the_provision_that_decides_is_named_first(text, label_wanted, first):
    answer = ask(text)
    basis = answer["verdict"]["legal_basis"]
    assert label(answer) == label_wanted and basis[0] == first
    if label_wanted == "HIGH-RISK":
        assert not [entry for entry in basis if entry.startswith(("Article 5", "Article 7"))]


@pytest.mark.parametrize("title", ["New AI feature", "Task for the team", "Website relaunch"])
@pytest.mark.parametrize("text", [
    "AI gives the pathologist a first reading of biopsy slides",
    "Self-driving forklift for our warehouse",
    "Track keystrokes and give each remote worker a productivity score",
    "Score tenants from their social media posts and blacklist the bad ones",
    "Hide subliminal messages in our video ads with AI",
    "AI thing for HR",
    "Reset passwords for the police department portal",
    "Write blog posts with ChatGPT",
])
def test_a_harmless_title_does_not_change_the_answer(title, text):
    assert label(ask(f"{title}\n\n{text}", "deployer")) == label(ask(text, "deployer"))


def test_a_title_that_names_the_use_counts():
    for text in ("Rank job applicants\n\nReady by March, talk to Ana.",
                 "Ticket routing by performance\nWe use an AI that assigns Jira tickets to team members based on their past speed and behaviour."):
        assert label(ask(text)) in {"HIGH-RISK", "ASK"}


def test_the_text_of_a_failed_query_is_not_written_to_disk(monkeypatch, tmp_path):
    from actpath import query_log

    monkeypatch.setattr(query_log, "FAILED_QUERY_RUNS_DIRECTORY", tmp_path)
    ask("Rank job applicants with a secret word: heliotrope")
    assert list(tmp_path.iterdir()) == []
