"""data/ai_act.words.bin holds the engine's own full-text scores: every word of the law, every node, to the last digit."""

from __future__ import annotations

from pathlib import Path
import re
import shutil

import pytest
import relate

from actpath.legal_words import WORDS_FILE, read_words, words_of, write_words
from actpath.retrieval import DEFAULT_DATABASE, MAX_FULLTEXT_TOKENS, TOKEN_PATTERN, retrieve_legal_nodes

SEARCH = ("MATCH (node:LegalNode) SEARCH node IN (FULLTEXT INDEX legal_node_text FOR $query LIMIT 5000) SCORE AS score "
          "RETURN node.id AS id, score")


def test_every_word_of_the_law_has_the_scores_of_the_engine() -> None:
    law = read_words()
    # A question is cut into words of letters and digits, so these are all the words it can have in common with the law.
    words = [word for word in law.places if TOKEN_PATTERN.fullmatch(word)]
    assert len(words) > 5000 and not [word for word in law.places if not re.fullmatch(r"[a-z0-9_]+", word)]
    different = []
    with relate.connect(str(DEFAULT_DATABASE), read_only=True) as connection:
        for start in range(0, len(words), MAX_FULLTEXT_TOKENS):
            asked = words[start:start + MAX_FULLTEXT_TOKENS]
            engine = {row["id"]: row["score"] for row in connection.execute(SEARCH, {"query": " ".join(asked)})}
            ours = {law.nodes[node]: score for node, score in law.scores(asked).items()}
            if ours != engine:
                different.append(asked[0])
    assert different == []


def test_equal_scores_keep_the_order_of_the_engine() -> None:
    law = read_words()
    with relate.connect(str(DEFAULT_DATABASE), read_only=True) as connection:
        for question in ("risk", "the", "article 6", "annex iii point"):
            engine = [(row["id"], row["score"]) for row in connection.execute(SEARCH, {"query": question})]
            assert len({score for _, score in engine}) < len(engine), "a question with equal scores"
            assert law.ranking(question.split(), len(engine)) == [node for node, _ in engine]
            assert law.ranking(question.split(), 25) == [node for node, _ in engine[:25]]
    assert law.ranking(["zorblax"], 25) == []


def test_a_store_with_another_version_of_the_law_is_searched_by_the_engine(tmp_path: Path) -> None:
    assert words_of(DEFAULT_DATABASE) is read_words()
    other = tmp_path / "other.rl"
    shutil.copyfile(DEFAULT_DATABASE, other)
    with relate.connect(str(other)) as connection:
        connection.execute("MATCH (law:Law {id: 'ai_act'}) SET law.source_sha256 = 'another version'")
    assert words_of(other) is None
    runs: list[dict] = []
    found = retrieve_legal_nodes("human oversight recruitment", other, 5, query_runs=runs)
    assert "FULLTEXT INDEX" in runs[0]["cypher"]
    assert [item["id"] for item in found] == [item["id"] for item in retrieve_legal_nodes("human oversight recruitment", DEFAULT_DATABASE, 5)]


def test_a_damaged_file_is_refused_by_name(tmp_path: Path) -> None:
    path = tmp_path / "small.words.bin"
    assert write_words(path, "abc", ["n1", "n2"], {"risk": {1: 0.5, 0: 0.25}, "high": {1: 0.5}}) == 3
    small = read_words(path)
    assert small.scores(["high", "risk", "none"]) == {0: 0.25, 1: 1.0} and small.ranking(["risk"], 5) == ["n2", "n1"]
    for name, content in (("cut.bin", path.read_bytes()[:-2]), ("other.bin", b"something else")):
        (tmp_path / name).write_bytes(content)
        with pytest.raises(ValueError, match=f"{name}.*build_legal_words"):
            read_words(tmp_path / name)
    assert WORDS_FILE.is_file()
