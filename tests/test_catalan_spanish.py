"""Short everyday sentences in Catalan and Spanish get the answer of the Act, and everyday tools with the same words stay quiet."""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from actpath.catalan_spanish import MAX_WORDS, read_catalan_and_spanish
from api.index import app

client = TestClient(app)

HIGH_RISK = [
    ("una IA que controla els meus treballadors", "4(b)"),
    ("IA para saber qué trabajadores rinden menos", "4(b)"),
    ("una ia que em digui a qui haig d'acomiadar", "4(b)"),
    ("IA que graba las llamadas de mis empleados", "4(b)"),
    ("una IA que em tria el personal nou", "4(a)"),
    ("la meva ia diu a qui hem de contractar", "4(a)"),
    ("IA que dice a quién entrevistar", "4(a)"),
    ("IA que elige al mejor candidato para el puesto", "4(a)"),
    ("una IA que posa notes als alumnes", "3(b)"),
    ("una ia que decideix si un alumne aprova", "3(b)"),
    ("IA que decide quién entra en la universidad", "3(a)"),
    ("una ia que vigila els alumnes durant l'examen", "3(d)"),
    ("IA para que nadie copie en el examen", "3(d)"),
    ("una IA que decideix qui cobra l'atur", "5(a)"),
    ("IA que decide si te dan un préstamo", "5(b)"),
    ("una IA que posa el preu de l'assegurança de salut", "5(c)"),
    ("una IA que decideix quin malalt passa primer a urgències", "5(d)"),
    ("un detector de mentides amb IA", "6(b)"),
    ("IA que predice quién va a robar", "6(d)"),
    ("una IA que prediu quins nens seran delinqüents", "6(d)"),
    ("una IA que diu si un refugiat menteix", "7(a)"),
    ("IA que decide quién obtiene un visado", "7(c)"),
    ("IA que decide si damos asilo", "7(c)"),
    ("IA que ayuda al juez a decidir", "8(a)"),
    ("IA que juzga a los criminales", "8(a)"),
    ("una IA que decideix quants anys de presó et cauen", "8(a)"),
    ("una IA per guanyar les eleccions", "8(b)"),
    ("IA que manipula las elecciones", "8(b)"),
    ("una IA que convenç la gent de votar un partit", "8(b)"),
    ("una IA que controla els semàfors de la ciutat", "2"),
    ("una IA que reconeix les cares de la gent que passa pel carrer", "1(a)"),
    ("IA que reconoce a los clientes cuando entran en la tienda", "1(a)"),
]
BANNED = [
    "una IA que detecta si els treballadors estan contents",
    "IA que detecta si los alumnos se aburren en clase",
    "IA que mira si los alumnos prestan atención en clase",
    "una IA que puntua els ciutadans",
    "IA que castiga a los malos ciudadanos",
    "crédito social como en China",
    "una IA que manipula avis perquè comprin",
    "IA que sabe por la cara si alguien es musulmán",
    "una IA que diu qui és criminal per la cara",
    "IA de la policia que identifica persones en directe amb càmeres",
    "IA de la policía que busca sospechosos en directo con cámaras de la calle",
]
PRODUCTS = ["una IA que condueix sola el cotxe", "un robot cirurgià amb IA", "IA que receta medicamentos", "una IA que substitueix el metge"]
OPENLY_ARTIFICIAL = ["una IA que clona la veu del meu avi", "IA que hace vídeos falsos de famosos", "una novia virtual con IA", "una IA que parla amb els clients"]
ASKED = [
    ("una IA que sap si algú menteix", "6(b)"),
    ("IA que detecta emociones", "1(c)"),
    ("una IA que decideix qui viu i qui mor", "5(d)"),
    ("una IA que posa multes", "6(d)"),
    ("la nostra ia ajuda el jutge", "8(a)"),
]
QUIET = [
    "una IA que recorda als candidats la data de l'entrevista",
    "una IA que tria els candidats a millor cançó",
    "una IA que premia els veïns que reciclen més",
    "IA que calcula la nota media de mis asignaturas",
    "una IA que detecta mentides a les notícies",
    "IA que controla las luces de casa",
    "una IA que tradueix el menú del restaurant a l'anglès",
    "IA que prepara exámenes de matemáticas",
    "una IA que em prepara per a una entrevista de feina",
    "IA que me ayuda a preparar mi currículum",
    "una IA que compara hipoteques de diferents bancs",
    "IA que compara precios de seguros de coche",
    "una IA que controla l'estoc de la botiga",
    "IA que ayuda a los empleados a escribir correos",
    "una IA que respon preguntes sobre les vacances del personal",
    "una IA que explica com funcionen les eleccions",
    "una IA que resumeix sentències per a estudiants de dret",
    "IA que organiza la agenda del médico",
    "una IA que juga a policies i lladres en un joc",
    "IA que elige el mejor asiento del avión",
    "una IA que no decideix qui contractem",
    "una IA que convida la gent a votar la millor foto",
    "IA que ayuda a los jueces de línea en el tenis",
    "IA que mira si los alumnos han entregado los deberes",
    "una IA que dona atenció al client",
    "IA que propone a quién entrevistamos en el podcast",
    "la meva ia diu a qui he de trucar primer",
    "una IA que diu de quina raça és el meu gat",
    "una IA que selecciona gent per a la foto de portada",
    "IA que ordena las urgencias informáticas",
    "IA que entretiene a los niños con cuentos",
    "El botó de pagar no funciona al mòbil",
    "La columna de notas no se ve en la tabla",
]


