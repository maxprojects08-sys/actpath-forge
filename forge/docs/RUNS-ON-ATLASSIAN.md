# Runs on Atlassian edition (listing twin only)

Status on 21 December 2026: the local engine, its [parity report](../../evaluations/forge_local_parity.md) and a CI job are
in this repository, but no Marketplace version runs it yet. The spike figures below date from 15 December 2026.

This page applies **only** to the Marketplace twin "ActPath EU AI Act"
(`ari:cloud:ecosystem::app/620184ea-6dc0-4bfb-b88c-d56600037db1`). The judged app (`fd6b7919-…`, `forge/manifest.yml`) and
its Vercel backend stay exactly as they are.

## Decision

Run **the same Python engine** inside the Forge function: Pyodide (CPython compiled to WebAssembly) executes
`api/forge.py` and `actpath/` unchanged, and the Relate graph database runs as its official WebAssembly build
(`@relate/relate-wasm` 1.5.0, the same engine version as `relate-db` 1.5.0). A small Python module named `relate`
(the shim) gives `actpath` the subset of the `relate-db` API it uses, over the WebAssembly engine.

Options compared on 14 December 2026:

| Option | Work | Verdict parity | Why not / why |
|---|---|---|---|
| A. Port the classify path to JS | 75–117 h | Risky (regex, BM25/WRRF, rounding) | Too slow and two engines to keep in sync |
| D. Forge Containers | 14–22 h | Same code | Preview, ~$64/month/region, billing needed |
| **E. Pyodide + Relate WASM (this)** | **~23–38 h** | **Same code, measured identical** | No port, no cost, no egress |

The study ruled out WebAssembly because it assumed Relate had no WASM build. It has one; the actpath web demo
already used it, and `evaluations/parity_wasm.md` shows 863/863 identical Cypher results native vs WASM.

## Spike results (measured, `forge/engine/spike/`)

Node 22 in a Linux container, with no network at run time after the Pyodide wheels were cached.

| Measure | Result |
|---|---|
| Full classify JSON, native Python vs Pyodide + Relate WASM, 10 cases (`cases.json`: high-risk, prohibited, transparency, questions, not-AI) | **10/10 byte-identical**, including verdict, duties, dates, citations and provenance |
| Hybrid retrieval (`SEARCH … COMBINE … USING WRRF`) and the Annex III vector search, 10 texts | 20/20 identical ids and scores (max score difference 0) |
| Graph load into WASM (8,325 statements from `scripts/build_graph.py`, edges matched on `:LegalNode`) | 11.3 s (nodes 8.5 s, edges 2.6 s, indexes 0.1 s). Unlabelled edge MATCH as in build_graph: 145 s |
| Same load with `UNWIND $rows` batches and the vector built from a parameter | 5.5 s, but 2/20 searches differed: the vector must be passed as a literal (or exactly as build_graph does) |
| Pyodide start + `pydantic`, `fastapi`, `tzdata` | 1.9 s |
| Classify per case, warm | 0.16–2.1 s (first case 2.1 s) |
| Memory (RSS) | ~560 MB → set `runtime.memoryMB: 1024` on the twin |
| Size | Pyodide 16 MB (wasm 9.2 MB, stdlib 2.5 MB, wheels 2.7 MB), relate wasm 7.3 MB, Python sources 0.7 MB, graph 8 MB JSON (1.3 MB gzip with embeddings) |

Reproduce:

```bash
python forge/engine/spike/export_statements.py /tmp/s.json
ACTPATH_RATE_PER_MINUTE=0 python forge/engine/spike/native_classify.py /tmp/native.json
(cd /tmp && npm i pyodide @relate/relate-wasm@1.5.0)
PYODIDE_MODULE=/tmp/node_modules/pyodide/pyodide.mjs \
  node forge/engine/spike/pyodide_classify.mjs /tmp/node_modules/@relate/relate-wasm /tmp/s.json /tmp/wasm.json
```

## What blocks the badge today, and the fix (twin only)

