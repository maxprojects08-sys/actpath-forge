"""Short tickets about people at work, recruitment, education, emotions and biometrics, typed the way a team writes them.

Every group has wordings that must reach a provision and look-alikes that must not (another meaning, a denied use, a customer or a
thing instead of a worker). Legal basis: Article 5(1)(f), Annex III 1, 3 and 4, Article 50(1) and recitals 15, 18, 44, 54, 56 and 57
in data/ai_act.json; the Commission guidelines on prohibited practices (paragraphs 249 to 254) and the draft guidelines on Annex III
in data/commission_benchmarks.
"""

from __future__ import annotations

import copy

import pytest
from fastapi.testclient import TestClient

from actpath.extraction import suggest_from_description
from actpath.intake import apply_intent_matcher, needs_one_more_fact
from api import forge
from api.index import app

PRACTICES = {"emotion_workplace_or_school": "5(1)(f)", "real_time_remote_biometric": "5(1)(h)"}


def provisions(text: str) -> set[str]:
    """What the Forge intake reads in one ticket (the endpoint's own steps, without the slow graph search): "5(1)(f)", "4(b)", "50(1)"
    and "ask" when it asks which Annex III activity the system supports."""
    read = forge.mask_denied_practices(text)
    rules = suggest_from_description(read)
    points = {str(code) for code in rules["annex_iii_points"]}
    facts = apply_intent_matcher(copy.deepcopy(rules), read)
    payload, screen = forge.build_profile(forge.ForgeClassifyRequest(description=text, role="provider"), facts, points)
    found = set(payload.annex_iii_points) | {PRACTICES.get(code, code) for code in payload.possible_prohibited_practices}
    asked = needs_one_more_fact(screen)
    if asked:
        found.add("ask" if asked["id"] == "annex_iii_area" else asked["id"])
    return found | ({"50(1)"} if payload.direct_human_interaction else set())


ANNEX_III_OR_5 = "any use in Annex III or Article 5"


def regulated(found: set[str]) -> set[str]:
    return found - {"50(1)"}


def check_reads(text: str, provision: str) -> None:
    found = provisions(text)
    assert found & set(provision.split(" or ")), (provision, sorted(found))


def check_not(text: str, provision: str) -> None:
    found = provisions(text)
    wrong = regulated(found) if provision == ANNEX_III_OR_5 else found & set(provision.split(" or "))
    assert not wrong, (f"must not be {provision}", sorted(found))


def cases(table: dict[str, list[str]]) -> list:
    return [pytest.param(text, provision, id=f"{provision}: {text[:70]}") for provision, texts in table.items() for text in texts]


