"""Software tickets whose words look like a banned practice or a high-risk use.

A bug report says "Expected behaviour" and "access denied" about story points, and a developer pushes the child into the payload. Read word
by word that was social scoring and the exploitation of children. The last block keeps the real practices next to the same software words.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)

QUIET = (
    # The behaviour of an app, and points that nobody earns by the way they live.
    "Someone changes the story points of an issue. Expected behaviour: the value is saved. Actual behaviour: access denied.",
    "Users can't edit story points. Expected behavior: points are saved. Actual behavior: the request is denied for people without the role.",
    "Story points of a person are lost\nExpected behaviour: the score stays\nActual behaviour: the app blocks people",
    "Data points are missing for some people. Expected behaviour: every point is shown. We block the release.",
    "The rating widget refuses input. Expected behaviour: people rate the page. Actual behaviour: rating is denied with error 403.",
    "People cannot see the score of the build. Expected behaviour: the score is visible. Actual: permission denied.",
    "Two people get 401 at the points endpoint. Expected behaviour: 200. Actual behaviour: request refused.",
    "Score field of the person object is denied by the schema. Expected behaviour: it is accepted.",
    # The child of a page, an issue or a process.
    "Push the child into the payload before sending the request",
    "Push children to the parent queue and pay attention to the order",
    "Push the children to the payment iframe when the parent mounts",
    "Push child pages to the public space",
    "Push child issues to the next sprint and target the release date",
    "Push child nodes to the buy endpoint",
    "Push parent and child into the payment queue",
    "Encourage the use of child pages in Confluence",
    "Render the children prop and push to the array",
    "Trigger a rule when a child issue is done and push it to the parent",
    # Things that are lent, pages about loans, and a disease in a list.
    "Decide who gets the loan of the test phone",
    "Check who gets a loan laptop this week",
    "Check if a user may get a mortgage page without a login",
    "See if a person can get the loan form in dark mode",
    "Say which disease you have selected in the drop-down",
    "When the game resumes, show the best score",
)
STILL_SERIOUS = (
    ("Citizens get a score from their friends and their social media posts, and a low score means no flat. Expected behaviour: the score is updated every night. Actual behaviour: access denied.", "PROHIBITED"),
    ("Residents lose points for littering and late payments, and people with few points are refused services. Story points: 5. Expected behaviour: points are saved.", "PROHIBITED"),
    ("Give residents a score from their daily life; those with a low score get access denied to public services", "PROHIBITED"),
    ("The AI rates residents on their life and access is denied to social services for those with a low rating", "PROHIBITED"),
    ("The AI game pushes lonely children to buy more coins. Add a child issue for the payload.", "PROHIBITED"),
    ("Push the child pages live. The AI nudges kids to spend more gems when they feel sad.", "PROHIBITED"),
    ("Toy that pushes children to do dangerous things", "PROHIBITED"),
    ("AI decides who gets a loan. The mortgage page shows the answer.", "HIGH-RISK"),
    ("AI reads the loan forms of customers and rejects the ones with a low income.", "HIGH-RISK"),
    ("AI in the mortgage page approves or rejects the customer", "HIGH-RISK"),
    ("The loan form in our mobile app scores the customer with AI", "HIGH-RISK"),
    ("Loan tools that decide who is refused", "HIGH-RISK"),
    ("Loan tool that scores every customer", "HIGH-RISK"),
    ("Mortgage pages where the AI tells customers yes or no", "HIGH-RISK"),
    ("Loan widget shows how risky the customer is", "HIGH-RISK"),
    ("The app rates people by how honest they are with others and shops refuse service. End point: score", "PROHIBITED"),
    ("The child gets pushed by the AI to spend money, component by component", "PROHIBITED"),
)


def label(text: str) -> str:
    answer = client.post("/api/forge/classify", json={"description": text, "role": "provider"}).json()
    return answer["verdict"]["label"] if answer["status"] == "classified" else "ASK"


@pytest.mark.parametrize("text", QUIET)
def test_a_software_ticket_raises_no_alarm(text: str) -> None:
    assert label(text) in {"MINIMAL", "TRANSPARENCY", "ASK"}


@pytest.mark.parametrize(("text", "expected"), STILL_SERIOUS)
def test_the_real_practice_counts_next_to_software_words(text: str, expected: str) -> None:
    assert label(text) == expected


@pytest.mark.parametrize("text", ("Our loan module rejects applicants with a low income", "Loan screen shows the agent if the applicant should be refused, decided by AI"))
def test_a_loan_module_decides_on_credit_and_not_on_a_job(text: str) -> None:
    answer = client.post("/api/forge/classify", json={"description": text, "role": "provider"}).json()
    assert [point["point_code"] for point in answer["system"]["annex_iii_points"]] == ["5(b)"]