| Blocker | Fix |
|---|---|
| `permissions.external.fetch.backend` (Vercel) | Twin calls the local engine; the twin overlay removes `permissions.external` |
| `webtrigger actpath-evidence-download` with `response.type: dynamic` | Twin builds the CSV in the resolver and downloads it in the browser; overlay drops the webtrigger |
| `graph:connector` icons on `actpath-forge-api.vercel.app` | Overlay points them at an Atlassian-hosted or `resource:` icon |

Pending after deployment (maintainers only): run `forge eligibility -e development` on the twin. Do not claim
eligibility until that check passes.

## Architecture (twin build)

```
resolver / Rovo action / trigger
  └─ forge/src/actpath.js call(path)            ENGINE_MODE === 'local' → forge/src/engine/local.js
        └─ localCall('/api/forge/classify', body)
              ├─ getEngine()  (module-level singleton, reused while the instance is warm)
              │    ├─ Relate WASM RelateDb(false, 'hybrid-search') ← graph bundle (forge/engine/build/graph.*)
              │    └─ Pyodide ← wheels + vendored Python (forge/engine/build/py/) + shim relate.py + entry.py
              └─ entry.classify(json) → the same dict api/forge.py returns
```

- **One source of truth.** The Python in the twin is copied from `actpath/`, `api/` and `scripts/build_graph.py` at
  build time by `forge/scripts/build-engine.mjs`. Nobody edits a second copy. `forge/engine/build/` is gitignored.
- **No network at run time.** Pyodide loads its wheels from the bundled folder (`indexURL`/`packageBaseUrl` set to a
  local path; the build script checks each wheel's sha256 against `pyodide-lock.json`). Downloading at build time is fine.
- **Files reach the function** through `app.package.extraFiles` in the twin manifest (read with `fs` at run time).
- **Judged app unchanged.** `ENGINE_MODE` is `'remote'` in the repo; only `deploy-listing-twin.sh` writes `'local'` into
  its temporary copy, together with the manifest overlay. The local engine is loaded with a dynamic `import()`, so the
  remote build never loads it.

## Work breakdown

| Part | Estimate |
|---|---|
| Local engine: build script, production shim, entry module, `localCall`, smoke test vs native oracle | 8–12 h |
| Twin overlay and engine switch: manifest overlay in `deploy-listing-twin.sh`, `ENGINE_MODE`, icons, offline validation | 3–5 h |
| Evidence CSV without the dynamic web trigger (twin mode) | 2–4 h |
| Cold start: fast graph bundle and load, warm reuse, budget test | 3–6 h |
| Parity harness, native vs local over every corpus, with a report in `evaluations/` | 4–6 h |
| Docs: privacy, security, architecture and listing text for the twin edition | 2–3 h |
| CI job for the local engine (smoke test and parity subset) | 1–2 h |

These are estimates made before the work started, about 23–38 hours in total. The parity report of 16 December 2026 found
6,259 of 6,259 responses identical.

## Release gate

1. Every change reviewed, and the parity report shows **100 %** identical status, verdict, Annex III points, duty ids and dates on
   every corpus, and identical full JSON except fields listed with a reason (target: none).
2. Deploy the twin to its **development** environment, `forge eligibility`, E2E on the demo site (classify in Jira,
   Confluence, Rovo; register CSV), cold and warm timings within 25 s / 2.5 s.
3. Only then a production deploy of the twin (new major version) and the listing update.

## Risks

| Risk | Mitigation |
|---|---|
| Forge rejects or slows a ~35 MB package, or WebAssembly start-up is slower in Forge | Measured in step 2 before anything else; fall back to `bundler: manual@2026` if webpack mangles Pyodide |
| Cold start near the 25 s resolver limit (spike: ~13 s before optimisation) | Target after optimisation: < 8 s; UI already retries; Rovo actions have 55 s |
| Python 3.14 / pydantic 2.12 in Pyodide vs 3.13 / 2.14 on Vercel | The parity harness compares the full JSON on every corpus; CI keeps it compared |
| Shim misses a `relate-db` behaviour on a rare path (dates inside nodes, paths) | The shim covers every call site, and the parity corpora exercise them |
| New major version while the listing is in review | Ship to production only after the review, or with the owner's approval |