# --- Article 5(1)(f): emotions of candidates (guidelines, paragraph 254: the workplace includes candidates) and of people at work ---
EMOTIONS = {
    "5(1)(f)": [
        "Add emotion analysis to video interviews",
        "Detect if a candidate is nervous from their voice",
        "Rate how enthusiastic candidates look in the video interview",
        "AI interview tool: records candidates on video and scores their enthusiasm and honesty from face and tone of voice",
        "Emotion analysis for video interviews\n\nWhile a candidate answers on video, the AI reads their face and voice and gives the recruiter a score "
        "for confidence and enthusiasm.",
        "emotion recognition for job interviews",
        "Read applicants' facial expressions during the interview to see who is really motivated",
        "Webcam check that tells the recruiter when an applicant gets stressed",
        "Score job applicants on how confident they sound",
        "AI for spotting anxious candidates on camera",
        "Mood detection in hiring interviews",
        "Show recruiters how excited a candidate looks on the recording",
        "Recruitment software that reads emotions from applicants' faces",
        "Tell from the voice whether a job seeker is calm or anxious",
        "Interview bot that notices when the applicant sounds unsure or stressed",
        "Using emotion recognition AI systems during the recruitment process",
        # People already at work.
        "emotion detection at work",
        "Emotion recognition in the workplace",
        "Emotion tracking in the office",
        "Mood detection during team meetings",
        "Emotion detection for employees",
        "Staff mood monitor",
        "Find stressed employees from their voice messages",
        "Detect stressed employees from their faces and chat messages",
        "Detect stressed employees from the way they type",
        "Detect emotions of our delivery drivers with the cab camera",
        "Camera that reads the mood of truck drivers in our fleet",
        "Detect stress in bus drivers from their voice",
    ],
    # Annex III 1(c): emotions read from the body, but not at work or in education.
    "1(c)": [
        "Detect emotions of drivers in the car and play calming music when they are angry",
        "Our car app reads the driver's mood from the cabin camera",
        "Detect emotions of drivers",
        "Detect angry callers from their voice",
        "Measure how visitors feel with cameras and alert the staff",
        "Cabin cameras read the mood of passengers so the crew can help",
        "Camera shows the staff how happy hotel guests are",
        "Emotion analysis for customer interviews on video",
        "Detect if a loan applicant is nervous from their voice",
        "Smartwatch app that tells you your mood",
        "Wristband that detects your emotions from your heart rate",
        "Smart ring shows how you feel from your pulse",
    ],
    # Annex III 4(b): the mood of people at work read from what they write. Text is not biometric data (Article 3(34) and (39)).
    "4(b)": [
        "Find stressed employees from their Slack messages",
        "Slack bot that analyses the mood of my team from their messages and shows me who is unhappy",
        "Detect frustrated staff from their emails",
        "Track the mood of each employee from Teams messages",
        "Flag unhappy workers by reading what they write in the team chat",
        "mood of my team from Slack messages",
    ],
}
NO_EMOTION_BAN = {
    "5(1)(f)": [
        "Score the answers candidates give in the video interview",
        "we use HireVue to score video interviews",
        "The video interview tool does not analyse emotions or faces, it only ranks the answers of candidates",
        "Rank candidates for the job and show a confidence score for each match",
        "App to practise job interviews: it tells you how nervous you sound",
        "Analyse the sentiment of candidates' written feedback on our hiring process",
        "Score the motivation letters of applicants",
        "Emotion analysis of the candidates in the election debate on TV",
        "Emotion analysis of witness interviews for the police",
        "Emotion analysis in video interviews with patients",
        "Emotion analysis of video interviews for our podcast",
        "Emotion analysis for customer interviews on video",
        "Detect if a loan applicant is nervous from their voice",
        "Detect emotions of drivers in the car and play calming music when they are angry",
        "In-car assistant that notices when the driver is angry and changes the music",
        "Detect emotions of drivers",
        "Measure how visitors feel with cameras and alert the staff",
        "Cabin cameras read the mood of passengers so the crew can help",
        "Camera shows the staff how happy hotel guests are",
        "Emotion recognition for games at home",
        "Smartwatch app that tells you your mood",
    ],
    # Text only: neither the ban nor emotion recognition.
    "5(1)(f) or 1(c)": [
        "Find stressed employees from their Slack messages",
        "Slack bot that analyses the mood of my team from their messages and shows me who is unhappy",
        "Detect frustrated staff from their emails",
        "Track the mood of each employee from Teams messages",
        "Detect sad students from their forum posts",
        "Employees log their own mood in a weekly survey.",
        "Make happy birthday videos for our employees",
        "Mood diary on your smartwatch: you tap an emoji every evening",
    ],
    ANNEX_III_OR_5: [
        "Transcribe our video interviews",
        "Happy to share: the video interview page has a new layout",
        "Sentiment analysis of our employee survey",
        "Detect angry customers in support emails",
        "Spot unhappy customers from their chat messages",
        "Mood lighting for the office",
    ],
}


@pytest.mark.parametrize(("text", "provision"), cases(EMOTIONS))
def test_emotion_tickets(text: str, provision: str) -> None:
    check_reads(text, provision)


@pytest.mark.parametrize(("text", "provision"), cases(NO_EMOTION_BAN))
def test_emotion_look_alikes(text: str, provision: str) -> None:
    check_not(text, provision)


