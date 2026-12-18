"""Retrieval parity probe: the same Python, run natively and inside the local engine.

Native (repository venv, native relate-db over data/ai_act.rl):

    python forge/engine/retrieval_parity.py texts OUT_TEXTS.json [--count 250]
    python forge/engine/retrieval_parity.py run TEXTS.json OUT_RESULTS.json

Inside the local engine the module is imported from /engine/eval and ``run_texts``
is called with the bundled graph marker as the database (see
forge/engine/retrieval-parity.mjs). Every probe records full rows, including ids
and float scores (``json`` writes floats with ``repr``, so equality is exact):

* ``hybrid``: the raw rows of ``NATIVE_HYBRID_RETRIEVAL_QUERY`` (SEARCH ... COMBINE
  ... USING WRRF over the vector and fulltext indexes), candidate limit 25.
* ``retrieve``: ``retrieve_legal_nodes(text, limit=10)`` (filtered, re-scored).
* ``annex_vector``: ``suggest_annex_iii_points`` (Annex III vector search).
* ``annex_hybrid``: ``annex_iii_match_provenance`` (Annex III vector + fulltext).
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]


def _rows(result):
    return [dict(row) for row in result.fetchall()]


def run_texts(texts, database):
    from actpath.db import read_connection
    from actpath.retrieval import (NATIVE_HYBRID_RETRIEVAL_QUERY, TOKEN_PATTERN, annex_iii_match_provenance,
                                   fulltext_query, hashed_embedding, retrieve_legal_nodes,
                                   suggest_annex_iii_points)

    results = []
    for text in texts:
        fulltext = fulltext_query(TOKEN_PATTERN.findall(text.casefold()))
        hybrid = None
        if fulltext:
            params = {"embedding": hashed_embedding(text), "query": fulltext, "candidate_limit": 25}
            with read_connection(database) as connection:
                hybrid = _rows(connection.execute(NATIVE_HYBRID_RETRIEVAL_QUERY, params))
        results.append({
            "text": text,
            "hybrid": hybrid,
            "retrieve": retrieve_legal_nodes(text, database, limit=10),
            "annex_vector": suggest_annex_iii_points(text, database, limit=3),
            "annex_hybrid": annex_iii_match_provenance(text, database, limit=3),
        })
    return json.dumps(results, sort_keys=True, default=str, ensure_ascii=False)


def collect_texts(count):
    sys.path.insert(0, str(ROOT))
    from scripts.forge_local_parity import manifest

    data = manifest()
    texts, seen = [], set()
    candidates = [case["description"] for case in data["audit"]]
    candidates += [row["body"].get("description", "") for row in data["rows"]]
    candidates += [case["description"] for case in data["conversations"] if case.get("description")]
    # Edge cases: no searchable tokens, one token, punctuation, non-ASCII.
    candidates += ["", "   ", "AI", "!!!", "Système de notation de crédit pour les banques", "émotion"]
    for text in candidates:
        if text not in seen:
            seen.add(text)
            texts.append(text)
    edge = texts[-6:]
    return texts[:max(0, count - len(edge))] + [t for t in edge if t not in texts[:count - len(edge)]]


def main(argv):
    sys.path.insert(0, str(ROOT))
    if argv[1] == "texts":
        count = int(argv[argv.index("--count") + 1]) if "--count" in argv else 250
        Path(argv[2]).write_text(json.dumps(collect_texts(count), ensure_ascii=False), encoding="utf-8")
    elif argv[1] == "run":
        texts = json.loads(Path(argv[2]).read_text(encoding="utf-8"))
        Path(argv[3]).write_text(run_texts(texts, ROOT / "data" / "ai_act.rl"), encoding="utf-8")
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv)
