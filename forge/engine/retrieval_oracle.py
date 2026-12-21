"""Generate exact native id/score pairs for the T43 offline retrieval gate."""
from __future__ import annotations

import hashlib
from itertools import zip_longest
import json
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from actpath.db import read_connection  # noqa: E402
from actpath.retrieval import (  # noqa: E402
    DEFAULT_DATABASE, NATIVE_HYBRID_RETRIEVAL_QUERY, TOKEN_PATTERN, fulltext_query, hashed_embedding,
)


def texts():
    """Cover both the spike and the repository's audit and multi-category examples."""
    engine = ROOT / "forge/engine"
    for row in json.loads((engine / "spike/cases.json").read_text(encoding="utf-8")):
        yield row["description"]
    for row in json.loads((engine.parent / "eval/legal-audit.json").read_text(encoding="utf-8"))["cases"]:
        yield row["description"]
    categories = json.loads((ROOT / "actpath/intake_exemplars.json").read_text(encoding="utf-8"))["categories"]
    for examples in zip_longest(*(cat["exemplars"] for cat in categories.values())):
        yield from filter(None, examples)


# Same vector search, candidate limit, filter and ordering as
# suggest_annex_iii_points; project the requested id and score only.
ANNEX_VECTOR = """
MATCH (node:LegalNode)
SEARCH node IN (VECTOR INDEX legal_node_embedding FOR $embedding LIMIT $candidate_limit) SCORE AS score
WHERE node.kind = 'AnnexIIIPoint'
RETURN node.id AS id, node.point_code AS point_code, score AS vector_score
ORDER BY vector_score DESC, point_code LIMIT 3
"""


def oracle():
    cases = []
    digest = hashlib.sha256()
    with read_connection(DEFAULT_DATABASE) as db:
        for record in db.execute("MATCH (n:LegalNode) RETURN n.embedding AS v ORDER BY id(n)"):
            vector = record["v"]
            digest.update(struct.pack(f"<{vector.dimension}f", *vector.values))
        for text in list(dict.fromkeys(texts()))[:100]:
            embedding = hashed_embedding(text)
            params = {"embedding": embedding, "query": fulltext_query(TOKEN_PATTERN.findall(text.casefold())),
                      "candidate_limit": 25}
            # Hybrid = Relate's fused WRRF score; do not round or reorder.
            hits = db.execute(NATIVE_HYBRID_RETRIEVAL_QUERY, params)
            hybrid = [[r["id"], r["rrf_score"]] for r in hits]
            vector = {"embedding": embedding, "candidate_limit": 200}
            annex = [[r["id"], r["vector_score"]] for r in db.execute(ANNEX_VECTOR, vector)]
            cases.append({"hybrid": hybrid, "annex": annex, "params": params})
    return {"hybrid": NATIVE_HYBRID_RETRIEVAL_QUERY, "annex": ANNEX_VECTOR,
            "vectors": digest.hexdigest(), "cases": cases}


if __name__ == "__main__":
    print(json.dumps(oracle(), allow_nan=False))
