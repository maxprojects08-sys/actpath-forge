"""Write data/ai_act.words.bin: what each word of the law adds to the full-text score of each legal node.

    python -m scripts.build_legal_words            write the file
    python -m scripts.build_legal_words --check    only say whether the file is up to date

It computes what Relate's index legal_node_text computes for every search (BM25 over title, summary and search_text, with
k1 = 1.2 and b = 0.75), so run it again after data/ai_act.rl was built from a changed data/ai_act.json.
tests/test_legal_words.py compares every word with the engine.
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path
import re
import sys
import tempfile
import unicodedata

import relate

from actpath.legal_words import WORDS_FILE, write_words
from actpath.retrieval import DEFAULT_DATABASE

FIELDS = ("title", "summary", "search_text")
K1, B = 1.2, 0.75


def words(text: str) -> list[str]:
    """The words the index reads: letters, digits and underscores, in small letters and without accents."""
    folded = (unicodedata.normalize("NFKD", word.lower()) for word in re.findall(r"\w+", text))
    return ["".join(letter for letter in word if not unicodedata.combining(letter)) for word in folded]


def field_weights(texts: list[str | None]) -> dict[str, dict[int, float]]:
    """word -> node -> BM25 of that word in one field. A node without the field does not count."""
    found: dict[str, dict[int, int]] = {}
    lengths: dict[int, int] = {}
    for node, text in enumerate(texts):
        if text is None:
            continue
        read = words(text)
        lengths[node] = len(read)
        for word in read:
            times = found.setdefault(word, {})
            times[node] = times.get(node, 0) + 1
    average = sum(lengths.values()) / len(lengths)
    weights: dict[str, dict[int, float]] = {}
    for word, times in found.items():
        rarity = math.log(1 + (len(lengths) - len(times) + 0.5) / (len(times) + 0.5))
        weights[word] = {node: rarity * count / (count + K1 * (1 - B + B * lengths[node] / average))
                         for node, count in times.items()}
    return weights


def legal_words(database: Path = DEFAULT_DATABASE) -> tuple[str, list[str], dict[str, dict[int, float]]]:
    """The fingerprint of the law in the store, its node ids in the order of the graph and the weight of every word."""
    with relate.connect(str(database), read_only=True) as connection:
        source = connection.execute("MATCH (law:Law {id: 'ai_act'}) RETURN law.source_sha256 AS source").single()["source"]
        rows = connection.execute("MATCH (n:LegalNode) RETURN n.id AS id, n.title AS title, n.summary AS summary, "
                                  "n.search_text AS search_text ORDER BY id(n)").fetchall()
    total: dict[str, dict[int, float]] = {}
    for field in FIELDS:  # The engine adds the fields of a word first, then the words.
        for word, by_node in field_weights([row[field] for row in rows]).items():
            sums = total.setdefault(word, {})
            for node, weight in by_node.items():
                sums[node] = sums.get(node, 0.0) + weight
    return str(source), [str(row["id"]) for row in rows], total


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="only say whether the file is up to date")
    args = parser.parse_args()
    if args.check:
        with tempfile.TemporaryDirectory() as folder:
            fresh = Path(folder) / WORDS_FILE.name
            write_words(fresh, *legal_words())
            same = WORDS_FILE.is_file() and fresh.read_bytes() == WORDS_FILE.read_bytes()
        print("up to date" if same else f"{WORDS_FILE.name} is out of date: run python -m scripts.build_legal_words")
        return 0 if same else 1
    count = write_words(WORDS_FILE, *legal_words())
    print(f"{WORDS_FILE.name}: {count} weights, {WORDS_FILE.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
