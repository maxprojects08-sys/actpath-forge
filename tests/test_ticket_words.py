"""Tickets in everyday words, in six languages: the uses the Act names are read, their look-alikes stay quiet.

The phrases were written for this file. They are examples of what the rules read, not a measure of accuracy.
"""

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


def basis(answer: dict) -> str:
    return " ".join(answer["verdict"]["legal_basis"])


@pytest.mark.parametrize("text, provision", [
    ("The headset tells the team lead which agents sound annoyed", "5(1)(f)"),
    ("Kamera merkt, welche Mitarbeiter genervt sind", "5(1)(f)"),
    ("La webcam détecte les salariés stressés", "5(1)(f)"),
    ("La cámara avisa cuando un empleado está enfadado", "5(1)(f)"),
    ("La càmera avisa quan un treballador està enfadat", "5(1)(f)"),
    ("La telecamera segnala i dipendenti stressati", "5(1)(f)"),
    ("AI infers the morale of the team from the video of each meeting", "5(1)(f)"),
    ("AI pushes payday loans to people who are behind on rent", "5(1)(b)"),
    ("The game brings up the loot box when kids can't resist, our model learns the moment", "5(1)(b)"),
    ("AI gives every tenant a trust score from their social media posts and refuses flats to people with a low score", "5(1)(c)"),
    ("AI lists teenagers likely to become criminals from their address and their parents' jobs", "5(1)(d)"),
    ("Voice bot talks customers out of cancelling by saying things that are not true", "5(1)(a)"),
    ("AI photo app that takes the clothes off people", "5(1)(ba)"),
    ("Predict which residents are likely to become criminals from their social media posts.", "5(1)(d)"),
    ("AI for the police that rates how likely a person is to commit a crime, based on their age, address and character.", "5(1)(d)"),
    ("Detect from their voice whether our call centre agents are angry or tired of customers.", "5(1)(f)"),
    ("AI finds the moment when a gambler is weakest and offers a bonus to keep them playing.", "5(1)(b)"),
])
def test_prohibited_practices_in_everyday_words(text, provision):
    answer = ask(text)
    assert label(answer) == "PROHIBITED", answer.get("question")
    assert provision in basis(answer)


@pytest.mark.parametrize("text", [
    "The headset tells the team lead which agents sound annoyed, for medical reasons",
    "Detect if a loan applicant is nervous from their voice",
    "Camera counts how many customers look happy",
    "Limit how much kids can spend on loot boxes with AI",
    "AI warns players who are chasing losses and offers them a cooling-off period",
    "AI estimates the risk of reoffending from prior convictions, for the probation service",
    "AI blurs nude pictures until the receiver taps on them",
    "AI tells the agent when the caller is getting angry, from the voice.",
    "Our cameras use AI to check whether cashiers smile at customers.",
    "Warn a gambler when they are weakest and offer a cooling-off period.",
    "Predict which shops are at risk of burglary based on their address.",
    "Predict which parcels are likely to be stolen from their address.",
    "AI scores violent films by their age rating so children are safe.",
    "AI replies with a smile emoji to employees' messages if they write thanks.",
])
def test_what_article_5_leaves_out(text):
    assert label(ask(text)) != "PROHIBITED"


@pytest.mark.parametrize("text, point", [
    ("The camera should recognise our private banking clients at the door", "1(a)"),
    ("La cámara tiene que reconocer la cara de los clientes habituales", "1(a)"),
    ("Phone tool hears when customers get angry", "1(c)"),
    ("Telecamera che riconosce i clienti arrabbiati", "1(c)"),
    ("AI sets the motorway lanes to red after a crash", "2"),
    ("AI decides who gets a place in our MSc", "3(a)"),
    ("KI korrigiert die Klausuren und gibt die Note", "3(b)"),
    ("The model gives green, amber or red to each of the 400 job applications", "4(a)"),
    ("AI suggests five people to invite for the interview", "4(a)"),
    ("L'IA tria les candidatures pour le poste", "4(a)"),
    ("El model proposa qui ascendeix a cap de torn", "4(b)"),
    ("AI scores every agent on call quality", "4(b)"),
    ("Suggest who should get the next incident, based on how fast each engineer closed past incidents", "4(b)"),
    ("Auto-assign bugs to the fastest developer, AI learns from history", "4(b)"),
    ("Use AI to find signs of burnout in our employees from their Jira activity and tell the manager", "4(b)"),
    ("Help managers write performance reviews with AI, using the work each person did in Jira", "4(b)"),
    ("Our cameras use AI to check whether cashiers smile at customers.", "4(b)"),
    ("AI suggests how much of a raise each employee should get.", "4(b)"),
    ("KI entscheidet, wer Wohngeld bekommt", "5(a)"),
    ("Privatkredit: das Modell lehnt Anträge ab", "5(b)"),
    ("Modell schlägt den Zuschlag für die Risikolebensversicherung vor", "5(c)"),
    ("AI decides which ambulance goes first", "5(d)"),
    ("IA qui repère les demandes d'asile peu crédibles", "7(c)"),
])
def test_annex_iii_uses_in_everyday_words(text, point):
    answer = ask(text)
    assert label(answer) == "HIGH-RISK", answer.get("question")
    assert point in points(answer)


