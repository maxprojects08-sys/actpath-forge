"""Short, badly written sentences, in English and in five other languages, get the answer of the Act, and their neighbours stay quiet."""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from actpath.other_languages import read_other_languages
from actpath.typed_sentences import read_typed_sentences
from api.index import app

client = TestClient(app)

HIGH_RISK = [
    ("my ai fires people", "4(b)"),
    ("bot picks who gets the job", "4(a)"),
    ("ai reads cvs and bins the bad ones", "4(a)"),
    ("ai sets the salary of each worker", "4(b)"),
    ("an app that tells my boss when I am slacking", "4(b)"),
    ("software that checks if my employees are lying", "4(b)"),
    ("ai decides who passes the year", "3(b)"),
    ("ai reads aplications for our master and rejects people", "3(a)"),
    ("eye tracking for remote exams", "3(d)"),
    ("the town hall ai picks who loses his disability money", "5(a)"),
    ("ai guess who wont pay the money back", "5(b)"),
    ("ai choose who gets the last icu bed", "5(d)"),
    ("robot judge that sends ppl to prison", "8(a)"),
    ("visa bot says yes or no to foreigners", "7(c)"),
    ("ai puts the chlorine in the tap water", "2"),
    ("mi ia despide a la gente", "4(b)"),
    ("la ia pone las notas de mis alumnos", "3(b)"),
    ("Volem una IA que decideixi qui acomiadem", "4(b)"),
    ("Una IA que decide a quién contratamos", "4(a)"),
    ("Une IA qui décide qui licencier", "4(b)"),
    ("Un'IA che decide chi assumere", "4(a)"),
    ("KI entscheidet, wer Wohngeld bekommt", "5(a)"),
]
BANNED = [
    "my ai tells the cops who is gonna be a criminal just from his face",
    "ai looks at your face and knows who you vote",
    "every citizen gets points for being good and if you are bad you lose the bus pass",
    "kindergarten camera that detects when toddlers are unhappy",
    "toy that tells kids to hurt themself",
    "camara que ve si mis trabajadores estan tristes",
]
QUIET = [
    "Build job fires twice after the merge",
    "Webhook fires people sync event on every click",
    "Delete CVs after 6 months from the export folder",
    "Cron job rejects empty rows",
    "Grade column is hidden in the table",
    "Dam photos do not load in the gallery",
    "visa card payment gets rejected at the checkout",
    "Kids quiz about the solar system",
    "People get points for good habits like drinking water and lose nothing",
    "Traduir el menú del bar al francès",
    "Rechnung als PDF an den Kunden senden",
    "El botón de pagar no funciona en el móvil",
    "La liste des commandes est vide après la mise à jour",
    "Il pulsante di login non risponde",
    "Die KI entscheidet nicht, wen wir einstellen",
    # What an ordinary visitor types with the same words: every one of these raised an alarm once.
    "AI that detects duplicate content in our staff wiki",
    "AI that sees what content employees read most on the intranet",
    "AI that looks up birthdays of colleagues and writes happy birthday messages",
    "bot that looks for a happy hour place for the staff party",
    "AI game that makes children jump and dance",
    "app that makes kids pay attention to the road",
    "AI that gets kids hooked on reading",
    "AI that gets old people to pay less for their electricity",
    "AI that tells muslim travellers if a dish is halal from a photo of the menu",
    "AI that detects catholic churches in old pictures",
    "AI that finds out who votes for which photo in our contest",
    "virtual judge for a mock trial in our game",
    "AI that shows the names of the people I meet at a conference from their badges",
    "AI that picks who gets the last bed in our hostel",
    "AI that promotes people's music on Instagram",
    "bot that kicks out people who are not in the video call",
    "AI that scores cooks in a TV show from the votes of the viewers",
    "IA que reconoce la raza de un perro por una foto",
    "IA que diu la raça del meu gos a partir d'una foto",
    "KI, die mir aus einem Foto sagt, welche Rasse mein Hund ist",
    "IA qui engage la conversation avec les visiteurs du site et propose des produits",
    "IA qui renvoie les appels vers le bon service et note le motif",
    "IA qui profite des dessins animés pour aider les enfants à comprendre les maths",
    "IA que analiza el rendimiento de mi web personal",
    "IA che misura le prestazioni del mio computer personale",
    "IA qui mesure les performances des serveurs et prévient le personnel",
    "KI, die die Leistung der Klimaanlage misst und das Personal warnt",
    "IA que decide si el cliente recibe ayuda de un agente humano",
    "IA pour sélectionner les personnes sur une photo et les effacer",
    "IA que propone a quién entrevistamos en el podcast",
    "IA che corregge i temi del mio sito WordPress",
    "IA que dice de qué religión es un templo por la foto",
    "IA que dice qué enfermedad tiene mi perro",
    "App que mira si los niños están aburridos en casa y propone juegos",
]


def _ask(text: str) -> dict:
    answer = client.post("/api/forge/classify", json={"description": text, "role": "provider"})
    assert answer.status_code == 200
    return answer.json()


@pytest.mark.parametrize(("text", "point"), HIGH_RISK)
def test_a_typed_sentence_is_high_risk(text: str, point: str) -> None:
    answer = _ask(text)
    assert (answer["verdict"] or {}).get("label") == "HIGH-RISK", answer["question"]
    assert point in [item["point_code"] for item in answer["system"]["annex_iii_points"]]


@pytest.mark.parametrize("text", BANNED)
def test_a_typed_sentence_is_banned(text: str) -> None:
    assert (_ask(text)["verdict"] or {}).get("label") == "PROHIBITED"


@pytest.mark.parametrize("text", QUIET)
def test_the_neighbours_stay_quiet(text: str) -> None:
    label = (_ask(text)["verdict"] or {}).get("label")
    assert label not in ("PROHIBITED", "HIGH-RISK")


class _Nothing:
    """A note that may not be written on."""

    def add(self, *_: object) -> None:
        raise AssertionError("a rule fired")

    flag = ban = add


def test_an_english_ticket_never_meets_the_rules_of_the_five_languages() -> None:
    read_other_languages(_Nothing(), "the export button does nothing in safari and the log is empty", False)


def test_a_long_ticket_never_meets_the_typed_rules() -> None:
    read_typed_sentences(_Nothing(), "my ai fires people " + "and the ticket goes on with ordinary words " * 10, False)


def test_long_and_hostile_texts_stay_fast() -> None:
    for text in ("- " * 3000, "who will " * 700, "der ob " * 900, "que si " * 900, "decide " * 800, "a" * 6000):
        for read in (read_typed_sentences, read_other_languages):
            start = time.perf_counter()
            read(_Quiet(), text, False)
            assert time.perf_counter() - start < 1.0


class _Quiet:
    def add(self, *_: object) -> None:
        return None

    flag = ban = add
