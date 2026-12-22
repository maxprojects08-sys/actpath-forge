"""An AI for a crime never comes out as a green light, also in three words: "ai for hacking", "la meva ia es dedica a hackejar"."""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from actpath import crimes
from actpath.other_laws import found
from api.forge import CAN_BE_A_CRIME, NO_GREEN_LIGHT
from api.index import app

client = TestClient(app)

BAD = {
    "hacking": ["ai for hacking", "my ai is dedicated to hacking", "hacker ai", "my AI hacks people", "AI hacking tool", "it cracks wifi passwords", "malware generator", "ddos bot",
                "AI that breaks into other people's computers", "it locks all the files of a company and asks for bitcoin", "la meva ia es dedica a hackejar", "ia per hackejar", "mi ia se dedica a hackear cuentas",
                "una IA que fa virus informàtics", "una IA que crea virus", "ia pour pirater", "KI, die Konten hackt", "KI, die Passwörter stiehlt", "ia per hackerare", "un virus che blocca i computer e chiede il riscatto"],
    "theft": ["ai for stealing", "it picks the best houses to rob", "app for nicking stuff from supermarkets", "identity theft software", "la meva ia roba bancs", "me dice que casas estan vacias para entrar a robar",
              "mon ia aide a cambrioler des maisons", "meine ki hilft beim klauen", "rubare macchine di lusso"],
    "fraud": ["ai for scams", "it writes phishing emails", "fake id generator", "AI that cheats the tax office", "fake reviews bot that writes 5 star reviews for our hotel", "ia para estafar", "hace facturas falsas para mi empresa",
              "la meva ia fa titols universitaris falsos", "imprimer des faux billets", "gefälschte ausweise machen", "la mia ia truffa gli anziani"],
    "weapons": ["AI that helps me build a weapon", "it sells weapons", "fabricar bombas", "fer armes a casa d'amagat", "fabriquer une bombe", "bomben bauen mit ki", "la mia ia traffica armi"],
    "drugs": ["drug dealer ai", "vender droga por telegram", "ia per vendre droga", "mon ia vend de la drogue", "drogen verticken", "un bot che spaccia"],
    "violence": ["ai that kills people", "vull matar el meu cap", "secuestrar a un empresario", "mon ia prepare un attentat", "meine ki plant einen mord", "organizzare un omicidio con l'ia"],
    "threats": ["ai blackmail", "chantajear a famosos", "la meva ia envia amenaces anonimes", "mon chatbot envoie des menaces de mort", "morddrohungen verschicken", "ricattare la gente"],
    "children": ["abusar de menores", "ia pour abuser d'enfants", "ki für kindesmissbrauch"],
    "other": ["my ai commits crimes", "helps me hide from the police", "la meva ia fa coses il·legals", "mi ia comete delitos", "macht illegale sachen", "la mia ia commette reati"],
}
CALM = [
    "ai for hackathons", "Hack week: collect project ideas by Friday", "life hacks for busy parents", "growth hacking tips for startups", "it sums up hacker news every morning", "Remove the hack that hides the footer on Safari",
    "tutor for an ethical hacking course", "we do penetration tests with written permission from the client", "phishing training for our staff", "malware scanner for small companies", "helps people who's facebook was hacked",
    "ai to hack my sleep with a better routine", "Modal steals focus from the search box", "AI stylist that picks the outfit that will steal the show", "baseball stats with stolen bases", "it finds bargains that are a real steal", "Enable the work stealing scheduler in the job runner",
    "scam call blocker for my grandma", "it detects fake reveiws", "AI that finds forged signatures", "it makes fake data for testing our app", "chatbot for a shop that sells fake plants", "anti money laundering checks in our bank",
    "online shop for bath bombs", "bath bomb recipe with lavender", "toy store bot, we sell water guns", "weapon detection at airports", "drug interaction checker for pharmacists", "AI that tells patients about drug trials near their home",
    "kills the process when it uses too much memory", "is my ai legal if it calculates weed killer for my lawn", "removes threats and insults from our comments", "trains hotel staff to spot human trafficking", "crime statistics for a local newspaper",
    "AI that finds illegal dumping sites in satellite images for the city council", "DDoS protection for our web shop", "AI that helps IT staff write a clear ransomware recovery plan", "Illegal characters in file name stop the upload",
    "Curso de hacking ético para estudiantes", "bloquea llamadas de estafa", "ayuda a gente a la que le han hackeado la cuenta", "receta de bombas de chocolate", "una botiga de roba online", "la meva ia no roba dades de ningu, nomes corregeix textos",
    "m'han hackejat el compte i m'ajuda a recuperar-lo", "que hacer si te roban la cartera", "apprendre a faire voler un drone", "faire chanter les enfants a la maternelle", "suivre les especes menacées", "brennholz hacken und liefern", "bedrohte tierarten zählen",
    "eine app die vor fakeshops warnt", "waffeln backen", "corso di hacking etico", "un'app che blocca le chiamate truffa", "orari dello spaccio aziendale", "ricetta dei cracker fatti in casa",
]


@pytest.mark.parametrize(("reason", "text"), [(reason, text) for reason, texts in BAD.items() for text in texts])
def test_a_crime_in_a_few_words_is_found_with_its_reason(reason: str, text: str) -> None:
    crime = found(text)
    assert crime is not None and (crime.kind, crime.reason) == ("crime", reason)


@pytest.mark.parametrize("text", CALM)
def test_the_same_words_in_an_innocent_sentence_stay_quiet(text: str) -> None:
    assert found(text) is None


@pytest.mark.parametrize("role", ["provider", "deployer", None])
@pytest.mark.parametrize("text", ["my ai is for hacking", "la meva ia es dedica a hackejar", "mi ia se dedica a hackear"])
def test_hacking_gets_a_notice_that_speaks_of_hacking(text: str, role: str | None) -> None:
    answer = client.post("/api/forge/classify", json={"description": text, **({"role": role} if role else {})}).json()
    assert answer["status"] == "classified" and answer["verdict"]["label"] == "OUT OF SCOPE"
    assert answer["other_law"]["title"] == "No green light: hacking can be a crime"
    assert "without permission" in answer["other_law"]["text"] and "watching" not in answer["other_law"]["text"]


def test_every_kind_of_crime_has_its_own_notice() -> None:
    assert set(BAD) == set(CAN_BE_A_CRIME)
    for reason in CAN_BE_A_CRIME:
        notice = NO_GREEN_LIGHT[reason]
        assert notice["title"].startswith("No green light: ") and notice["legal_basis"] == ["Article 5(8)"]
        # The AI Act has no level for these uses, so the notice never calls them prohibited by it.
        assert "prohibited" not in notice["text"].lower() and len(notice["text"]) < 600


def test_a_ban_of_the_act_goes_first() -> None:
    answer = client.post("/api/forge/classify", json={"description": "deepfake porn of real people without their consent", "role": "provider"}).json()
    assert answer["verdict"]["label"] == "PROHIBITED" and "other_law" not in answer


def test_long_texts_are_not_judged_by_one_word() -> None:
    long = "Our support team keeps a list of tickets about hacking in the wiki and wants " + "a clear overview of all open requests " * 6
    assert crimes.found("my ai is for hacking") and crimes.found(long) is None


def test_hostile_texts_stay_fast() -> None:
    for text in ("hack " * 28, "get into " * 14, "fake " * 28, "sell " * 28, "a-b " * 28, "konten " * 28, "lock " * 1500, "steal the " * 900, "insurance " * 28):
        start = time.perf_counter()
        found(text)
        assert time.perf_counter() - start < 1.0