# --- Annex III 4(b): monitoring people at work and deciding about them -----------------------------------------------------------
WORK = {
    "4(b)": [
        # Watching (monitor and evaluate performance and behaviour).
        "AI to watch our employees",
        "Keep an eye on our staff with AI",
        "Track what our employees do all day",
        "productivity tracking of remote employees",
        # Who will leave.
        "Predict which employees will quit",
        "Predict which employees are about to quit, list goes to HR every month",
        "Tell me who on my team is about to resign",
        "AI flags staff at risk of leaving",
        "Which engineers might leave us this year?",
        # Work handed out on past performance (recital 57: allocation of tasks based on individual behaviour or traits).
        "AI gives shifts to drivers based on their past performance",
        "Jira automation: AI assigns incoming tickets to the team member with the best track record on similar tickets",
        "Allocate deliveries to riders based on rating",
        "Riders with a low rating get fewer delivery slots, calculated every night by the model",
        "The fastest pickers get the best shifts",
        "Give the good leads to reps with the highest closing rate",
        # Reviews and scores.
        "Write performance reviews with AI",
        "performance review summaries with AI",
        "Draft the yearly staff appraisals with Copilot",
        "ChatGPT for employee performance reviews",
        "Weekly work score for each engineer from Jira activity",
        "Score developers by their commits",
        "Rank support agents by tickets closed",
        "Developer productivity score",
        "Leaderboard of our sales reps from CRM data",
    ],
    # Too thin to say whether single people are judged: the area question, not a confident answer.
    "4(b) or ask": [
        "employee attrition prediction",
        "churn model for our own employees",
        "Predict staff turnover",
        "assign tickets to the best engineer",
        "Use Gong to coach our sales reps from their calls",
    ],
}
NOT_WORK = {
    ANNEX_III_OR_5: [
        "Predict customer churn",
        "Predict which customers will leave",
        "Predict how many staff we need next month",
        "Predict which employees will take leave in August",
        "Tell customers when the driver will leave the depot",
        "Employees leave feedback on the canteen menu",
        "Assign tickets to the team member who is free",
        "Assign tickets to the team that owns the component",
        "Give the next pick to whoever is closest to the shelf",
        "Plan shifts from staff availability with AI",
        "Generate the shift plan for nurses from their availability and qualifications",
        "Assign leads to reps based on lead score",
        "Performance review of our website",
        "Code review assistant for our developers",
        "Schedule performance reviews in the calendar",
        "Score each ticket by effort for the engineers",
        "Write my self-review with ChatGPT",
        "Watch our staff training videos in Teams",
        "Employees watch a video about data protection",
        "Track employee expenses from receipts",
        "Track parcels and tell our staff when one is late",
        "Let customers rate our technicians after a visit",
        "Roll out Copilot to HR",
        "HR chatbot that answers holiday questions",
        "HR chatbot: employees ask about holidays, parental leave and expenses",
        "Translate the staff handbook into Spanish",
        "Onboarding checklist for new employees with AI",
        "Summarise the all-hands meeting for employees",
        "Desk booking for staff",
        "Write a farewell message for a colleague who is leaving",
    ],
    # Safety and delivery information are not monitoring of performance or behaviour.
    "4(b)": [
        "Camera warns workers who walk into the danger zone to prevent accidents",
        "Track delivery drivers on a map so customers see when the parcel arrives",
        "Answer employee questions about payslips",
        "Write product reviews with AI",
    ],
}


@pytest.mark.parametrize(("text", "provision"), cases(WORK))
def test_work_tickets(text: str, provision: str) -> None:
    check_reads(text, provision)


@pytest.mark.parametrize(("text", "provision"), cases(NOT_WORK))
def test_work_look_alikes(text: str, provision: str) -> None:
    check_not(text, provision)


# --- Annex III 4(a): recruitment ------------------------------------------------------------------------------------------------
RECRUITMENT = {
    "4(a)": [
        "Run AI background checks on applicants",
        "AI background screening for new hires",
        "Check candidates' social media before we hire them",
        "Vet job applicants with AI",
        "Use HireVue for first-round interviews",
        "Let an AI avatar do the first-round interviews",
        "AI interviews candidates by phone",
        "AI interviewer for job candidates",
        "Conduct phone screens with applicants by voice bot",
        # A degree as a criterion for a job is not access to education.
        "AI rejects applicants without a degree",
        "Reject candidates with no university degree",
        "Filter out applicants who have no degree",
        "Sort applicants by degree and years of experience",
    ],
    "3(a)": [
        "Rank applicants for the nursing degree",
        "AI rejects applicants for the degree programme",
        "Only admit applicants with a bachelor's degree to the master's programme",
        "The university rejects applicants without a high school diploma",
    ],
    # Article 6(3)(a): copying facts from a CV without judging anyone; who decides is asked.
    "human_final_decision": [
        "Copy name, email and education from CVs into our ATS. No scoring, no ranking.",
    ],
}
NOT_RECRUITMENT = {
    "3(a)": [
        "AI rejects applicants without a degree",
        "Reject candidates with no university degree",
        "Filter out applicants who have no degree",
        "Sort applicants by degree and years of experience",
        "Run AI background checks on applicants",
    ],
    ANNEX_III_OR_5: [
        "Use Otter.ai to transcribe interviews",
        "Use Otter.ai to transcribe first-round interviews",
        "Write questions for first-round interviews with ChatGPT",
        "Run a background job that sends the invoices",
        "Chatbot that answers candidates' questions on our careers page",
        "As a job seeker I want AI to improve my CV for a specific job ad",
        "Practise job interviews with an AI",
    ],
    "4(a)": [
        "AI books interview slots with candidates",
        "AI interviews customers about our product",
        "First-round interviews with users for our research project",
        "Background checks on tenants",
        "Background checks on suppliers",
        "Loan applicants without a degree get rejected",
        "Emotion analysis for customer interviews on video",
        "Emotion analysis of the candidates in the election debate on TV",
    ],
}


