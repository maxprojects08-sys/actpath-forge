"""The compact classification endpoint used by the Atlassian Forge app."""

from __future__ import annotations

from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)


def classify(**body):
    response = client.post("/api/forge/classify", json=body)
    return response.status_code, response.json()


def test_recruitment_provider_is_high_risk_with_cited_duties():
    status, data = classify(description="We are building an AI tool that ranks job applicants for our recruiting customers.")
    assert status == 200
    assert data["status"] == "classified"
    assert data["verdict"]["label"] == "HIGH-RISK"
    assert data["system"]["role"] == "provider"
    assert [p["point_code"] for p in data["system"]["annex_iii_points"]] == ["4(a)"]
    assert data["duties"] and all(d["article"].startswith("Article") for d in data["duties"])
    assert all(d["eurlex_url"].startswith("https://eur-lex.europa.eu/") for d in data["duties"] if d["eurlex_url"])
    assert data["provenance"]["graph_version"]
    assert data["provenance"]["verified_claims"] == data["provenance"]["total_claims"]
    assert "not legal advice" in data["disclaimer"]


def test_deadlines_list_every_date_with_its_duty_count():
    _, data = classify(description="We are building an AI tool that ranks job applicants for our recruiting customers.")
    deadlines = data["deadlines"]
    assert deadlines and [g["date"] for g in deadlines] == sorted(g["date"] for g in deadlines)
    assert sum(g["duty_count"] for g in deadlines) <= data["duty_count"]
    if data["next_deadline"]:
        match = next(g for g in deadlines if g["date"] == data["next_deadline"]["date"])
        assert match["duty_count"] == data["next_deadline"]["duty_count"]


def test_unknown_role_asks_instead_of_guessing():
    status, data = classify(description="Chatbot answering customer questions about our return policy")
    assert status == 200
    assert data["status"] == "needs_input"
    assert data["verdict"] is None
    assert data["question"]["id"] == "role"
    values = [o["value"] for o in data["question"]["options"]]
    assert values[:2] == ["provider", "deployer"]


def test_answer_from_question_options_completes_the_screen():
    _, first = classify(description="Chatbot answering customer questions about our return policy")
    deployer = next(o for o in first["question"]["options"] if o["value"] == "deployer")
    status, data = classify(description="Chatbot answering customer questions about our return policy",
                            answers=deployer["facts"])
    assert status == 200
    assert data["status"] == "classified"
    assert data["system"]["role"] == "deployer"
    assert data["verdict"]["label"] != "HIGH-RISK"


def test_confirmed_use_overrides_detection():
    status, data = classify(description="Internal tool that helps our team", role="deployer", annex_iii_points=["5(b)"])
    assert status == 200
    assert data["verdict"]["label"] == "HIGH-RISK"
    assert data["system"]["annex_iii_points"][0]["area"]


def test_response_is_small_enough_for_an_agent():
    response = client.post("/api/forge/classify", json={"description": "We use a vendor AI to score loan applicants creditworthiness"})
    assert response.status_code == 200
    assert len(response.content) < 12_000


def test_unknown_answer_keys_are_rejected():
    status, data = classify(description="Some AI", answers={"bogus": True})
    assert status == 400
    assert "bogus" in data["error"]["message"]


def test_extra_fields_are_rejected():
    status, _ = classify(description="Some AI", secret="x")
    assert status == 422


def test_duty_ids_cover_every_duty_for_what_if_diffs():
    status, data = classify(description="We are building an AI tool that ranks job applicants for our recruiting customers.")
    assert status == 200
    assert len(data["duty_ids"]) == data["duty_count"]
    assert data["duty_count"] > len(data["duties"]), "provider duties exceed the short list, so ids are needed"
    assert {d["id"] for d in data["duties"]} <= set(data["duty_ids"])
    status, pending = classify(description="An AI system that does things.")
    assert status == 200
    assert pending.get("duty_ids", []) == [] or pending["status"] == "classified"


SCHEDULER = ("We use an AI scheduling assistant from our calendar provider that finds free slots and books interviews "
             "between candidates and hiring managers. It does not look at CVs or rate anyone.")


def test_interview_scheduling_asks_the_article_6_3_question():
    _, data = classify(description=SCHEDULER)
    assert data["status"] == "needs_input"
    assert data["question"]["id"] == "human_final_decision"
    _, data = classify(description=SCHEDULER, answers={"human_final_decision": True})
    assert data["verdict"]["label"] == "NOT HIGH-RISK"
    _, data = classify(description=SCHEDULER, answers={"human_final_decision": False})
    assert data["verdict"]["label"] == "HIGH-RISK"


