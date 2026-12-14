"""The screening result makes graph-backed Omnibus deadline changes visible."""

from __future__ import annotations

from pathlib import Path


from actpath.audit import run_audit
from actpath.audit_types import AuditProfile

ROOT = Path(__file__).resolve().parents[1]


def test_current_high_risk_result_exposes_the_native_omnibus_path() -> None:
    result = run_audit(AuditProfile(
        "Recruitment", "AI ranks applicants", "Recruitment screening",
        annex_iii_points=("4(a)",), role="provider",
        as_of_date="2026-12-10", as_known_on="2026-12-10",
    ))
    assert len(result.date_impacts) == 1
    impact = result.date_impacts[0]
    assert impact["original_date"] == "2026-08-02"
    assert impact["current_date"] == "2027-12-02"
    assert any(edge["type"] == "SUPERSEDED_BY" for edge in impact["path"]["relationships"])


