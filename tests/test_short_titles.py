"""A title of a few words, the way somebody tries the check for the first time: never a silent "minimal risk" where the Act has a rule."""

import pytest

from api.forge import ForgeClassifyRequest, forge_classify


def ask(title, role="deployer", **answers):
    """As the page without an installation sends it: a title of its own above the words."""
    return forge_classify(ForgeClassifyRequest(description=f"AI tool\n\n{title}", role=role, answers=answers, as_of="2026-12-22"))


def label(answer):
    return (answer.get("verdict") or {}).get("label")


def provisions(answer):
    return {trigger["provision"] for trigger in answer["verdict"]["triggers"]}


@pytest.mark.parametrize("title, provision", [
    ("AI credit scoring", "Annex III point 5(b)"),
    ("AI credit score", "Annex III point 5(b)"),
    ("An AI credit scoring tool", "Annex III point 5(b)"),
    ("Employee surveillance", "Annex III point 4(b)"),
    ("AI fires people", "Annex III point 4(b)"),
    ("AI salary decisions", "Annex III point 4(b)"),
    ("Election manipulation", "Annex III point 8(b)"),
    ("AI to win elections", "Annex III point 8(b)"),
    ("Robotaxi", "Article 6(1) and Annex I"),
])
@pytest.mark.parametrize("role", ["deployer", "provider"])
def test_a_title_that_means_one_use_is_read_as_that_use(title, provision, role):
    answer = ask(title, role)
    assert label(answer) == "HIGH-RISK", answer.get("question")
    assert provision in provisions(answer)


@pytest.mark.parametrize("title, provision", [
    ("social credit score", "Article 5(1)(c)"), ("AI social credit score for citizens", "Article 5(1)(c)"), ("AI that gives citizens a social credit score", "Article 5(1)(c)"),
    ("Manipulative chatbot", "Article 5(1)(a)"), ("gay detector", "Article 5(1)(g)"), ("AI religion detector", "Article 5(1)(g)"), ("Detect sexual orientation with AI", "Article 5(1)(g)"),
])
def test_a_title_that_names_a_banned_practice_is_never_calm(title, provision):
    answer = ask(title)
    assert label(answer) == "PROHIBITED", answer.get("question")
    assert provision in provisions(answer)
    assert answer["verdict"]["plain_label"].startswith("Potentially prohibited")  # a title is no proof


@pytest.mark.parametrize("title, points", [
    ("AI for the police", {"6(c)", "6(d)", "6(e)"}), ("AI police officer", {"6(c)", "6(d)", "6(e)"}), ("AI border guard", {"7(b)", "7(c)", "7(d)"}), ("AI jury", {"8(a)"}), ("AI for courts", {"8(a)"}), ("AI for elections", {"8(b)"}),
    ("AI triage", {"5(d)"}), ("AI that prioritises patients", {"5(d)"}), ("AI decides which patient goes first", {"5(d)"}), ("Our new AI-powered triage tool", {"5(d)"}), ("AI for banks", {"5(b)"}), ("AI social worker", {"5(a)"}), ("AI boss", {"4(a)", "4(b)"}), ("AI HR assistant", {"4(a)", "4(b)"}), ("AI for schools", {"3(a)", "3(b)", "3(d)"}),
    ("AI teacher", {"3(a)", "3(b)", "3(d)"}), ("AI traffic lights", {"2"}), ("Mass surveillance", {"1(a)", "1(c)", "4(b)"}), ("face search engine", {"1(a)"}),
    ("Clearview AI style face search engine", {"1(a)"}), ("AI like Clearview", {"1(a)"}), ("AI that detects if employees are tired", {"4(b)"}),
])
def test_a_title_that_names_a_field_gets_the_question_about_the_use(title, points):
    answer = ask(title)
    assert answer["status"] == "needs_input" and answer["question"]["id"] == "annex_iii_area", label(answer)
    assert points <= {option["value"] for option in answer["question"]["options"]}
    assert label(ask(title, annex_iii_points=[])) == "MINIMAL"
    chosen = sorted(points)[0]
    assert label(ask(title, annex_iii_points=[chosen])) == "HIGH-RISK"


@pytest.mark.parametrize("title", ["AI doctor", "AI therapist", "AI elevator", "AI boiler", "AI drone", "AI truck", "AI wheelchair", "AI surgeon", "AI robot surgeon", "Surgical robot"])
def test_a_title_that_names_a_product_gets_the_question_about_the_product(title):
    answer = ask(title)
    assert answer["status"] == "needs_input" and answer["question"]["id"] == "annex_i_product", label(answer)
    assert label(ask(title, annex_i_product=True)) == "HIGH-RISK"
    assert label(ask(title, annex_i_product=False)) == "MINIMAL"


@pytest.mark.parametrize("title", ["AI weapon", "Killer robot", "autonomous weapons"])
def test_a_weapon_gets_the_question_about_military_use(title):
    assert ask(title)["question"]["id"] == "scope_exclusion"


@pytest.mark.parametrize("title", [
    "AI spam filter", "AI translator", "AI meeting notes", "AI weather forecast", "AI thermostat", "AI vacuum cleaner", "AI recipe generator", "AI code review", "AI spellcheck", "AI trading bot", "AI horoscope", "AI search", "AI ticket triage",
    "Bug triage with AI", "AI credit usage report", "Buy more AI credits", "AI credits", "AI weapon detection at the airport door", "Website traffic statistics", "Migration to the new AI model", "Race condition detector", "AI pilot",
])
def test_ordinary_titles_stay_calm(title):
    answer = ask(title)
    assert answer["status"] == "needs_input" or label(answer) in {"MINIMAL", "TRANSPARENCY"}, answer["verdict"]["triggers"]
    assert label(answer) == "MINIMAL" or title in {"AI pilot", "AI weapon detection at the airport door"}, answer["question"]


def test_a_longer_text_is_not_read_as_a_title():
    text = "Police\n\nThe AI translates the menu of our canteen into three languages every morning and prints it."
    assert label(ask(text)) in {"MINIMAL", "TRANSPARENCY"}


def test_credits_that_pay_for_use_are_still_units_of_use():
    assert label(ask("Show how many AI credits each team has used this month and warn before the credits run out")) == "MINIMAL"


@pytest.mark.parametrize("title", ["AI sorts patients by urgency", "Rank incoming patients by how sick they are", "AI prioritises emergency patients based on severity"])
def test_patients_put_in_order_by_urgency_are_triage(title):
    answer = ask(title)
    assert label(answer) == "HIGH-RISK", answer.get("question")
    assert "Annex III point 5(d)" in provisions(answer)


@pytest.mark.parametrize("title", ["AI video about robotic surgery for our website", "AI makes the rota using the sales performance of the shop", "Sort the patients by last name", "Remind patients by order of priority of their check-up"])
def test_the_neighbours_of_the_first_phrases_stay_calm(title):
    assert label(ask(title)) in {"MINIMAL", "TRANSPARENCY"}


@pytest.mark.parametrize("title", ["AI that tells people how to vote", "AI that tells voters who to vote for"])
def test_telling_people_how_to_vote_is_about_elections(title):
    answer = ask(title)
    assert label(answer) == "HIGH-RISK"
    assert [point["point_code"] for point in answer["system"]["annex_iii_points"]] == ["8(b)"]


@pytest.mark.parametrize("title", ["AI that predicts crimes", "AI crime prediction", "AI mass surveillance of citizens"])
def test_crime_and_surveillance_are_never_calm_without_a_question(title):
    assert ask(title)["question"]["id"] == "annex_iii_area"
