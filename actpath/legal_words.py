"""The full-text ranking of the law, with the sums that do not depend on the question done beforehand.

The engine ranks a full-text search with BM25, and for every search it reads the text of all the legal nodes again: three
million characters, most of the time of an answer. The law does not change between two questions, so what each of its
5,000 words adds to the score of each node is computed once (scripts/build_legal_words.py writes data/ai_act.words.bin)
and a search only adds up the words of the question. The scores and the order are the engine's own, to the last digit:
tests/test_legal_words.py asks the engine for every word of the law and compares.
"""

from __future__ import annotations

from array import array
from dataclasses import dataclass
from functools import lru_cache
import heapq
import json
from pathlib import Path
import sys
from typing import Any, Iterable

from actpath.db import read_connection

WORDS_FILE = Path(__file__).resolve().parents[1] / "data" / "ai_act.words.bin"
MAGIC = b"ACTWORD1"


@dataclass(frozen=True)
class LegalWords:
    """What each word of one version of the law adds to the score of each node."""

    source_sha256: str
    nodes: list[str]  # node ids, in the order of the graph
    places: dict[str, tuple[int, int]]  # word -> its slice of the next two
    found_in: array[int]  # positions in `nodes`
    weights: array[float]

    def scores(self, words: Iterable[str]) -> dict[int, float]:
        """The BM25 score of every node that holds one of the (different) words."""
        total = [0.0] * len(self.nodes)
        for word in words:
            start, end = self.places.get(word, (0, 0))
            for node, weight in zip(self.found_in[start:end], self.weights[start:end]):
                total[node] += weight
        return {node: score for node, score in enumerate(total) if score}

    def ranking(self, words: Iterable[str], limit: int) -> list[str]:
        """The ids of the best nodes, best first; equal scores keep the order of the graph, as in the engine."""
        best = heapq.nsmallest(limit, self.scores(words).items(), key=lambda item: (-item[1], item[0]))
        return [self.nodes[node] for node, _ in best]


def write_words(path: Path, source_sha256: str, nodes: list[str], weights: dict[str, dict[int, float]]) -> int:
    """Write the file `read_words` reads: a JSON head, then the weights and the nodes of all words in one row each."""
    places: dict[str, tuple[int, int]] = {}
    found_in, values = array("H"), array("d")
    for word, by_node in sorted(weights.items()):
        start = len(values)
        for node, weight in sorted(by_node.items()):
            found_in.append(node)
            values.append(weight)
        places[word] = (start, len(values))
    if sys.byteorder == "big":  # pragma: no cover - the file is little-endian
        found_in.byteswap()
        values.byteswap()
    head = json.dumps({"source_sha256": source_sha256, "nodes": nodes, "places": places}, separators=(",", ":")).encode()
    path.write_bytes(MAGIC + len(head).to_bytes(4, "little") + head + values.tobytes() + found_in.tobytes())
    return len(values)


@lru_cache(maxsize=2)
def read_words(path: Path = WORDS_FILE) -> LegalWords:
    raw = path.read_bytes()
    if raw[:8] != MAGIC:
        raise ValueError(f"{path.name} is not a file of legal words. Run scripts/build_legal_words.py.")
    begin = 12 + int.from_bytes(raw[8:12], "little")
    head: dict[str, Any] = json.loads(raw[12:begin])
    places = {word: (int(start), int(end)) for word, (start, end) in head["places"].items()}
    count = max((end for _, end in places.values()), default=0)
    values, found_in = array("d"), array("H")
    values.frombytes(raw[begin:begin + 8 * count])
    found_in.frombytes(raw[begin + 8 * count:])
    if sys.byteorder == "big":  # pragma: no cover - the file is little-endian
        found_in.byteswap()
        values.byteswap()
    if len(found_in) != count:
        raise ValueError(f"{path.name} is cut short. Run scripts/build_legal_words.py.")
    return LegalWords(str(head["source_sha256"]), list(head["nodes"]), places, found_in, values)


def words_of(database: Path) -> LegalWords | None:
    """The words computed from the law in this store, or None: then the engine has to search the text itself."""
    info = Path(database).stat()
    return _words_of(str(database), info.st_mtime_ns, info.st_size)


@lru_cache(maxsize=8)
def _words_of(database: str, _changed: int, _size: int) -> LegalWords | None:
    if not WORDS_FILE.is_file():
        return None
    words = read_words()
    with read_connection(database) as connection:
        row = connection.execute("MATCH (law:Law {id: 'ai_act'}) RETURN law.source_sha256 AS source_sha256").single()
    return words if row is not None and row["source_sha256"] == words.source_sha256 else None
