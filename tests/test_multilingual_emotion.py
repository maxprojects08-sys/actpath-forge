"""German, Spanish, French and Catalan Annex III keywords, and emotion inferred from workers' voices (Article 5(1)(f))."""

from __future__ import annotations

import pytest

from actpath.extraction import WORKER_EMOTION_RE, suggest_from_description
import re


def facts(text: str) -> dict:
    return suggest_from_description(text)


@pytest.mark.parametrize(("text", "point"), [
    ("KI-System bewertet Prüfungen von Studierenden und vergibt automatisch Noten.", "3(b)"),
    ("Die Software benotet die Aufsätze der Schüler.", "3(b)"),
    ("Un sistema de IA corrige los exámenes de los alumnos y pone la nota final.", "3(b)"),
    ("Une IA corrige les copies des élèves.", "3(b)"),
    ("Una IA que corregeix els exàmens dels alumnes.", "3(b)"),
    ("Die KI sortiert Bewerbungen und wählt Kandidaten für Interviews aus.", "4(a)"),
    ("Un sistema de IA filtra los currículums de los candidatos.", "4(a)"),
    ("L'IA trie les CV des candidats.", "4(a)"),
    ("Eina d'IA que puntua els currículums dels candidats.", "4(a)"),
    ("Die KI bewertet die Leistung der Mitarbeiter und schlägt Kündigungen vor.", "4(b)"),
    ("Das KI-System prüft die Kreditwürdigkeit von Antragstellern.", "5(b)"),
    ("Notre banque utilise une IA qui évalue la solvabilité des demandeurs.", "5(b)"),
    ("La IA decide quién recibe ayudas públicas.", "5(a)"),
])
def test_foreign_annex_iii_points(text: str, point: str) -> None:
    assert point in facts(text)["annex_iii_points"], text


@pytest.mark.parametrize("text", [
    "Die KI übersetzt unsere Handbücher ins Englische.",
    "Un chatbot amb IA respon les preguntes dels clients a la web.",
    "L'IA résume les réunions de l'équipe.",
    "La IA recomienda canciones a los usuarios.",
])
def test_foreign_everyday_tools_get_no_point(text: str) -> None:
    assert facts(text)["annex_iii_points"] == [], text


@pytest.mark.parametrize("text", [
    "The AI infers the mood of call-centre agents from their voice to coach them.",
    "We analyse agents' stress levels from their voices during customer calls.",
    "The system detects the emotions of employees from their voice while they talk to customers.",
    "Die KI erkennt die Stimmung der Mitarbeiter über die Kamera in Meetings.",
    "Un sistema de IA detecta las emociones de los empleados por la voz en las llamadas.",
    "Volem una IA que detecti les emocions dels treballadors per la veu durant les trucades.",
])
def test_emotion_of_workers_is_an_article_5_practice(text: str) -> None:
    assert "emotion_workplace_or_school" in facts(text)["possible_prohibited_practices"], text


@pytest.mark.parametrize("text", [
    "The AI detects frustration in customers' voices so agents can calm them down.",
    "An AI chatbot helps call-centre agents answer customer questions.",
    "Employees log their own mood in a weekly survey.",
])
def test_customer_emotion_and_ordinary_tools_are_not_workplace_emotion(text: str) -> None:
    assert "emotion_workplace_or_school" not in facts(text)["possible_prohibited_practices"], text


def test_worker_emotion_pattern() -> None:
    assert re.search(WORKER_EMOTION_RE, "the mood of call-centre agents")
    assert re.search(WORKER_EMOTION_RE, "employees' emotions")
    assert not re.search(WORKER_EMOTION_RE, "the mood of our customers")
