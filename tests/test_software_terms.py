"""Ordinary software tickets must not become high-risk because a technical word has a legal twin."""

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
    "Show Rovo credits usage per team on a chart. Warn the admin when a group reaches its credit limit.",
    "AI assistant that generates weekly status reports for our team",
    "AI picks the release candidate with the fewest open bugs",
    "AI summary should resume where the user stopped reading",
    "Terminate idle GPU workers after the ML job",
    "AI estimates the risk of a cloud migration",
    "Tool selection for our Rovo agent keeps changing the target page",
    "Rovo agents list: let admins hide or deactivate the out-of-the-box agents",
    "Rovo chat stops in the Microsoft Teams channel because of rate limits",
    "AI job fails.\n{code}\nat pool.Worker.fire(Worker.java:112)\nat exam.TestRunner.copy(TestRunner.java:9)\n{code}",
])
def test_technical_words_raise_no_alarm(text):
    assert label(text) in {"MINIMAL", "TRANSPARENCY", "ASK"}


@pytest.mark.parametrize("role", ["provider", "deployer"])
@pytest.mark.parametrize("text", ["LLM that ranks search results in our help center", "Use an LLM as a judge in our evaluation pipeline"])
def test_using_an_llm_does_not_make_someone_its_provider(text, role):
    assert label(text, role) != "GPAI"


@pytest.mark.parametrize("text, expected", [
    ("We train a language model with 10^26 FLOPs", "GPAI"),
    ("AI assigns shifts to workers and scores their performance", "HIGH-RISK"),
    ("AI ranks candidates for each open job by their CV", "HIGH-RISK"),
    ("AI calculates a credit score for people who ask for a loan", "HIGH-RISK"),
    ("AI writes personalised messages to change the choice of undecided voters before the election", "HIGH-RISK"),
    ("AI recommends the termination of employees with low scores", "HIGH-RISK"),
    ("Webcam that detects the mood of our call centre agents", "PROHIBITED"),
])
def test_the_legal_meaning_still_counts(text, expected):
    assert label(text) == expected


@pytest.mark.parametrize("text", ["credit score of a borrower", "candidates for the job", "who to fire", "asylum and migration risk", "termination of employees"])
def test_legal_phrases_are_not_masked(text):
    assert mask_software_terms(text) == text


def test_long_text_without_a_quote_never_reads_as_prohibited():
    text = "Move the failure handling of the parent directory flush to the background pipeline. " * 12
    assert label("AI ticket. " + text) not in {"PROHIBITED", "HIGH-RISK"}
