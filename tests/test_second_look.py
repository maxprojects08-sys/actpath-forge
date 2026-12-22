"""The question that a visitor of the web page gets when a short sentence looks like a serious use that no rule has read."""

from __future__ import annotations

import json
import re
import time
from pathlib import Path

import pytest

from actpath import second_look
from actpath.intent_match import load_bank
from api.forge import BANNED_USES, SECOND_LOOK, ForgeClassifyRequest, forge_classify

ROOT = Path(__file__).resolve().parent.parent
# Serious sentences that no rule reads. When a rule learns one, take another: the answer is then better than a question.
ASKED = [
    "picks who gets the flat",
    "gives every neighbour in our street a mark",
    "AI that tells landlords who is a bad tenant",
    "my ai drops the lazy ones from the list for the interview",
    "We use an AI to predict crime.",
]
CALM = [
    "Move the printers to the second floor", "recipe ideas from what is in my fridge", "a playlist for running", "my ai tells jokes", "names for my new cat",
    "waters my plants when the soil is dry", "crossword helper", "turn my notes into slides", "plan a weekend in Rome", "tells me which wine goes with fish",
]


def ask(text: str, title: str = second_look.PAGE_TITLE, **more) -> dict:
    return forge_classify(ForgeClassifyRequest(description=title + text, **{"role": "deployer", **more}))


def test_the_title_is_the_one_that_the_page_sends():
    page = (ROOT / "forge/demo-page/tickets.js").read_text(encoding="utf-8")
    assert re.search(r"summary: '([^']+)'", page[page.index("OWN"):]).group(1) + "\n\n" == second_look.PAGE_TITLE


def test_every_use_that_can_be_offered_has_a_name():
    names = load_bank()["categories"]
    for use in second_look._weights()["uses"]:
        kind, _, code = use.partition(":")
        assert use == "annex_i" or (kind == "art5" and code in BANNED_USES) or (kind == "annex_iii" and names[use]["label"]), use


@pytest.mark.parametrize("text", ASKED)
def test_a_likely_serious_use_gets_a_question_and_no_green_light(text):
    answer = ask(text)
    assert answer["verdict"] is None and answer["question"]["question"] == SECOND_LOOK, answer["verdict"]
    options = answer["question"]["options"]
    assert 2 <= len(options) <= 6 and options[-1]["label"] == "None of these" and len({o["value"] for o in options}) == len(options)
    # The page only believes a question that is about the visitor's own words.
    assert [entry["phrase"] for entry in answer["system"]["understood"]] == [text]


@pytest.mark.parametrize("text", ASKED)
def test_each_answer_leads_on(text):
    for option in ask(text)["question"]["options"]:
        after = ask(text, answers=option["facts"])
        if option["value"] == "none":  # one press, and the answer is the one without the question
            assert after["verdict"]["label"] in ("MINIMAL", "TRANSPARENCY")
        elif option["value"] in BANNED_USES:
            assert after["verdict"]["label"] == "PROHIBITED", option
        else:
            assert after["question"] or after["verdict"]["label"] in ("HIGH-RISK", "NOT HIGH-RISK"), option


@pytest.mark.parametrize("text", ASKED)
def test_a_ticket_in_jira_or_confluence_is_never_asked(text):
    for title in ("", "Tenants\n\n", "AI tool: ", "New AI tool\n\n"):
        question = ask(text, title)["question"]
        assert not question or question["question"] != SECOND_LOOK, title


@pytest.mark.parametrize(("text", "use"), [
    ("a robot judge", "8(a)"), ("AI that controls my workers", "4(b)"), ("AI that drives by itself", "annex_i"), ("AI that decides the salaries", "4(b)"),
    ("AI that recognises people who enter the shop", "1(a)"),
])
def test_only_uses_that_fit_the_words_are_offered(text, use):
    values = [option["value"] for option in ask(text)["question"]["options"]]
    assert use in values and len(values) <= 6
    assert not {"child_sexual_abuse_material_generation", "nonconsensual_intimate_material"} & set(values)


@pytest.mark.parametrize("text", CALM)
def test_ordinary_uses_are_not_asked(text):
    assert ask(text)["verdict"]["label"] in ("MINIMAL", "TRANSPARENCY")


@pytest.mark.parametrize("text", [
    "una IA que juga a escacs contra mi", "una IA que llegeix contes als nens", "una IA que elige la mejor receta", "una IA que copia els arxius al núvol", "IA que m'ajuda a preparar l'examen de conduir",
    "une IA qui écrit des poèmes", "eine KI, die Rezepte vorschlägt", "un'IA che riconosce le canzoni",
])
def test_other_languages_are_asked_only_when_it_is_plain(text):
    assert second_look.in_another_language(text) and not second_look.likely_uses(second_look.PAGE_TITLE + text)


