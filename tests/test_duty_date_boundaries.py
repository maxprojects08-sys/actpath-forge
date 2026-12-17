"""Both engines, each side of the canonical ApplicationDate nodes.

Legal oracle: Regulation (EU) 2024/1689, Arts 4–6, 9, 16, 26, 50, 53, 111 and 113;
Regulation (EU) 2026/1744, Arts 1(5), 1(7), 1(39)(b), 1(40) and 4. Each node
cites its EUR-Lex source. Expectations below are independent of engine output.
"""

from datetime import date, timedelta
import json

import pytest

from actpath.audit import run_audit
from actpath.audit_types import AuditProfile
from actpath.eval.reference_rules import duties, evaluate
from scripts.build_graph import DEFAULT_SOURCE

pytestmark = [
    pytest.mark.slow,
    pytest.mark.parametrize("role", ["provider", "deployer"]),
    pytest.mark.parametrize("offset", [-1, 0], ids=["day-before", "on-date"]),
]
DAY = timedelta(days=1)


@pytest.fixture(scope="module")
def legal_nodes():
    # The fast suite deselects these tests; don't load the full graph at collection.
    graph = json.loads(DEFAULT_SOURCE.read_text(encoding="utf-8"))
    labels = {"LegalVersion", "ApplicationDate", "ProhibitedPractice"}
    return {n["id"]: n for n in graph["nodes"] if n["label"] in labels}


def effective(nodes, node_id):
    node = nodes[node_id]
    assert node["label"] == "ApplicationDate" and "eur-lex.europa.eu" in node["source"], node_id
    assert node["date"] == node["effective_date"], node_id
    return date.fromisoformat(node["date"])


def profile_for(role, day, *, known=None, **facts):
    return AuditProfile(
        "Boundary review", "An AI application screened from confirmed facts.", "Check the duty schedule.",
        role=role, as_of_date=day.isoformat(), as_known_on=(known or day).isoformat(), **facts,
    )


# Article 113: provider and deployer duties are distinct. A downstream GPAI user
# is not a model provider unless it actually supplies a model (Article 53).
HIGH_RISK = (("risk_management", "provider_obligations"),  # Articles 9 and 16
             ("deployer_use_as_instructed", "deployer_human_oversight"))  # Article 26(1)–(2)
GROUPS = (
    ("date_article4", {}, ("ai_literacy",), ("ai_literacy",)),  # Articles 4, 113(a)
    ("date_gpai_application", {"uses_gpai_model": True}, ("gpai_documentation",), ()),  # Arts 53, 113(b)
    ("date_article50", {"direct_human_interaction": True, "generates_synthetic_content": True,
                        "biometric_categorisation": True, "public_interest_text": True},
     ("ai_interaction_notice", "synthetic_content_marking"),  # Article 50(1)–(2)
     ("emotion_biometric_notice", "deepfake_disclosure")),  # Article 50(3)–(4)
    ("date_annex_iii", {"annex_iii_points": ("4(a)",)}, *HIGH_RISK),  # Articles 6(2), 113(c)(i)
    ("date_annex_i", {"annex_i_product": True}, *HIGH_RISK),  # Articles 6(1), 113(c)(ii)
    # Original Article 113, second paragraph (Annex III) and third paragraph (c) (Annex I).
    ("date_annex_iii_original", {"annex_iii_points": ("4(a)",)}, *HIGH_RISK),
    ("date_annex_i_original", {"annex_i_product": True}, *HIGH_RISK),
)


def check_duties(database, profile, expected, excluded, applies_from):
    day = date.fromisoformat(profile.as_of_date)
    active = day >= applies_from
    result = run_audit(profile, database)
    graph = {item["obligation_id"]: item for item in [*result.obligations, *result.transparency_obligations]}
    reference = {item.id: item for item in duties(profile, DEFAULT_SOURCE)}
    assert not excluded.intersection(graph)
    assert not excluded.intersection(reference)
    for duty in expected:
        assert graph[duty]["applies_from"] == reference[duty].applies_from == applies_from.isoformat()
        assert graph[duty]["applicability_status"] == ("in force" if active else "not yet applicable")
        assert reference[duty].active_on(day) is active
    return result


