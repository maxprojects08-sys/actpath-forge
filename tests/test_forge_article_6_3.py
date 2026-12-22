"""'What would take it out of high-risk?': the Article 6(3) guide on a high-risk Annex III result."""

from __future__ import annotations

from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)
CONVERTER = ("We use a vendor AI that converts CVs into a standard format and anonymises them before recruiters read "
             "them; recruiters decide.")


def classify(description: str, role: str, answers: dict | None = None) -> dict:
    response = client.post("/api/forge/classify", json={"description": description, "role": role, "answers": answers or {}})
    assert response.status_code == 200, response.text
    return response.json()


def test_profiling_closes_the_route_and_quotes_the_words() -> None:
    result = classify("We build an AI tool that ranks job applicants and sell it to employers.", "provider")
    guide = result["article_6_3"]
    assert guide["open"] is False and guide["blocked_by"] == "profiling"
    assert guide["tasks"] == []
    assert '"ranks job applicants"' in guide["why_closed"]
    assert "always considered high-risk" in guide["why_closed"]


def test_open_route_lists_the_four_tasks_and_what_using_it_requires() -> None:
    guide = classify(CONVERTER, "deployer")["article_6_3"]
    assert guide["open"] is True
    assert [t["article"] for t in guide["tasks"]] == ["Article 6(3)(a)", "Article 6(3)(b)", "Article 6(3)(c)", "Article 6(3)(d)"]
    assert guide["test"].startswith("3. By derogation from paragraph 2, an AI system referred to in Annex III")
    assert [u["article"] for u in guide["if_used"]] == ["Article 6(4)", "Article 49(2)"]
    assert guide["if_used"][0]["text"].startswith("4. A provider who considers")
    assert "Only the provider" in guide["deployer_note"]
    assert "not a finding that the exception applies" in guide["caveat"]


def test_trying_a_task_gives_the_article_6_3_result_with_its_own_duties() -> None:
    base = classify(CONVERTER, "provider")
    preparatory = next(t for t in base["article_6_3"]["tasks"] if t["article"] == "Article 6(3)(d)")
    after = classify(CONVERTER, "provider", preparatory["change"])
    assert after["verdict"]["label"] == "NOT HIGH-RISK"
    assert "Article 6(3)(d)" in after["verdict"]["legal_basis"]
    assert after["duty_count"] < base["duty_count"]
    assert {"Article 6(4)", "Article 49(2)"} <= {d["article"] for d in after["duties"]}
    assert "article_6_3" not in after


def test_no_guide_outside_annex_iii_high_risk() -> None:
    assert "article_6_3" not in classify("A customer support chatbot that answers questions about our products.", "provider")


SCHEDULER = ("We use an AI scheduling assistant from our calendar provider that finds free slots and books interviews between "
             "candidates and hiring managers. It does not look at CVs or rate anyone.")
PROVIDER_ONLY = {"article_6_4_assessment_record", "article_49_2_exception_registration"}


def test_a_denied_evaluation_leaves_the_route_open() -> None:
    guide = classify("We buy a tool that converts CVs into one common format. It does not score, rank or filter applicants. "
                     "A recruiter reads every CV and decides.", "deployer")["article_6_3"]
    assert guide["open"] is True and guide["blocked_by"] is None
    assert len(guide["tasks"]) == 4


def test_a_deployer_is_never_given_the_two_provider_duties_of_the_exception() -> None:
    result = classify(SCHEDULER, "deployer", {"human_final_decision": True})
    assert result["verdict"]["label"] == "NOT HIGH-RISK"
    assert not PROVIDER_ONLY & set(result["duty_ids"]) and not PROVIDER_ONLY & {d["id"] for d in result["duties"]}
    assert result["duty_count"] == len(result["duty_ids"]) == sum(g["duty_count"] for g in result["deadlines"])
    assert "Ask the provider" in result["verdict"]["why"] and "only the provider can rely on it" in result["verdict"]["why"]
    assert all(g["duty_count"] for g in result["deadlines"])


def test_a_regulated_product_keeps_its_high_risk_headline_next_to_the_exception() -> None:
    result = classify("We use an AI assistant for hiring: it books interview slots with job applicants for our medical device "
                      "factory. It does not score anyone. A human makes the final decision.", "deployer")
    assert result["verdict"]["label"] == "HIGH-RISK"
    assert "Article 6(1)" in result["verdict"]["plain_label"] and "Article 6(3)" not in result["verdict"]["plain_label"]
    assert not PROVIDER_ONLY & set(result["duty_ids"])


def test_the_provider_keeps_both_duties_of_the_exception() -> None:
    result = classify(SCHEDULER, "provider", {"human_final_decision": True})
    assert result["verdict"]["label"] == "NOT HIGH-RISK" and PROVIDER_ONLY <= set(result["duty_ids"])
