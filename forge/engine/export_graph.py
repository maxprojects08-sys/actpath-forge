"""Bundle the verified native legal graph as ordered, bounded Relate batches.

A batch is one statement and its already encoded wire parameters. Preserve node
and edge order (including ties), label order and the actual FLOAT32 coordinates,
not an approximation regenerated from a second copy of the embedding logic.
"""
from __future__ import annotations

import gzip
from itertools import groupby
import json
from pathlib import Path
import sys

from spike.export_statements import build_graph, export_statements


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def node_rows(db):
    for record in db.execute("MATCH (n:LegalNode) RETURN n ORDER BY id(n)"):
        node = record["n"]
        props = dict(node.properties)
        vector = props.pop("embedding")
        if (node.labels != [props["kind"], "LegalNode"] or vector.coordinate_type != "FLOAT32"
                or vector.dimension != build_graph.VECTOR_DIMENSIONS):
            raise ValueError(f"Unexpected label or embedding for {props['id']}")
        # Relate parses this vector text directly. Avoid 1.5M boxed Cypher
        # numbers and nested-list coercion; use the stored floats verbatim.
        props["embedding"] = encode([value or 0 for value in vector.values])
        yield props


def edge_rows(db):
    for row in db.execute("MATCH (n:LegalNode)-[r]->(m:LegalNode) "
                          "RETURN n.id AS src, r, m.id AS dst ORDER BY id(r)"):
        edge = row["r"]
        yield {"src": row["src"], "dst": row["dst"], "rel": edge.type, **edge.properties}


def batches(rows, *, nodes):
    # Only combine adjacent rows of the same shape. Sorting by label changes
    # internal ids and therefore vector and full-text tie breaking.
    size = 64 if nodes else 128
    reserved = {"embedding"} if nodes else {"src", "dst", "rel"}
    for keys, group in groupby(rows, key=tuple):
        if not all(build_graph.SAFE_IDENTIFIER.fullmatch(key) for key in keys):
            raise ValueError("Invalid property name in graph")
        fields = [f"{key}: row.{key}" for key in keys if key not in reserved]
        if nodes:
            fields.append(f"embedding: vector(row.embedding, {build_graph.VECTOR_DIMENSIONS}, FLOAT32)")
            action = "CREATE (n:$(row.kind):LegalNode {" + ", ".join(fields) + "})"
        else:
            props = " {" + ", ".join(fields) + "}" if fields else ""
            action = ("MATCH (s:LegalNode {id: row.src}), (t:LegalNode {id: row.dst}) "
                      "CREATE (s)-[:$(row.rel)" + props + "]->(t)")
        entries = list(group)
        for start in range(0, len(entries), size):
            yield ["UNWIND $rows AS row " + action, encode({"rows": entries[start:start + size]})]


def export(destination: Path):
    if not build_graph.database_matches_source():
        raise ValueError("Native store and reviewed source do not match")
    statements = export_statements()
    before = [[q, None] for q in statements if q.startswith("CREATE CONSTRAINT ")]
    after = [[q, None] for q in statements if q.startswith(("CREATE VECTOR INDEX ", "CREATE FULLTEXT INDEX ", "CREATE INDEX "))]
    nodes = sum(q.startswith("CREATE (n:") for q in statements)
    edges = sum(q.startswith("MATCH (source:") for q in statements)
    if len(before) + nodes + edges + len(after) != len(statements) or not nodes or not edges:
        raise ValueError("Unexpected graph schema")
    with build_graph.relate.connect(str(build_graph.DEFAULT_DATABASE), read_only=True) as db:
        plan = [*before, *batches(node_rows(db), nodes=True), *batches(edge_rows(db), nodes=False), *after]
    payload = encode({"nodes": nodes, "edges": edges, "plan": plan}).encode()
    destination.write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))
    print(f"{len(statements)} statements -> {len(plan)} batches ({nodes} nodes, {edges} edges)")


if __name__ == "__main__":
    export(Path(sys.argv[1]))
