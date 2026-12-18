"""Export the legal graph load plan for the local (Relate WASM) engine.

    python forge/engine/export_graph.py OUT_PLAN.json [OUT_STATEMENTS.json]

The plan replays exactly what ``scripts/build_graph.py`` executes, in the same
order, but sends literal values as JSON parameters and folds runs of statements
that share one shape into a single ``UNWIND $rows`` statement. It is not a
second copy of the graph logic: the export runs ``build_graph.create_database``
twice against a recording connection.

* Pass 1 records the reference statements (literals inlined, as build_graph
  writes them).
* Pass 2 swaps ``build_graph.cypher_literal`` for a recorder that returns a
  placeholder and keeps the value, so every statement becomes a template plus
  its values. Consecutive statements with the same template become one step.

Edge statements match on ``:LegalNode`` so the id constraint index is used (an
unlabelled MATCH is a full scan per edge in WebAssembly). Every node carries
``:LegalNode``, so the match is the same.

The JSON parameter text is produced here, once, and the JavaScript loader sends
it verbatim (it never re-serializes it), so floats such as ``1.0`` stay floats.
``forge/scripts/build-engine.mjs`` loads both forms into Relate WASM and refuses
the build unless the resulting graphs are identical (ids, labels, properties
with value types, relationships, indexes and constraints).

Output: ``{"version": 2, "steps": [[query, params_json_or_null, rows], ...]}``.
"""
from __future__ import annotations

import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
import scripts.build_graph as build_graph  # noqa: E402

_PLACEHOLDER = re.compile("\x00(\\d+)\x00")


def _label_edge_match(query: str) -> str:
    return (query.replace("MATCH (source {id:", "MATCH (source:LegalNode {id:")
            .replace("(target {id:", "(target:LegalNode {id:"))


class _Recorder:
    autocommit = True

    def __init__(self, sink: list[str]):
        self.sink = sink

    def execute(self, query: str, *_args, **_kwargs) -> None:
        self.sink.append(_label_edge_match(query))

    def commit(self) -> None:
        pass

    def __enter__(self):
        return self

    def __exit__(self, *_exc) -> None:
        pass


def _record(sink: list[str]) -> None:
    class _FakeRelate:
        @staticmethod
        def connect(*_args, **_kwargs):
            return _Recorder(sink)

    original = build_graph.relate
    build_graph.relate = _FakeRelate
    try:
        with TemporaryDirectory(prefix="actpath-export-") as directory:
            build_graph.create_database(build_graph.DEFAULT_SOURCE, Path(directory) / "graph.rl")
    finally:
        build_graph.relate = original


def reference_statements() -> list[str]:
    statements: list[str] = []
    _record(statements)
    return statements


def load_plan(max_rows: int = 4096) -> list[list]:
    values: list = []
    literal = build_graph.cypher_literal

    def placeholder(value):
        # Pass 1 already rendered every value with the real cypher_literal (which
        # validates types); do not call it here: it recurses into lists by name.
        values.append(value)
        return f"\x00{len(values) - 1}\x00"

    templated: list[str] = []
    build_graph.cypher_literal = placeholder
    try:
        _record(templated)
    finally:
        build_graph.cypher_literal = literal

    steps: list[list] = []
    current_template = None
    rows: list[list] = []

    def flush():
        if current_template is None:
            return
        if rows == [[]]:
            steps.append([current_template, None, 1])
        else:
            query = "UNWIND $rows AS row " + current_template
            steps.append([query, json.dumps({"rows": rows}, ensure_ascii=False, allow_nan=False), len(rows)])

    for statement in templated:
        indexes = [int(match) for match in _PLACEHOLDER.findall(statement)]
        position = iter(range(len(indexes)))
        template = _PLACEHOLDER.sub(lambda _m: f"row[{next(position)}]", statement)
        row = [values[i] for i in indexes]
        if not indexes:
            flush()
            current_template, rows = statement, [[]]
            flush()
            current_template, rows = None, []
            continue
        if template != current_template or len(rows) >= max_rows:
            flush()
            current_template, rows = template, []
        rows.append(row)
    flush()
    return steps


def main(argv: list[str]) -> None:
    plan = {"version": 2, "steps": load_plan()}
    Path(argv[1]).write_text(json.dumps(plan, ensure_ascii=False), encoding="utf-8")
    statements = reference_statements()
    if len(argv) > 2:
        Path(argv[2]).write_text(json.dumps(statements, ensure_ascii=False), encoding="utf-8")
    rows = sum(step[2] for step in plan["steps"])
    if rows != len(statements):
        raise SystemExit(f"Plan covers {rows} statements, reference has {len(statements)}")
    print(f"{len(statements)} reference statements -> {len(plan['steps'])} load steps")


if __name__ == "__main__":
    main(sys.argv)