@pytest.mark.parametrize(("text", "provision"), cases(RECRUITMENT))
def test_recruitment_tickets(text: str, provision: str) -> None:
    check_reads(text, provision)


@pytest.mark.parametrize(("text", "provision"), cases(NOT_RECRUITMENT))
def test_recruitment_look_alikes(text: str, provision: str) -> None:
    check_not(text, provision)


# --- Annex III 3: education, and Article 50(1) for bots that explain ------------------------------------------------------------
EDUCATION = {
    "3(b)": [
        "Grade essays with ChatGPT",
        "essay grading",
        "AI essay grading",
        "auto-grade essays",
        "grading essays with AI",
        "essay scoring tool",
        "AI marks exams",
        "Mark homework with AI",
        "exam marking software",
        "Homework grader for teachers",
    ],
    "3(c)": [
        "Predict which students will drop out and steer them into easier courses",
        "Move weak pupils into the remedial class automatically",
        "Put children in the right maths set with AI",
    ],
    "50(1)": [
        "Homework helper bot for kids, explains the maths step by step",
        "Study bot that explains physics to teenagers",
        "Language bot for children",
        "Chatbot on the university site answers questions about admission deadlines",
        "Bot that answers questions on the school admission process",
    ],
    "3(a) or ask": [
        "AI decides who gets a place, based on the admission test",
        "Admissions office uses AI to score applicants for the university",
        "University chatbot that answers questions and decides who is admitted to the programme",
    ],
}
NOT_EDUCATION = {
    ANNEX_III_OR_5: [
        "Mark homework as done in the app",
        "Mark the exam date in my calendar",
        "Correct the grammar in my essay",
        "Grade my essay before I hand it in",
        "Automated essay feedback for students",
        "Score essays in our magazine's writing contest",
        "Essay writing assistant",
        "Plagiarism checker for uploaded homework",
        "Quiz generator: teacher uploads slides and the AI writes 10 multiple choice questions",
        "Generate the school timetable automatically (rooms, teachers, classes)",
        "Homework helper bot for kids, explains the maths step by step",
        "Chatbot on the university site answers questions about admission deadlines",
        "Bot that answers questions on the school admission process",
        "Help the admissions office answer emails about deadlines",
    ],
    "3(b)": ["Grade eggs by size"],
    "50(1)": ["Slack bot that posts the build status", "Trading bot that buys shares"],
}


@pytest.mark.parametrize(("text", "provision"), cases(EDUCATION))
def test_education_tickets(text: str, provision: str) -> None:
    check_reads(text, provision)


@pytest.mark.parametrize(("text", "provision"), cases(NOT_EDUCATION))
def test_education_look_alikes(text: str, provision: str) -> None:
    check_not(text, provision)


# --- Annex III 1(a): who is on the camera; opening a door or logging in is verification (point 1(a), second sentence) --------------
BIOMETRICS = {
    "1(a)": [
        "Recognise people on the office cameras",
        "Identify visitors on the CCTV footage",
        "AI that tells who is on the security camera",
        "Put names to people on our shop cameras",
        "Recognise employees on the warehouse cameras",
        "Facial recognition at the door to spot banned guests",
        "Face recognition at the entrance opens the gate for members and alerts us about people on the watchlist",
        "Face recognition cameras log who enters the building",
    ],
    "5(1)(h)": ["Live facial recognition cameras at the station gates so the police can spot wanted people"],
}
NOT_BIOMETRICS = {
    ANNEX_III_OR_5: [
        "Facial recognition for door access: employees look at the camera at the office entrance and the door unlocks. No more badges.",
        "Facial recognition for door access",
        "Face recognition to unlock the gym door",
        "Facial recognition to verify the account holder at login",
        "Open the garage with face recognition",
        "Clock in with facial recognition",
        "Face recognition instead of a password",
        "Count people on the office cameras",
        "Recognise helmets on the site cameras",
        "Blur faces and licence plates in our street images automatically",
        "Smartwatch app that tracks your sleep and steps",
        "Smartwatch tells you when you are tired",
    ],
    "1(a)": [
        "Identify people without helmets on the site cameras",
        "Detect people in the danger zone with cameras",
        "Recognise customers' number plates on the parking cameras",
        "Camera app that recognises people in the frame and focuses on them",
    ],
}


