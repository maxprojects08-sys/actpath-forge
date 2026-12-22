"""Ordinary office tickets name HR, employees or customers without judging them, and that is no high-risk use."""

import os

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("ACTPATH_RATE_PER_MINUTE", "0")

from actpath.software_terms import mask_software_terms
from api.index import app

client = TestClient(app)


def label(text: str, role: str = "provider") -> str:
    answer = client.post("/api/forge/classify", json={"description": text, "role": role, "answers": {}}).json()
    return answer["verdict"]["label"] if answer["status"] == "classified" else "ASK"


@pytest.mark.parametrize("text", [
    # HR is a department: choosing a thing for it chooses nobody.
    "AI filters spam in the HR inbox",
    "AI sorts HR documents into folders",
    "AI search in the HR wiki that surfaces the right page",
    "Pick an AI vendor for the HR department",
    "AI assistant for HR: choose the tone of an e-mail",
    "AI helps HR choose a template for the newsletter",
    "AI answers HR policy questions, users can select a language",
    "AI routes HR tickets to the right team and decides the priority",
    "AI evaluates the readability of HR policies",
    "AI targets the HR newsletter to the right offices",
    "Select the best AI model for our HR chatbot",
    "AI monitors the HR inbox for urgent questions",
    # A thing is ranked, rated or promoted, not the people who use it.
    "Employees can rate the AI answer with a thumbs up",
    "Employees score the AI summary from 1 to 5",
    "Employees can promote an AI prompt to the shared library",
    "AI ranks help articles for employees",
    "Rank search results for staff with machine learning",
    "AI picks the best meeting room for our employees",
    "AI monitors our servers and alerts the staff on call",
    # Other senses of a word.
    "AI raises a ticket when an employee reports a bug",
    "Show employees a warning when the AI answer may be wrong",
    "AI bonus feature: dark mode for the staff app",
    "AI checks firewall rules on employee laptops",
    "AI assistant does not load in Firefox for our staff",
    "Move the AI chat of the employee app to Firebase",
    "AI search still shows deactivated employees",
    "Rovo chat suggests users who are off-boarded or deactivated",
    "AI supports the determination of delivery dates in our web shop",
    "The AI field is unset for some employees",
    "Our AI tool shows the upsert of each employee record",
    "AI agent makes the assignment of reviewers automatic",
    "Making assignment of reviewers automatic with AI",
    "Let the AI agent resume and choose another tool",
    # Checks of software, not of patients or machines.
    "AI log diagnostics for failed builds",
    "Add AI diagnostics to the support bundle",
    "AI explains diagnostic messages of the compiler",
    "AI tool gives an X-ray of our codebase",
    "Add an X-ray view of the backlog to our AI app",
    "Our AI tool syncs manual tests with Xray",
    "AI press review for the marketing team",
    "AI rates the clarity of our HR forms",
    "AI ranks laptops for our employees",
    "AI ranks bug reports for our employees",
    "AI rates training videos for our employees",
    "AI scores travel offers for our employees",
    "AI ranks meeting rooms for the HR team",
    "AI ranks ideas from the employee suggestion box by votes",
    "AI ranks FAQs by how often employees open them",
    "AI monitors the coffee machines and tells staff when beans run out",
    "AI ranks the most read intranet articles for our colleagues",
    "AI creates the slides for the performance review training",
])
def test_office_words_raise_no_alarm(text):
    assert label(text) in {"MINIMAL", "TRANSPARENCY"}


@pytest.mark.parametrize("text", [
    "HR tool that picks the best people for our open roles with AI",
    "AI helps HR choose who to invite for an interview",
    "AI filters applications for the HR team",
    "Our HR team wants AI to select people for the trainee scheme",
    "AI scores profiles on LinkedIn for HR and surfaces the best ones",
    "AI evaluates the CVs that arrive in the HR inbox",
    "AI rates the letters that applicants send to HR",
    "AI rates the motivation letters that HR receives",
    "AI selects the best documents from applicants for the vacancy",
    "HR asks an AI to pick the people who fit the team best",
    "AI evaluates people for HR before the first call",
    "AI ranks the answers of candidates in the video interview",
    "Publish our CV ranking model on GitHub under the MIT licence",
    "Riders with a low rating get fewer delivery slots, calculated every night by the model",
    "Use AI to select interns",
    "AI shows the recruiter a candidate score report",
    "Applicant rating tool with machine learning for our recruiters",
    "AI ranks employees by the number of tickets they close",
    "AI ranks tickets closed per employee each week",
    "AI evaluates the reports written by our staff and scores their quality",
    "AI scores the calls of our support agents",
    "AI monitors the messages of our staff for bad behaviour",
    "AI gives employees a warning when they are late",
    "AI decides the bonus of each employee",
    "AI decides which staff get a pay raise",
    "AI raises or lowers the pay of employees by their results",
    "AI promotes the best employees",
    "AI deactivates drivers with a low rating",
    "AI proposes the termination of employment contracts",
    "AI scores the exam answers of students",
    "AI evaluates the documents of loan applicants and decides who gets credit",
    "AI prioritises messages from patients in the emergency room",
    "AI reads X-ray images of the chest",
    "AI X-ray tool for dentists",
    "AI cancer diagnostics from scans",
    "AI diagnostics tool for skin lesions",
    "AI safety component that stops the press when a hand is near",
])
def test_judging_people_still_counts(text):
    assert label(text) in {"HIGH-RISK", "PROHIBITED"}


@pytest.mark.parametrize("text", [
    "ranks the answers of candidates", "scores reports written by our staff", "rates the letters that applicants send", "picks the best people",
    "AI deactivated drivers with low ratings", "a warning for employees who are late", "decides who gets a raise", "x-ray images of the chest", "medical diagnostics",
    "selects job pages for each reader", "scores letters from parents", "evaluates school projects", "rates witness reports", "ranks hiring tools results of women", "filters photos of passengers",
])
def test_words_about_people_are_not_masked(text):
    assert mask_software_terms(text) == text


def test_a_letter_to_a_university_is_no_job_application() -> None:
    text = "Our platform lets universities accept or reject applicants to master's programmes based on their transcripts and motivation letters."
    answer = client.post("/api/forge/classify", json={"description": text, "role": "deployer"}).json()
    assert [point["point_code"] for point in answer["system"]["annex_iii_points"]] == ["3(a)"]
