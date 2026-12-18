"""Spike: capture the exact Cypher statements scripts/build_graph.py runs, as a JSON list.

Edge statements are rewritten to match on the LegalNode label so the id constraint index is used
(the original unlabelled MATCH is a full scan per edge: ~145 s in WebAssembly instead of ~11 s).

    python forge/engine/spike/export_statements.py /tmp/spike/stmts.json
"""
from __future__ import annotations

import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
import scripts.build_graph as build_graph  # noqa: E402


class _Recorder:
    autocommit = True

    def __init__(self):
        self.statements: list[str] = []

    def execute(self, query: str, *_args, **_kwargs) -> None:
        self.statements.append(
            query.replace("MATCH (source {id:", "MATCH (source:LegalNode {id:")
            .replace("(target {id:", "(target:LegalNode {id:")
        )

    def commit(self) -> None:
        pass

    def __enter__(self):
        return self

    def __exit__(self, *_exc) -> None:
        pass


def export_statements() -> list[str]:
    """Capture the real builder's DDL without writing a database."""
    recorder = _Recorder()

    class _FakeRelate:
        @staticmethod
        def connect(*_args, **_kwargs):
            return recorder

    original = build_graph.relate
    try:
        build_graph.relate = _FakeRelate
        with TemporaryDirectory(prefix="actpath-export-") as directory:
            build_graph.create_database(build_graph.DEFAULT_SOURCE, Path(directory) / "spike.rl")
        return recorder.statements
    finally:
        build_graph.relate = original


if __name__ == "__main__":
    statements = export_statements()
    Path(sys.argv[1]).write_text(json.dumps(statements), encoding="utf-8")
    print(f"{len(statements)} statements")