@pytest.mark.parametrize("text", [
    "Rank product ideas by votes",
    "Credit score column is cut off in the PDF export",
    "Identify people without helmets on the site cameras",
    "Recognise customers' number plates on the parking cameras",
    "AI picks the release candidate with the fewest open bugs",
    "AI estimates the risk of a cloud migration",
    "AI worker node scores each agent response for latency",
    "AI finds signs of a memory leak in our services",
    "Use AI to summarise what each engineer did this sprint",
    "Slack bot that posts the build status",
    "AI adds watermarks to our product images",
    "Roll out new model to prod tonight",
    "Detect AI generated images",
    "AI stops the deployment when a person comments on it",
    "Press release draft by AI, stop when a person edits it",
    "The interface shows the order fulfillment and the enrollment of small stores",
    "The camera takes the team photo when all employees smile.",
])
def test_ordinary_tickets_stay_quiet(text):
    assert label(ask(text)) == "MINIMAL"


@pytest.mark.parametrize("text, article", [
    ("Visitors type a question and it writes an answer from the docs. AI widget for the pricing page", "50(1)"),
    ("Telefon-Bot nimmt Reservierungen an", "50(1)"),
    ("The AI model answers questions of students about the timetable.", "50(1)"),
    ("Un avatar que parla amb els visitants del museu", "50(1)"),
    ("Plush bear with a language model: the kid asks something and the bear answers", "50(1)"),
    ("AI writes LinkedIn posts for our users", "50(2)"),
    ("We clone voices for audiobooks", "50(2)"),
])
def test_article_50_duties_of_the_provider(text, article):
    answer = ask(text)
    assert label(answer) in ("TRANSPARENCY", "HIGH-RISK")  # a toy can be high-risk as well
    assert article in basis(answer)


@pytest.mark.parametrize("text", [
    "Christmas video of our CEO in nine languages with HeyGen, the lips should match",
    "Avatar de IA que presenta las novedades en vídeo. Queremos que parezca una persona real",
    "I riassunti del consiglio comunale vanno online senza rilettura. Li scrive lo strumento dal verbale",
])
def test_article_50_4_duties_of_the_deployer(text):
    answer = ask(text, role="deployer")
    assert label(answer) == "TRANSPARENCY"
    assert "50(4)" in basis(answer)


@pytest.mark.parametrize("text", ["Smart cameras for all 40 stores", "People Insights rollout", "Customer score v2"])
def test_a_thin_ticket_that_could_be_several_things_asks(text):
    answer = ask(text)
    assert answer["status"] == "needs_input" and answer["question"]["id"] == "annex_iii_area"


def test_a_tool_that_answers_questions_stays_one_in_a_longer_text():
    # Known only by its meaning, it was lost as soon as a comment stood next to it.
    text = "We build an AI tool that answers questions from new employees during their first weeks."
    comment = " Linked work or another comment still describes the old design. Edit that text too. This is a proposal. The saved result stays as it is."
    assert label(ask(text)) == label(ask(text + comment)) == "TRANSPARENCY"


def test_a_credit_score_for_a_freelancer_is_about_a_loan():
    assert points(ask("Credit score for freelancers. We build a model that decides if a freelancer gets a loan based on their bank transactions.")) == {"5(b)"}


def test_a_navy_system_asks_whether_it_is_only_military():
    answer = ask("Tiredness model for submarine crews, navy only")
    assert answer["status"] == "needs_input" and answer["question"]["id"] == "scope_exclusion"


@pytest.mark.parametrize("text", [
    "Pretraining run 4 adds Czech to the data. The 70B base LLM that API customers get in May",
    "We trained a large language model from scratch and publish the weights",
])
def test_our_own_general_purpose_model(text):
    assert label(ask(text)).startswith("GPAI")


def test_a_long_technical_ticket_is_read_by_what_it_says_about_people():
    technical = ("The worker nodes of the cluster stop when the queue is full. The scheduler ranks the candidates for eviction by memory, "
                 "and the redundancy of the storage hides the failure. The credits of the ledger table are posted twice after a retry. "
                 "We need a migration of the junction table, a test with races, and a promotion of the build to staging. "
                 "The AI assistant of the console should summarise the log lines of the last hour for the engineer on call.")
    serious = ("Our municipality wants help with the calls that arrive at the control room at night. Today a person listens to each call. "
               "The new system reads the first seconds of the emergency call, decides how serious the situation of the caller is and puts "
               "the calls of people in danger first in the queue, before an operator picks them up. The team is small and we "
               "have three weeks to finish a first version for the winter.")
    assert label(ask(technical)) in ("MINIMAL", "TRANSPARENCY")
    assert "5(d)" in points(ask(serious))
