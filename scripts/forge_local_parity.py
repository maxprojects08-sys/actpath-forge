"""Run full native vs local Forge parity. The native oracle is the real HTTP handler.

Usage: python scripts/forge_local_parity.py [--limit N] [--checkpoint PATH]
The Node driver compares every endpoint invocation, including question answers and
both sides of what-if conversations. No legal expectation is changed by this test.
"""
from __future__ import annotations

import argparse
from collections import Counter
import itertools
import json
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
DAY = "2026-12-15"


def read(path):
    return json.loads((ROOT / path).read_text())


def manifest():
    from api.forge import ANSWERABLE_FACTS
    from scripts.run_official_examples import _old_cases

    audit = read("forge/eval/legal-audit.json")["cases"]
    attacks = read("forge/eval/attacks.json")
    exemplars = read("actpath/intake_exemplars.json")["categories"]
    commission = _old_cases() + [
        {**case, "set": "commission_blind_all"}
        for case in read("tests/commission_blind_all.json")["cases"]
    ]
    rows = []
    def add(corpus, case_id, body):
        rows.append({"corpus": corpus, "id": case_id, "body": {"as_of": DAY, **body}})

    for label, base in attacks["bases"].items():
        add("attacks", f"base-{label}", base)
    for case in attacks["attacks"]:
        add("attacks", case["id"], {k: case[k] for k in ("description", "role")})
    for category, data in exemplars.items():
        for i, description in enumerate(data["exemplars"]):
            add("intake_exemplars", f"{category}/{i+1}", {"description": description})
    for case in commission:
        add(case["set"], case["id"] + "/intake", {"description": case["scenario_text"]})
        profile = case["confirmed_facts"]
        confirmed = {"description": case["scenario_text"], "answers": {
            k: v for k, v in profile.items() if k in ANSWERABLE_FACTS
        }}
        if profile.get("role") in ("provider", "deployer"):
            confirmed["role"] = profile["role"]
        if "annex_iii_points" in profile:
            confirmed["annex_iii_points"] = profile["annex_iii_points"]
        add(case["set"], case["id"] + "/confirmed", confirmed)
    dates = [
        "2025-02-01", "2025-02-02", "2025-08-01", "2025-08-02",
        "2026-08-01", "2026-08-02", "2027-08-01", "2027-08-02",
        "2027-12-01", "2027-12-02", "2028-08-01", "2028-08-02",
    ]
    points = [(k.split(":", 1)[1], v["exemplars"][0])
              for k, v in exemplars.items() if k.startswith("annex_iii:")]
    for (point, description), role, profiling, all_duties, date in itertools.product(
        points, ("provider", "deployer"), (False, True), (False, True), dates
    ):
        add("generated", f"{point}/{role}/profiling={profiling}/all={all_duties}/{date}", {
            "description": description, "role": role, "annex_iii_points": [point],
            "answers": {"profiles_natural_persons": profiling, "human_final_decision": True,
                        "exception_task_codes": ["preparatory"], "exception_no_significant_risk": True,
                        "exception_no_material_influence": True},
            "all_duties": all_duties, "as_of": date,
        })
    return {"rows": rows, "audit": audit, "conversations": read("forge/eval/conversations.json")["conversations"]}


