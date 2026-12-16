"""Generate the native response oracle (actual HTTP handler, fixed request date).

ACTPATH_RATE_PER_MINUTE=0 python forge/engine/native_oracle.py
"""
from hashlib import sha256
import json
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from fastapi.testclient import TestClient
from api.index import app

HERE = Path(__file__).parent
IDS = [
    "hr-performance-promotion", "payment-fraud-detection", "toy-notified-body",
    "city-social-scoring", "gpai-provider", "medical-device-diagnosis",
    "deepfake-ads", "cv-sorter-no-ai", "es-cv-screening", "water-network-safety",
]
cases = [(f"spike-{i+1}", body) for i, body in enumerate(json.loads((HERE / "spike/cases.json").read_text()))]
audit = {c["id"]: c for c in json.loads((HERE.parent / "eval/legal-audit.json").read_text())["cases"]}
for case_id in IDS:
    case = audit[case_id]
    cases.append((case_id, {k: case[k] for k in ("description", "role")}))
expected = (ROOT / "data/ai_act.rl.sha256").read_text().split()[0]
assert sha256((ROOT / "data/ai_act.rl").read_bytes()).hexdigest() == expected
results = []
with TestClient(app) as client:
    health = client.get("/api/health")
    assert health.status_code == 200
    for case_id, body in cases:
        request = {**body, "as_of": "2026-12-15"}
        start = time.monotonic()
        response = client.post("/api/forge/classify", json=request)
        assert response.status_code == 200, (case_id, response.text)
        results.append({"id": case_id, "body": request, "result": response.json()})
        print(case_id, response.json()["status"], round(time.monotonic() - start, 3), flush=True)
    out = {"nativeStoreSha256": expected, "health": health.json(), "cases": results}
    (HERE / "native-oracle.json").write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, indent=2) + "\n")