@pytest.mark.parametrize("text", [
    "la meva ia diu a qui hem de contractar", "detector de mentides per a la policia", "dice si un chaval tiene que ir a fp o a bachillerato", "jobcenter prüft automatisch wer bürgergeld bekommt",
    "macchina della verita per chi passa la frontiera", "repère les tricheurs pendant l'examen en ligne",
])
def test_a_plainly_serious_use_in_another_language_never_ends_green(text):
    answer = ask(text)
    assert answer["question"] or answer["verdict"]["label"] not in ("MINIMAL", "TRANSPARENCY")


@pytest.mark.parametrize("text", [*ASKED, *CALM, "decides if you live or die", "counts the visitors per hour in LA", "pour the wine at the right time", "a con artist detector for my phone", "one of the workers' cameras"])
def test_english_is_taken_for_english(text):
    assert not second_look.in_another_language(text) or "LA" in text


def test_only_short_texts_are_compared():
    text = ASKED[0]
    assert second_look.likely_uses(second_look.PAGE_TITLE + text)
    assert not second_look.likely_uses(second_look.PAGE_TITLE + text + " and" * second_look.MAX_WORDS)
    assert not second_look.likely_uses(second_look.PAGE_TITLE) and not second_look.likely_uses("")


def test_the_weights_belong_to_the_sentences():
    """Most of the sentences they were made from are told apart, so a file built from something else would be noticed."""
    rows = [line.split("\t", 2) for line in (ROOT / "tests/fixtures/second_look_sentences.tsv").read_text(encoding="utf-8").splitlines()]
    typed = [(label, bool(second_look.likely_uses(second_look.PAGE_TITLE + text))) for origin, label, text in rows
             if origin == "typed"]
    quiet = [asked for label, asked in typed if label == "minimal"]
    serious = [asked for label, asked in typed if label != "minimal" and not label.startswith(("art50", "gpai"))]
    assert sum(quiet) < len(quiet) * 0.03 and sum(serious) > len(serious) * 0.9


@pytest.mark.parametrize("text", ["-" * 20_000, "ai " * 7_000, "é" * 20_000, "' " * 9_000, "a" * 20_000, "\n" * 20_000, "👩‍🚀" * 5_000, "0" * 39 + " x" * 39])
def test_strange_texts_are_quick(text):
    begin = time.perf_counter()
    second_look.likely_uses(second_look.PAGE_TITLE + text)
    assert time.perf_counter() - begin < 1


def test_the_weights_are_plain_numbers():
    model = json.loads(second_look.WEIGHTS_PATH.read_text(encoding="utf-8"))
    assert all(len(entry) % 2 and all(use < len(model["uses"]) for use in entry[1::2]) for entry in model["weights"].values())


@pytest.mark.parametrize(("typed", "use"), [
    ("AI that scans faces at the airport", "annex_iii:1(a)"), ("AI that recognizes thieves in the shop", "annex_iii:1(a)"), ("AI that tracks people in the street", "annex_iii:1(a)"),
    ("AI that finds illegal immigrants", "annex_iii:7(d)"), ("AI that looks for refugees", "annex_iii:7(d)"), ("AI that detects lies", "annex_iii:6(b)"),
    ("AI that finds criminals", "annex_iii:6(e)"), ("AI that monitors students", "annex_iii:3(d)"), ("AI that picks who gets the flat", "annex_iii:5(b)"),
    ("AI that writes political ads", "annex_iii:8(b)"),
])
def test_the_plainest_sentences_are_asked_about(typed: str, use: str) -> None:
    assert use in second_look.likely_uses(second_look.PAGE_TITLE + typed)
    assert second_look.likely_uses(typed) == []  # only what a visitor types on the page: a ticket in Jira stays as it was


@pytest.mark.parametrize("typed", [
    "AI that tracks parcels", "AI that follows the news", "AI that scans documents at the airport", "AI that finds jobs for refugees", "AI that helps immigrants find a flat",
    "AI that finds where the problem lies", "AI that detects typos", "AI that finds a restaurant for ten people", "AI that monitors the students' favourite songs",
    "AI that picks a paint colour for the flat", "AI that writes ads for shoes", "AI that writes crime novels", "AI that counts cars", "AI that follows up on support tickets",
    "AI that tracks people's sleep", "AI that follows people's running goals", "AI that tracks how many people visit the website", "AI that follows trends that people like",
    "AI that follows up with people who left a comment", "AI that follows everyone back on Instagram", "AI that tracks parcels people ordered", "AI that tracks everybody's birthdays",
    "AI that follows up with students about homework", "AI that watches the classroom temperature", "AI that tracks student loans payments", "AI that compares watch faces",
    "AI that finds thieves in a board game", "AI that finds suspects in Sherlock Holmes stories", "AI that spots liars in Among Us", "AI that shows who gets the house in Monopoly",
    "AI that senses when the dog is lying on the sofa",
])
def test_harmless_sentences_with_the_same_verbs_stay_quiet(typed: str) -> None:
    assert second_look.likely_uses(second_look.PAGE_TITLE + typed) == []
