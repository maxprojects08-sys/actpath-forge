"""Spike oracle: run the real /api/forge/classify handler natively on cases.json and write the JSON results.

    ACTPATH_RATE_PER_MINUTE=0 python forge/engine/spike/native_classify.py /tmp/spike/native.json
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from api.forge import ForgeClassifyRequest, forge_classify  # noqa: E402

cases = json.loads((Path(__file__).parent / "cases.json").read_text(encoding="utf-8"))
results = [forge_classify(ForgeClassifyRequest(**{**case, "as_of": "2026-12-15"})) for case in cases]
Path(sys.argv[1]).write_text(json.dumps(results, default=str, sort_keys=True), encoding="utf-8")
print([r.get("status") for r in results])