@pytest.mark.parametrize(("node", "facts", "provider", "deployer"), GROUPS, ids=[g[0] for g in GROUPS])
def test_application_dates(legal_database, legal_nodes, role, offset, node, facts, provider, deployer):
    start = effective(legal_nodes, node)
    day = start + offset * DAY
    # Hold the law as known just before publication for historical schedules only.
    publication = date.fromisoformat(legal_nodes["law_version_omnibus_2026"]["recorded_from"])
    known = publication - DAY if node.endswith("_original") else day
    if node == "date_gpai_application":
        facts = {**facts, "provides_gpai_model": role == "provider"}
    profile = profile_for(role, day, known=known, **facts)
    expected = provider if role == "provider" else deployer
    excluded = set(provider + deployer).difference(expected)
    result = check_duties(legal_database, profile, expected, excluded, start)
    if node.startswith("date_annex_"):
        assert [row["application_date_id"] for row in result.application_versions] == [node]


# Confirmed practices, including the later Article 5(1)(ba) and (bb) start under
# Article 113(a) as amended. Before the start they are not yet prohibitions.
PRACTICES = (
    *((f"prohibited_article5_{point}", "date_article5_general") for point in "abcdefgh"),
    ("prohibited_nonconsensual_intimate_material", "date_article5_new"),  # Article 5(1)(ba)
    ("prohibited_child_sexual_abuse_material", "date_article5_new"),  # Article 5(1)(bb)
)


@pytest.mark.parametrize(("practice", "node"), PRACTICES, ids=[p[0] for p in PRACTICES])
def test_prohibition_dates(legal_database, legal_nodes, role, offset, practice, node):
    start = effective(legal_nodes, node)
    day = start + offset * DAY
    profile = profile_for(role, day, possible_prohibited_practices=(legal_nodes[practice]["intake_code"],))
    result = run_audit(profile, legal_database)
    graph = {row["id"]: row for row in result.related_sources
             if row.get("label") == "ProhibitedPractice" and "date_id" in row}
    reference = {item.id: item for item in duties(profile, DEFAULT_SOURCE)}
    assert set(graph) == ({practice} if offset == 0 else set()), legal_nodes[practice]["article"]
    assert (practice in reference) is (offset == 0)
    assert (evaluate(profile, DEFAULT_SOURCE).verdict == "PROHIBITED") is (offset == 0)
    if offset == 0:
        assert graph[practice]["date_id"] == node
        assert graph[practice]["effective_date"] == reference[practice].applies_from == start.isoformat()
        assert graph[practice]["applicability_status"] == "in force"
        assert reference[practice].active_on(day)


# These dates do NOT move the general duty. The structured profile has no
# placement-on-market date to assert eligibility for a legacy transition.
@pytest.mark.parametrize(("event", "start", "duty", "facts"), [
    ("date_article4_amended", "date_article4", "ai_literacy", {}),  # Reg. 2026/1744, Arts 1(5), 4
    ("date_art50_transition", "date_article50", "synthetic_content_marking",
     {"generates_synthetic_content": True}),  # Articles 50(2), 111(4)
    ("date_gpai_transition", "date_gpai_application", "gpai_documentation",
     {"uses_gpai_model": True}),  # Articles 53, 111(3)
])
def test_amendment_and_transition_dates(legal_database, legal_nodes, role, offset, event, start, duty, facts):
    day = effective(legal_nodes, event) + offset * DAY
    if event == "date_gpai_transition":
        facts = {**facts, "provides_gpai_model": role == "provider"}
    profile = profile_for(role, day, **facts)
    required = role == "provider" or duty == "ai_literacy"
    result = check_duties(legal_database, profile, {duty} if required else set(),
                          set() if required else {duty}, effective(legal_nodes, start))
    if event == "date_gpai_transition" and required:
        row = next(item for item in result.obligations if item["obligation_id"] == duty)
        assert row["transition_date"] == effective(legal_nodes, event).isoformat()
