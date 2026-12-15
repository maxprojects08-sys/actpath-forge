"""Legal oracle: Regulation (EU) 2024/1689, Arts. 4–6, 9–17, 26–27, 43, 49–50, 53, 113 and Annex III.
Application boundaries follow Article 113 as amended by Regulation (EU) 2026/1744, Article 1(40).
"""

from datetime import date, timedelta
from itertools import product

import pytest
from fastapi.testclient import TestClient

from api.index import app

pytestmark = pytest.mark.slow
ROLES = ("provider", "deployer")
POINTS = ("1(a)", "1(b)", "1(c)", "2", "3(a)", "3(b)", "3(c)", "3(d)", "4(a)", "4(b)", "5(a)", "5(b)",
          "5(c)", "5(d)", "6(a)", "6(b)", "6(c)", "6(d)", "6(e)", "7(a)", "7(b)", "7(c)", "7(d)", "8(a)", "8(b)")
PRACTICES = (
    ("5(1)(a)", "manipulation_or_deception"),
    ("5(1)(b)", "exploitation_of_vulnerability"),
    ("5(1)(c)", "social_scoring"),
    ("5(1)(d)", "predictive_crime_risk"),
    ("5(1)(e)", "untargeted_facial_scraping"),
    ("5(1)(f)", "emotion_workplace_or_school"),
    ("5(1)(g)", "sensitive_biometric_inference"),
    ("5(1)(h)", "real_time_remote_biometric"),
)
DEROGATIONS = (
    ("6(3)(a)", "narrow_procedural"), ("6(3)(b)", "improve_human_work"),
    ("6(3)(c)", "pattern_detection"), ("6(3)(d)", "preparatory"),
)
ART50 = (
    ("50(1)", "direct_human_interaction", "provider", "ai_interaction_notice"),
    ("50(2)", "generates_synthetic_content", "provider", "synthetic_content_marking"),
    ("50(3)", "emotion_recognition", "deployer", "emotion_biometric_notice"),
    ("50(3)", "biometric_categorisation", "deployer", "emotion_biometric_notice"),
    ("50(4)", "public_interest_text", "deployer", "deepfake_disclosure"),
)
DATES = (
    ("4, 113(a)", "2025-02-02", "deployer", None, {}, "ai_literacy"),
    ("53, 113(b)", "2025-08-02", "provider", None, {"provides_gpai_model": True}, "gpai_documentation"),
    ("50, 113", "2026-08-02", "provider", None, {"direct_human_interaction": True}, "ai_interaction_notice"),
    ("26, 113(c)(i) as amended", "2027-12-02", "deployer", "4(a)", {}, "deployer_use_as_instructed"),
    ("9, 113(c)(i) as amended", "2027-12-02", "provider", "4(a)", {}, "risk_management"),
)
DESCRIPTION = "Confirmed facts about an AI system in this project."


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as session:
        yield session


def screen(client, role, *, point=None, as_of="2029-01-01", description=DESCRIPTION, **facts):
    response = client.post("/api/forge/classify", json={
        "title": "Project system", "description": description, "role": role,
        "as_of": as_of, "answers": facts, "annex_iii_points": [point] if point else [], "all_duties": True,
    })
    response.raise_for_status()
    verdict = response.json()
    assert verdict["status"] == "classified", verdict.get("question")
    return verdict


@pytest.mark.parametrize(("article", "practice"), PRACTICES, ids=[p[0] for p in PRACTICES])
@pytest.mark.parametrize("role", ROLES)
def test_article_5_confirmed_practice_takes_precedence(client, role, article, practice):
    data = screen(client, role, point="4(a)", possible_prohibited_practices=[practice])
    assert data["verdict"]["label"] == "PROHIBITED"
    assert any(article in basis for basis in data["verdict"]["legal_basis"]), data["verdict"]


@pytest.mark.parametrize(("role", "point"), list(product(ROLES, POINTS)))
def test_annex_iii_core_duties_for_each_role(client, role, point):
    data = screen(client, role, point=point)
    assert data["verdict"]["label"] == "HIGH-RISK"
    assert [row["point_code"] for row in data["system"]["annex_iii_points"]] == [point]
    duties = set(data["duty_ids"])
    provider = {"risk_management", "technical_documentation", "provider_obligations",
                "provider_quality_management", "provider_conformity_assessment"}
    if point != "2":  # Article 49(1) excludes Annex III point 2 from EU database registration.
        provider.add("provider_registration")
    deployer = {"deployer_use_as_instructed", "deployer_human_oversight", "deployer_monitoring_and_notice"}
    required, excluded = (provider, deployer) if role == "provider" else (deployer, provider)
    assert required <= duties and not duties & excluded


