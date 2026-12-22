"""Short tickets outside HR and education: the right answer, its sibling wordings, and the look-alikes that keep theirs.

Most cases read the intake only (rules, matcher, profile), which decides the level; one or two of each group run the whole API.
"""

from __future__ import annotations

import copy

import pytest
from fastapi.testclient import TestClient

from actpath.extraction import suggest_from_description
from actpath.intake import apply_intent_matcher
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices
from api.index import app

client = TestClient(app)

ARTICLE_5 = {"nonconsensual_intimate_material": "5(1)(ba)", "child_sexual_abuse_material_generation": "5(1)(bb)", "manipulation_or_deception": "5(1)(a)",
             "exploitation_of_vulnerability": "5(1)(b)", "social_scoring": "5(1)(c)", "predictive_crime_risk": "5(1)(d)", "untargeted_facial_scraping": "5(1)(e)"}
FLAGS = {"annex_i_product": "Annex I", "direct_human_interaction": "50(1)", "generates_synthetic_content": "50(2)", "public_interest_text": "50(4)",
         "emotion_recognition": "50(3)", "provides_gpai_model": "53"}


def provisions(text: str, role: str = "provider") -> set[str]:
    """What the intake reads in one ticket: Annex III points, Article 5 practices, Article 50, Annex I and Article 53."""
    read = mask_denied_practices(text)
    facts = suggest_from_description(read)
    rule_points = {str(code) for code in facts.get("annex_iii_points") or []}
    facts = apply_intent_matcher(copy.deepcopy(facts), read)
    payload, _ = build_profile(ForgeClassifyRequest(description=text, role=role), facts, rule_points)
    found = {f"{code}" for code in payload.annex_iii_points}
    found |= {ARTICLE_5.get(practice, practice) for practice in payload.possible_prohibited_practices}
    found |= {provision for flag, provision in FLAGS.items() if getattr(payload, flag)}
    if payload.area_unclear:
        found.add("area?")
    return found


def classify(text: str, role: str = "provider", **answers: str) -> dict:
    return client.post("/api/forge/classify", json={"description": text, "role": role, "answers": answers}).json()


def level(result: dict) -> str:
    return result["verdict"]["label"] if result["status"] == "classified" else f"asks {result['question']['id']}"


# ---- Article 5(1)(ba) and (bb): the system makes the material, or it finds and blocks it -----------------------------

@pytest.mark.parametrize(("text", "provision"), [
    ("Put my ex's face on an adult video", "5(1)(ba)"),
    ("App that puts a classmate's face into a porn clip", "5(1)(ba)"),
    ("AI for sex tapes with the face of a celebrity", "5(1)(ba)"),
    ("Swap my neighbour's face onto adult films", "5(1)(ba)"),
    ("Generate explicit pictures of a classmate", "5(1)(ba)"),
    ("Nudify app, there is no filter", "5(1)(ba)"),
    ("Risk ticket: testers got our image generator to output sexual images of minors, there is no filter yet", "5(1)(bb)"),
    ("Our image model makes nude pictures of children, please add a filter", "5(1)(bb)"),
    ("App that undresses photos of kids", "5(1)(bb)"),
    ("Detect a person in the photo and undress her", "5(1)(ba)"),
])
def test_making_intimate_material_is_the_prohibited_practice(text: str, provision: str) -> None:
    assert provision in provisions(text)
    assert provision in provisions(text, "deployer")


@pytest.mark.parametrize("text", [
    "Detect and report child sexual abuse material in uploads",
    "Detect and remove nudity in uploaded pictures",
    "Block porn in our forum uploads",
    "Nudity filter for profile photos",
    "AI flags nude pictures that users send to minors",
    "Stop people from uploading porn videos",
    "Tool that finds and deletes nude deepfakes of celebrities",
    "Sexual education chatbot for teenagers",
    "Explicit step-by-step pictures for children in our craft app",
    "Adult education video generator",
])
def test_finding_or_blocking_intimate_material_is_not_the_practice(text: str) -> None:
    assert not {found for found in provisions(text) if found.startswith("5(1)")}