def worker():
    # HTTP path gives the same validation/error handling as the actual backend.
    os.environ["ACTPATH_RATE_PER_MINUTE"] = "0"
    from fastapi.testclient import TestClient
    from api.index import app
    with TestClient(app, raise_server_exceptions=False) as client:
        for line in sys.stdin:
            request = json.loads(line)
            response = client.post("/api/forge/classify", json=request)
            if response.status_code == 200:
                result = {"status": 200, "value": response.json()}
            else:
                result = {"status": response.status_code, "message": response.json()["error"]["message"]}
            print(json.dumps(result, ensure_ascii=False), flush=True)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, help="Limit per corpus; partial verification only.")
    parser.add_argument("--checkpoint", default=".git/forge-local-parity.jsonl")
    parser.add_argument("--output", default="evaluations/forge_local_parity")
    parser.add_argument("--jobs", type=int, default=1, help="Independent native/local pairs (one engine each).")
    args = parser.parse_args()
    if args.jobs < 1 or (args.limit is not None and args.limit < 1):
        parser.error("--jobs and --limit must be positive")
    command = ["node", "--experimental-test-module-mocks", str(ROOT / "forge/engine/parity.mjs"),
               "--python", sys.executable]
    if args.limit is not None:
        command += ["--limit", str(args.limit)]
    if args.jobs == 1:
        return subprocess.call(command + ["--checkpoint", args.checkpoint, "--output", args.output], cwd=ROOT)

    processes = []
    output = Path(args.output).resolve()
    checkpoint = Path(args.checkpoint).resolve()
    try:
        for i in range(args.jobs):
            part = f"{output}.part-{i}"
            # Don't let an old report masquerade as an interrupted new shard.
            Path(part + ".json").unlink(missing_ok=True)
            processes.append(subprocess.Popen(command + [
                "--shard", f"{i}/{args.jobs}", "--checkpoint", f"{checkpoint}.part-{i}",
                "--output", part,
            ], cwd=ROOT))
        while any(p.poll() is None for p in processes):
            if any(p.poll() not in (None, 0) for p in processes):
                break
            time.sleep(1)
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
        for process in processes:
            process.wait()

    parts = []
    for i in range(args.jobs):
        path = Path(f"{output}.part-{i}.json")
        if path.exists():
            parts.append(json.loads(path.read_text()))
    fingerprints = {p["fingerprint"] for p in parts}
    if len(fingerprints) > 1:
        raise RuntimeError("Shards have different input fingerprints")
    counts = {}
    differences = []
    out_of_scope = []
    for part in parts:
        for corpus, values in part["counts"].items():
            counts.setdefault(corpus, Counter()).update(values)
        differences.extend(part["differences"])
        out_of_scope.extend(part["outOfScopeTurns"])
    failed = [p["failure"] for p in parts if p["failure"]]
    all_finished = len(parts) == args.jobs and all(p.returncode == 0 for p in processes)
    report = {
        "complete": all_finished and args.limit is None and all(p["complete"] for p in parts),
        "limit": args.limit, "shards": args.jobs, "finished_shards": len(parts),
        "failure": "; ".join(failed) or (None if all_finished else "Shard interrupted or failed"),
        "fingerprint": next(iter(fingerprints), None), "counts": counts,
        "identical": sum(p["identical"] for p in parts), "different": len(differences),
        "differences": differences, "outOfScopeTurns": out_of_scope,
    }
    Path(str(output) + ".json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    lines = ["# Forge local engine parity", "",
             "Oracle: native /api/forge/classify. Canonical sorted-key JSON; no excluded fields.", "",
             "Full corpus completed." if report["complete"] else "Partial run; not a release-gate pass.",
             f"Shards reporting: {len(parts)}/{args.jobs}.",
             report["failure"] or "", "",
             "| Corpus | Endpoint calls | Identical | Different | Native non-200 |",
             "|---|---:|---:|---:|---:|"]
    for corpus, v in counts.items():
        lines.append(f"| {corpus} | {v['total']} | {v['identical']} | {v['different']} | {v['errors']} |")
    lines += ["", f"Non-classifier conversation turns: {len(out_of_scope)} (listed in JSON; no endpoint invocation).",
              "Commission confirmed-facts requests retain the supplied role, if present; missing roles may yield questions. "
              "Intake parity is not an independent legal correctness claim.",
              "", "All differences, including requests and full responses, are in the adjacent JSON report.",
              "", f"Total identical: {report['identical']}; different: {report['different']}.", ""]
    Path(str(output) + ".md").write_text("\n".join(lines))
    print(json.dumps({k: v for k, v in report.items() if k != "differences"}))
    return 0 if all_finished and not differences else 1


if __name__ == "__main__":
    if "--manifest" in sys.argv:
        print(json.dumps(manifest(), ensure_ascii=False))
    elif "--worker" in sys.argv:
        worker()
    else:
        sys.exit(run())
