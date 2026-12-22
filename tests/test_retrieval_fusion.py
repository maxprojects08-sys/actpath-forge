"""The searches behind an answer: each short query against the longer one it stands for, on the same texts.

Native Relate hybrid fusion (SEARCH ... COMBINE ... USING WRRF) against the hand-written RRF oracle; the closest Annex III
points against a search of the vector index; and the two fixed questions, which are searched once per process.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from actpath import retrieval
from actpath.db import read_connection, route_reads
from actpath.retrieval import (
    GPAI_MODEL_QUESTION, SYNTHETIC_CONTENT_QUESTION, hashed_embedding, retrieve_legal_nodes, standing_sources, suggest_annex_iii_points,
)

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "data" / "ai_act.rl"
SAMPLE = [
    "A recruitment tool ranks job applicants and recommends interview shortlists to HR staff.",
    "human oversight recruitment",
    "general-purpose AI model documentation systemic risk duties pre-existing model transition Article 53 55 111(3)",
    "synthetic content Article 50(2) pre-existing systems transition deadline 2 December 2026 Article 111(4)",
    "A bank scores loan applicants for creditworthiness.",
]


def _descriptions() -> list[str]:
    texts: list[str] = []
    for name in ("heldout_nl_cases.json", "natural_language_cases.json", "heldout_cases.json"):
        for case in json.loads((ROOT / "tests" / name).read_text(encoding="utf-8")):
            texts.append(str(case["description"]))
    return texts + SAMPLE


def _selection(text: str, fusion: str) -> list[str]:
    return [item["id"] for item in retrieve_legal_nodes(text, STORE, 5, fusion=fusion)]


def _without_ranks(text: str) -> list[dict[str, Any]]:
    """The rows of the query that also reports the ranks of each index, without those ranks."""
    ranks = ("vector_rank", "vector_score", "fulltext_rank", "fulltext_score")
    return [{key: value for key, value in item.items() if key not in ranks} for item in retrieve_legal_nodes(text, STORE, 5, fusion="ranked")]


def test_retrieval_uses_native_wrrf_and_records_the_query() -> None:
    runs: list[dict] = []
    native = retrieve_legal_nodes(SAMPLE[1], STORE, 5, query_runs=runs)
    assert native and "USING WRRF" in runs[0]["cypher"] and not runs[0].get("error")
    assert runs[0]["cypher"].count("FULLTEXT INDEX") == 1, "a full-text search reads the whole law: once is enough"
    top = retrieve_legal_nodes(SAMPLE[1], STORE, 5, fusion="ranked")[0]
    expected = sum(1.0 / (61 + rank) for rank in (top["vector_rank"], top["fulltext_rank"]) if rank is not None)
    assert top["id"] == native[0]["id"] and native[0]["rrf_score"] == pytest.approx(expected)


@pytest.mark.parametrize("text", SAMPLE)
def test_native_fusion_selects_the_same_sources_as_the_oracle(text: str) -> None:
    assert _selection(text, "native") == _selection(text, "hand_written")
    assert retrieve_legal_nodes(text, STORE, 5) == _without_ranks(text)


@pytest.mark.slow
def test_native_fusion_matches_the_oracle_on_every_natural_language_description() -> None:
    mismatches = [text for text in _descriptions() if _selection(text, "native") != _selection(text, "hand_written")
                  or retrieve_legal_nodes(text, STORE, 5) != _without_ranks(text)]
    assert mismatches == []


def _points_from_the_index(text: str) -> list[tuple[str, float]]:
    """The three closest Annex III points as a search of the vector index gives them."""
    with read_connection(STORE) as connection:
        rows = connection.execute(
            "MATCH (node:LegalNode) "
            "SEARCH node IN (VECTOR INDEX legal_node_embedding FOR $embedding LIMIT 200) SCORE AS score "
            "WHERE node.kind = 'AnnexIIIPoint' "
            "RETURN node.point_code AS point_code, score ORDER BY score DESC, point_code LIMIT 3",
            {"embedding": hashed_embedding(text)},
        ).fetchall()
    return [(row["point_code"], row["score"]) for row in rows]


def _closest_points(text: str) -> list[tuple[str, float]]:
    return [(item["point_code"], item["vector_score"]) for item in suggest_annex_iii_points(text, STORE)]


@pytest.mark.parametrize("text", SAMPLE)
def test_the_closest_points_have_the_score_of_the_vector_index_to_the_last_digit(text: str) -> None:
    assert len(_closest_points(text)) == 3
    assert _closest_points(text) == _points_from_the_index(text)


@pytest.mark.slow
def test_the_closest_points_are_those_of_the_vector_index_on_every_natural_language_description() -> None:
    assert [text for text in _descriptions() if _closest_points(text) != _points_from_the_index(text)] == []


@pytest.mark.parametrize(("question", "limit"), [(GPAI_MODEL_QUESTION, 5), (SYNTHETIC_CONTENT_QUESTION, 4)])
def test_a_fixed_question_is_searched_once_and_answered_the_same(question: str, limit: int, monkeypatch: pytest.MonkeyPatch) -> None:
    searched = retrieve_legal_nodes(question, STORE, limit)
    first: list[dict] = [{"id": "qr_1_paths"}]
    assert standing_sources(question, STORE, limit, query_runs=first) == searched

    def no_search(*_args: Any, **_kwargs: Any) -> Any:
        raise AssertionError("the second time nothing is searched")

    monkeypatch.setattr(retrieval, "record_query_run", no_search)
    again: list[dict] = []
    answer = standing_sources(question, STORE, limit, query_runs=again)
    assert answer == searched
    # The run that found the sources is recorded each time, numbered after the runs already there.
    assert [run["id"] for run in first] == ["qr_1_paths", "qr_2_hybrid_retrieval"]
    assert again == [{**first[1], "id": "qr_1_hybrid_retrieval"}]
    # An answer adds its own dates to its sources: that must not reach the next answer.
    answer[0]["applicability_status"] = "in force"
    again[0]["touched_ids"].clear()
    assert standing_sources(question, STORE, limit, query_runs=(third := [])) == searched
    assert third[0]["touched_ids"] == first[1]["touched_ids"] != []


def test_only_the_fixed_questions_stay_in_memory() -> None:
    with pytest.raises(ValueError):
        standing_sources("A recruitment tool ranks job applicants.", STORE)


def test_a_what_if_searches_its_own_changed_store(monkeypatch: pytest.MonkeyPatch) -> None:
    standing_sources(GPAI_MODEL_QUESTION, STORE)
    asked: list[str] = []
    monkeypatch.setattr(retrieval, "retrieve_legal_nodes", lambda question, *_args, **_kwargs: asked.append(question) or [])
    with read_connection(STORE) as connection, route_reads(STORE, connection):
        standing_sources(GPAI_MODEL_QUESTION, STORE)
    assert asked == [GPAI_MODEL_QUESTION]


def test_unknown_fusion_mode_is_rejected() -> None:
    with pytest.raises(ValueError):
        retrieve_legal_nodes("human oversight", STORE, 5, fusion="weighted-guess")