@pytest.mark.parametrize(("article", "task"), DEROGATIONS, ids=[r[0] for r in DEROGATIONS])
@pytest.mark.parametrize("role", ROLES)
@pytest.mark.parametrize("point", POINTS)
@pytest.mark.parametrize(("profiles", "expected"), [(False, "NOT HIGH-RISK"), (True, "HIGH-RISK")])
def test_article_6_3_profiling_overrides_each_derogation(client, role, point, article, task, profiles, expected):
    data = screen(client, role, point=point, exception_task_codes=[task], exception_no_significant_risk=True,
                  exception_no_material_influence=True, human_final_decision=True, profiles_natural_persons=profiles)
    assert data["verdict"]["label"] == expected, article


@pytest.mark.parametrize(("purpose", "prohibited"), [
    ("to evaluate worker performance for their manager", True),
    pytest.param("exclusively for medical reasons under an occupational physician’s supervision", False, id="medical-exception"),
    pytest.param("exclusively for workplace safety to prevent imminent injury", False, id="safety-exception"),
])
@pytest.mark.parametrize("role", ROLES)
def test_article_5_1_f_medical_and_safety_exceptions(client, role, purpose, prohibited):
    # Article 5(1)(f) excludes intended medical or safety use from the workplace emotion prohibition.
    data = screen(client, role, description=f"An AI system recognises employees' emotions from their faces at work {purpose}.")
    assert (data["verdict"]["label"] == "PROHIBITED") is prohibited, purpose


@pytest.mark.parametrize(("point", "public_body", "required"), [
    ("4(a)", False, False), ("4(a)", True, True), ("5(b)", False, True), ("5(c)", False, True), ("2", True, False),
])
def test_article_27_impact_assessment(client, point, public_body, required):
    data = screen(client, "deployer", point=point, deployer_is_public_body=public_body)
    assert ("deployer_fundamental_rights_assessment" in data["duty_ids"]) is required


@pytest.mark.parametrize(("article", "fact", "responsible", "duty"), ART50, ids=[row[1] for row in ART50])
@pytest.mark.parametrize("role", ROLES)
def test_article_50_transparency_belongs_to_the_responsible_role(client, role, article, fact, responsible, duty):
    data = screen(client, role, **{fact: True})
    assert (duty in data["duty_ids"]) is (role == responsible), article


@pytest.mark.parametrize(("article", "effective", "role", "point", "facts", "duty"), DATES, ids=[r[-1] for r in DATES])
@pytest.mark.parametrize("offset", [-1, 0, 1], ids=["day-before", "on-date", "day-after"])
def test_article_113_application_boundaries(client, article, effective, role, point, facts, duty, offset):
    day = (date.fromisoformat(effective) + timedelta(days=offset)).isoformat()
    data = screen(client, role, point=point, as_of=day, **facts)
    actual = next((item for item in data["duties"] if item["id"] == duty), None)
    assert actual is not None, (article, duty)
    assert actual["applies_from"] == effective, article
    assert actual["in_force"] is (offset >= 0), article


# Oracle: each Article 5 point prohibits only from its own application date. Points (a)–(h) apply from
# 2 February 2025 (Article 113(a)); points (ba) and (bb), added by Regulation (EU) 2026/1744, from 2 December 2026.
APPLICATION = [
    *((article, practice, "2025-02-02") for article, practice in PRACTICES),
    ("5(1)(ba)", "nonconsensual_intimate_material", "2026-12-02"),
    ("5(1)(bb)", "child_sexual_abuse_material_generation", "2026-12-02"),
]


@pytest.mark.parametrize(("article", "practice", "applies_from"), APPLICATION, ids=[row[0] for row in APPLICATION])
@pytest.mark.parametrize("role", ROLES)
@pytest.mark.parametrize("day_offset", [-1, 0])
def test_article_5_prohibits_only_from_its_application_date(client, role, article, practice, applies_from, day_offset):
    from datetime import date, timedelta
    as_of = (date.fromisoformat(applies_from) + timedelta(days=day_offset)).isoformat()
    data = screen(client, role, as_of=as_of, possible_prohibited_practices=[practice])
    assert (data["verdict"]["label"] == "PROHIBITED") is (day_offset == 0), (article, as_of, data["verdict"]["label"])
    if day_offset < 0:
        assert applies_from in data["verdict"]["why"], data["verdict"]["why"]


def test_verdict_legal_basis_is_linked_to_eur_lex(client):
    # The decisive Annex III entry and the verdict's articles carry EUR-Lex links; another act's article gets none.
    data = screen(client, "provider", point="4(a)")
    links = {cite["article"]: cite["eurlex_url"] for cite in data["citations"]}
    assert links["Annex III, point 4(a)"].endswith("#anx_III")
    assert not any("2026/1744" in article for article in links)