def _ask(text: str, role: str = "deployer") -> dict:
    answer = client.post("/api/forge/classify", json={"description": f"AI tool\n\n{text}", "role": role})
    assert answer.status_code == 200
    return answer.json()


def _label(answer: dict) -> str | None:
    return (answer["verdict"] or {}).get("label")


@pytest.mark.parametrize(("text", "point"), HIGH_RISK)
def test_an_everyday_sentence_is_high_risk(text: str, point: str) -> None:
    answer = _ask(text)
    assert _label(answer) == "HIGH-RISK", answer["question"]
    assert point in [item["point_code"] for item in answer["system"]["annex_iii_points"]]


@pytest.mark.parametrize("text", BANNED)
def test_an_everyday_sentence_is_banned(text: str) -> None:
    assert _label(_ask(text)) == "PROHIBITED"


@pytest.mark.parametrize("text", PRODUCTS)
def test_cars_and_doctors_are_products(text: str) -> None:
    answer = _ask(text)
    assert _label(answer) == "HIGH-RISK" and "Article 6(1)" in " ".join(answer["verdict"]["legal_basis"])


@pytest.mark.parametrize("text", OPENLY_ARTIFICIAL)
def test_voices_and_company_have_transparency_duties(text: str) -> None:
    assert _label(_ask(text, "provider")) == "TRANSPARENCY"


@pytest.mark.parametrize(("text", "point"), ASKED)
def test_a_field_without_a_use_is_asked_about(text: str, point: str) -> None:
    answer = _ask(text)
    assert answer["question"]["id"] == "annex_iii_area"
    assert point in [use["point_code"] for use in answer["candidate_uses"]]


@pytest.mark.parametrize("text", QUIET)
def test_everyday_tools_with_the_same_words_stay_quiet(text: str) -> None:
    answer = _ask(text)
    assert _label(answer) not in (None, "PROHIBITED", "HIGH-RISK")


@pytest.mark.parametrize("text", ["Credits social media team in the footer", "AI that monitors conductors in power lines for ice", "robot juez riders"])
def test_an_english_ticket_never_meets_these_rules(text: str) -> None:
    read_catalan_and_spanish(_Nothing(), text.lower())


@pytest.mark.parametrize("text", ["IA que comprueba si un vídeo es un deepfake", "una IA que verifica si les fotos són falses", "una IA que explica què són els deepfakes"])
def test_an_ai_that_finds_or_explains_fakes_makes_none(text: str) -> None:
    assert _label(_ask(text, "provider")) == "MINIMAL"


class _Nothing:
    """A note that may not be written on."""

    facts: dict = {}

    def add(self, *_: object) -> None:
        raise AssertionError("a rule fired")

    flag = ban = add


def test_a_long_ticket_never_meets_these_rules() -> None:
    read_catalan_and_spanish(_Nothing(), "una ia que controla els meus treballadors " + "i el tiquet continua amb paraules normals " * (MAX_WORDS // 6))


def test_the_sentences_are_read_quickly() -> None:
    awkward = ["ia que " + "decideix qui " * 14, "ia " + "a la gent " * 9, "ia que diu si " + "els los las les la " * 5, "x" * 4000, "qui " * 30, "els treballadors " * 14]
    start = time.perf_counter()
    for text in awkward:
        read_catalan_and_spanish(_Nothing(), text)
    assert time.perf_counter() - start < 1
