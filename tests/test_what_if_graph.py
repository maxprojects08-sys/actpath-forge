"""The what-if panel must produce a real, visible change on the hiring demo."""
from __future__ import annotations

from pathlib import Path


from actpath.audit_types import AuditProfile
from actpath.visualization import combine_paths

ROOT = Path(__file__).resolve().parents[1]
AS_OF = "2026-12-10"


def hiring_profile() -> AuditProfile:
    """Identical to the CandidateMatch demo in actpath/demo_workspace.py."""
    return AuditProfile(
        system_name="CandidateMatch",
        system_description="A recruitment tool ranks job applicants and recommends interview shortlists to HR staff.",
        intended_purpose="Support recruitment and selection of job applicants.",
        annex_iii_points=("4(a)",),
        deployer_is_employer=True,
        used_at_workplace=True,
        profiles_natural_persons=True,
        role="deployer",
        as_of_date=AS_OF,
        as_known_on=AS_OF,
    )


def test_combine_paths_drops_scaffolding_but_keeps_every_duty():
    paths = [{
        "nodes": [
            {"id": "annex_iii_4a", "type": "AnnexIIIPoint", "title": "Annex III point 4(a)"},
            {"id": "article_26", "type": "Article", "title": "Article 26"},
            {"id": "role_deployer", "type": "Role", "title": "Deployer"},
            {"id": "ai_literacy", "type": "Obligation", "title": "Support AI literacy"},
        ],
        "relationships": [
            {"from": "ai_literacy", "type": "DEFINED_IN", "to": "article_26"},
            {"from": "ai_literacy", "type": "BINDS", "to": "role_deployer"},
        ],
    }]
    graph = combine_paths(paths)
    ids = {node["id"] for node in graph["nodes"]}
    assert ids == {"annex_iii_4a", "ai_literacy"}
    assert graph["relationships"] == []


def test_combine_paths_handles_empty_input():
    assert combine_paths(None) == {"nodes": [], "relationships": []}
    assert combine_paths([]) == {"nodes": [], "relationships": []}