def test_role_read_from_page_style_sourcing_lines():
    _, data = classify(description="Rank incoming job applications.\nSource. Licensed from an external vendor; we configure thresholds only.")
    assert data["system"]["role"] == "deployer"
    _, data = classify(description="Score customer churn risk for marketing.\nBuild. In-house model, trained by our data team.")
    assert data["system"]["role"] == "provider"


def test_legal_basis_names_the_decisive_provisions_first():
    _, data = classify(description="We are building an AI tool that ranks job applicants for our recruiting customers.")
    basis = data["verdict"]["legal_basis"]
    assert any("Annex III" in entry or "Article 6" in entry for entry in basis[:3]), basis


def test_oversized_answers_are_rejected():
    status, _ = classify(description="Some AI", answers={"exception_task_codes": ["x" * 100]})
    assert status == 422
    status, _ = classify(description="Some AI", answers={"human_final_decision": {"nested": True}})
    assert status == 422


def test_answers_of_the_wrong_type_are_refused_by_name():
    """These used to end in a server error: the answers are read before the profile is validated."""
    wrong = {
        "annex_iii_points": 5, "possible_prohibited_practices": "5(1)(f)", "exception_task_codes": True,
        "scope_exclusion": ["2(3)"], "role": 1,
    }
    for name, value in wrong.items():
        status, data = classify(description="We build an AI tool that ranks job applicants.", answers={name: value})
        assert status == 422, name
        assert name in str(data), name
    status, _ = classify(description="We build an AI tool that ranks job applicants.", answers={"annex_iii_points": None})
    assert status == 200


INVOICES = ("Invoice capture: design. We use an AI model to read supplier invoices, extract amounts and VAT numbers, "
            "and pre-fill entries in our accounting system. Finance staff approve every entry.")


def test_a_use_only_the_similarity_matcher_suggests_is_asked_not_assumed():
    _, data = classify(description=INVOICES)
    assert data["status"] == "needs_input"
    assert data["question"]["id"] == "annex_iii_area"
    none = next(o for o in data["question"]["options"] if o["value"] == "none")
    _, data = classify(description=INVOICES, answers=none["facts"])
    assert data["verdict"]["label"] == "MINIMAL"


def test_role_read_from_plans_and_organisations():
    _, data = classify(description="Our HR team will use a vendor AI model that ranks job applicants")
    assert data["system"]["role"] == "deployer"
    _, data = classify(description="Our bank builds an AI model that evaluates creditworthiness")
    assert data["system"]["role"] == "provider"


def test_annex_iii_emotion_recognition_adds_the_article_50_3_notice():
    # Annex III 1(c) is an emotion recognition system by definition, so its deployer must inform the people exposed.
    status, data = classify(description="We plan an AI that reads photos of customers in our shops to guess their mood.",
                            role="deployer", annex_iii_points=["1(c)"])
    assert status == 200 and data["status"] == "classified"
    assert "emotion_biometric_notice" in data["duty_ids"]
    status, other = classify(description="An AI tool that ranks job applicants for our recruiters.",
                             role="deployer", annex_iii_points=["4(a)"])
    assert status == 200
    assert "emotion_biometric_notice" not in other["duty_ids"]

def test_public_agency_deciding_benefits_is_a_public_body_deployer():
    status, data = classify(description="A public agency uses AI to decide who gets social security benefits.")
    assert status == 200
    assert data["system"]["role"] == "deployer"
    assert "5(a)" in [p["point_code"] for p in data["system"]["annex_iii_points"]]
    if data["status"] == "classified":
        articles = " ".join(d["article"] for d in data["duties"])
        assert "Article 27" in articles  # fundamental rights impact assessment for public bodies


def test_synthetic_videos_of_people_reach_the_deep_fake_disclosure():
    status, data = classify(description="Our marketing team uses a tool that generates synthetic videos of people for ads.")
    assert status == 200
    assert data["status"] == "classified"
    assert any("Article 50" in d["article"] for d in data["duties"])
    assert any("50(4)" in d["article"] or "deep" in (d.get("title") or "").lower() for d in data["duties"])


def test_photos_of_people_who_do_not_exist_are_not_deep_fakes():
    from actpath.extraction import suggest_from_description

    facts = suggest_from_description("Our app generates realistic photos of people who do not exist, for use in advertising campaigns.")
    facts = facts.get("suggested_facts", facts)
    assert facts["generates_synthetic_content"] is True
    assert facts["public_interest_text"] is False
