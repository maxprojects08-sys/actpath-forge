"""Official text coverage report (scripts/coverage_report.py)."""

from __future__ import annotations

import json

import pytest

from scripts.coverage_report import JSON_REPORT, MD_REPORT, build_report


def test_annex_points_are_reported_as_187_first_class_nodes() -> None:
    report = json.loads(JSON_REPORT.read_text(encoding="utf-8"))
    points = report["kinds"]["annex_points"]
    assert (points["present"], points["official"]) == (187, 187)
    assert "Annex points as nodes: 187/187." in MD_REPORT.read_text(encoding="utf-8")


@pytest.mark.slow
def test_rerun_matches_committed_report() -> None:
    committed = json.loads(JSON_REPORT.read_text(encoding="utf-8"))
    fresh = json.loads(json.dumps(build_report(), ensure_ascii=False))
    # Relate builds are not byte-for-byte reproducible: the store hash alone may differ after a rebuild.
    committed["graph"].pop("store_sha256")
    fresh["graph"].pop("store_sha256")
    assert fresh == committed
