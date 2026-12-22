"""The searches behind an answer: each quick query against the slower one it stands for, on the same texts.

The hybrid search with the words ranked beforehand against Relate's own fusion (SEARCH ... COMBINE ... USING WRRF) and
against the hand-written RRF oracle; the closest Annex III points against a search of the vector index.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from actpath.db import read_connection
from actpath.retrieval import hashed_embedding, retrieve_legal_nodes, suggest_annex_iii_points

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


def _rows(text: str, fusion: str) -> list[dict[str, Any]]:
    """The complete rows, without the ranks in each index that only the engine's own query reports."""
    ranks = ("vector_rank", "vector_score", "fulltext_rank", "fulltext_score")
    return [{key: value for key, value in item.items() if key not in ranks} for item in retrieve_legal_nodes(text, STORE, 5, fusion=fusion)]


def test_retrieval_uses_native_wrrf_and_records_the_query() -> None:
    runs: list[dict] = []
    native = retrieve_legal_nodes(SAMPLE[1], STORE, 5, query_runs=runs, fusion="native")
    assert native and "USING WRRF" in runs[0]["cypher"] and not runs[0].get("error")
    top = native[0]
    expected = sum(1.0 / (61 + rank) for rank in (top["vector_rank"], top["fulltext_rank"]) if rank is not None)
    assert top["rrf_score"] == pytest.approx(expected)


def test_an_answer_searches_no_text_and_records_the_query() -> None:
    runs: list[dict] = []
    assert retrieve_legal_nodes(SAMPLE[1], STORE, 5, query_runs=runs)
    assert len(runs) == 1 and not runs[0].get("error")
    assert "VECTOR INDEX" in runs[0]["cypher"] and "FULLTEXT INDEX" not in runs[0]["cypher"]
    assert len(json.loads(runs[0]["params_json"])["fulltext_ids"]) == 25


@pytest.mark.parametrize("text", SAMPLE)
def test_native_fusion_selects_the_same_sources_as_the_oracle(text: str) -> None:
    assert _selection(text, "native") == _selection(text, "hand_written")


@pytest.mark.parametrize("text", [*SAMPLE, "Wort", "quasar pottery unrelated", "of the and", "12 12 2024"])
def test_words_ranked_beforehand_give_the_rows_of_the_engine(text: str) -> None:
    assert _rows(text, "prepared") == _rows(text, "native")


@pytest.mark.slow
def test_native_fusion_matches_the_oracle_on_every_natural_language_description() -> None:
    mismatches = [text for text in _descriptions() if _selection(text, "native") != _selection(text, "hand_written")]
    assert mismatches == []


@pytest.mark.slow
def test_words_ranked_beforehand_give_the_rows_of_the_engine_on_every_natural_language_description() -> None:
    assert [text for text in _descriptions() if _rows(text, "prepared") != _rows(text, "native")] == []


def test_unknown_fusion_mode_is_rejected() -> None:
    with pytest.raises(ValueError):
        retrieve_legal_nodes("human oversight", STORE, 5, fusion="weighted-guess")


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


@pytest.mark.parametrize("text", ["a", "AI", "Use AI", "high risk AI system", "\U0001f642" * 50, "\x00\x01", "...", "Это чат-бот"])
def test_a_text_without_a_word_to_compare_has_no_closest_point(text: str) -> None:
    assert not any(hashed_embedding(text))
    assert _closest_points(text) == _points_from_the_index(text) == []


@pytest.mark.slow
def test_the_closest_points_are_those_of_the_vector_index_on_every_natural_language_description() -> None:
    assert [text for text in _descriptions() if _closest_points(text) != _points_from_the_index(text)] == []