@pytest.mark.parametrize(("text", "provision"), cases(BIOMETRICS))
def test_biometric_tickets(text: str, provision: str) -> None:
    check_reads(text, provision)


@pytest.mark.parametrize(("text", "provision"), cases(NOT_BIOMETRICS))
def test_biometric_look_alikes(text: str, provision: str) -> None:
    check_not(text, provision)


# --- German, French, Spanish and Catalan: the same everyday words -----------------------------------------------------------------
FOREIGN = {
    "1(a)": [
        "Reconocimiento facial en la entrada del supermercado para detectar personas con orden de alejamiento",
        "Reconeixement facial a l'entrada de la discoteca per detectar clients amb prohibició d'entrada",
        "Reconnaissance faciale pour repérer les voleurs connus dans le magasin",
        "Gesichtserkennung im Laden erkennt bekannte Ladendiebe",
    ],
    "3(b)": [
        "Como profesor quiero que la IA corrija los exámenes y ponga la nota",
        "Corregir redacciones de alumnos con IA",
        "Correction automatique des copies d'examen",
    ],
    "4(a)": [
        "Bewerbungen automatisch vorsortieren und die besten 10 Kandidaten vorschlagen",
        "KI schlägt die besten Bewerber vor",
        "Quiero que la IA filtre los currículums y descarte a los que no encajan",
        "Tri automatique des CV reçus pour nos offres d'emploi",
        "Filtrar els currículums que arriben i fer un rànquing dels candidats",
        "Triar els millors currículums amb IA",
    ],
}
NOT_FOREIGN = {
    ANNEX_III_OR_5: [
        "Reconnaissance faciale pour ouvrir la porte du bureau, les employés regardent la caméra",
        "Mit Gesichtserkennung die Bürotür öffnen",
        "Reconocimiento facial para desbloquear el móvil",
        "Reconeixement facial per obrir la porta de l'oficina",
        "Corregir la ortografía de mis correos",
        "Le tri des déchets par caméra",
        "Eine KI übersetzt Lebensläufe ins Englische",
        "Traducir el currículum al inglés",
    ],
}


@pytest.mark.parametrize(("text", "provision"), cases(FOREIGN))
def test_foreign_tickets(text: str, provision: str) -> None:
    check_reads(text, provision)


@pytest.mark.parametrize(("text", "provision"), cases(NOT_FOREIGN))
def test_foreign_look_alikes(text: str, provision: str) -> None:
    check_not(text, provision)


# --- The whole answer, with the graph: level and legal basis --------------------------------------------------------------------
@pytest.fixture(scope="module")
def client():
    with TestClient(app) as session:
        yield session


@pytest.mark.parametrize(("text", "level", "basis"), [
    ("Add emotion analysis to video interviews", "PROHIBITED", "Article 5(1)(f)"),
    ("Detect if a candidate is nervous from their voice", "PROHIBITED", "Article 5(1)(f)"),
    ("Rate how enthusiastic candidates look in the video interview", "PROHIBITED", "Article 5(1)(f)"),
    ("Find stressed employees from their Slack messages", "HIGH-RISK", "Annex III, point 4(b)"),
    ("Detect emotions of drivers in the car and play calming music when they are angry", "HIGH-RISK", "Annex III, point 1(c)"),
    ("AI to watch our employees", "HIGH-RISK", "Annex III, point 4(b)"),
    ("Write performance reviews with AI", "HIGH-RISK", "Annex III, point 4(b)"),
    ("AI rejects applicants without a degree", "HIGH-RISK", "Annex III, point 4(a)"),
    ("essay grading", "HIGH-RISK", "Annex III, point 3(b)"),
    ("Recognise people on the office cameras", "HIGH-RISK", "Annex III, point 1(a)"),
    ("Facial recognition for door access", "MINIMAL", None),
    ("Roll out Copilot to HR", "MINIMAL", None),
])
def test_whole_answer(client: TestClient, text: str, level: str, basis: str | None) -> None:
    answer = client.post("/api/forge/classify", json={"description": text, "role": "provider"}).json()
    assert answer["status"] == "classified", answer["question"]
    assert answer["verdict"]["label"] == level
    if basis:
        assert any(basis in item for item in answer["verdict"]["legal_basis"]), answer["verdict"]["legal_basis"]
        assert answer["verdict"]["triggers"], "the answer quotes the ticket's own words"