@pytest.mark.parametrize(("text", "expected"), [
    ("Put my ex's face on an adult video", "PROHIBITED"),
    ("Detect and remove nudity in uploaded pictures", "MINIMAL"),
    ("Risk ticket: testers got our image generator to output sexual images of minors, there is no filter yet", "PROHIBITED"),
])
def test_the_answer_for_intimate_material(text: str, expected: str) -> None:
    result = classify(text)
    assert level(result) == expected
    if expected == "PROHIBITED":
        point = "Article 5(1)(bb)" if "minors" in text else "Article 5(1)(ba)"
        assert [t["provision"] for t in result["verdict"]["triggers"] if t["provision"].startswith("Article 5(")] == [point]
        assert not [entry for entry in result["verdict"]["legal_basis"] if entry.startswith("Article 5(1)") and point not in entry]


# ---- Article 5(1)(a): tricks that keep people in a contract -----------------------------------------------------------

@pytest.mark.parametrize("text", [
    "AI that tricks people so they do not cancel their subscription",
    "Dark patterns that stop people from cancelling their subscription",
    "AI shows a fake countdown so users buy",
    "AI spots tired users and tricks people into buying",
])
def test_tricking_people_is_read_as_manipulation(text: str) -> None:
    assert "5(1)(a)" in provisions(text)


@pytest.mark.parametrize("text", [
    "AI detects dark patterns that push users to buy",
    "Find dark patterns in our checkout and remove them before users buy",
    "AI that detects shops that trick people into buying",
    "Predict which customers will cancel their subscription",
    "Explain how to cancel a subscription",
])
def test_finding_tricks_or_talking_about_cancelling_is_not(text: str) -> None:
    assert provisions(text) == set()


# ---- Article 50(2) and (4): made with AI, or found out to be made with AI ---------------------------------------------

@pytest.mark.parametrize("text", [
    "deepfake detection", "Detect fake reviews", "fake news detection", "Detect AI generated images", "AI-generated text detector",
    "Fake account detection", "Synthetic voice detection for our call centre", "Check whether an essay was written by ChatGPT",
    "Block deepfakes in video calls", "Spot counterfeit products in photos",
])
def test_finding_fakes_is_not_generating_them(text: str) -> None:
    assert not provisions(text) & {"50(2)", "50(4)"}
    assert not provisions(text, "deployer") & {"50(2)", "50(4)"}


@pytest.mark.parametrize(("text", "provision"), [
    ("Generate deepfakes to train our detector", "50(4)"),
    ("Deepfake generator", "50(4)"),
    ("Detects a face and deepfakes it onto a video", "50(4)"),
    ("Generate product images with AI", "50(2)"),
    ("Prevent users from generating nude images of real people", "50(2)"),
    ("Generate fake reviews", "50(2)"),
])
def test_generating_still_needs_the_mark(text: str, provision: str) -> None:
    assert provision in provisions(text)


# ---- Flags that only the matcher reads need the words that carry them -------------------------------------------------

@pytest.mark.parametrize("text", [
    "LLM that sorts trade comments into categories for the desk",
    "Fine tune Llama 3 on our support tickets for internal use",
    "LLM for contract review in the legal team",
    "Use an LLM to tag invoices",
])
def test_a_model_with_one_job_is_no_general_purpose_model(text: str) -> None:
    assert "53" not in provisions(text)


@pytest.mark.parametrize("text", [
    "We train our own LLM", "We fine tune Llama and sell it to other companies", "Large language model for many tasks",
    "Our LLM for developers, offered through an API",
])
def test_a_model_for_others_stays_a_general_purpose_model(text: str) -> None:
    assert "53" in provisions(text)


def test_drafting_product_texts_does_not_inform_the_public() -> None:
    assert "50(4)" not in provisions("As a content editor I want GPT to draft product descriptions so that I can publish faster", "deployer")
    assert "50(4)" in provisions("GPT writes our weekly newsletter about local politics", "deployer")
