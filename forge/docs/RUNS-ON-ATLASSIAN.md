# Planned: the engine inside Forge

Status on 22 December 2026: built and tested in this repository, not deployed. The installed app and the version submitted
to the Marketplace send the text to the backend in Frankfurt ([PRIVACY.md](PRIVACY.md)).

The goal is a version where no text leaves Atlassian, so that the app can qualify for "Runs on Atlassian".

## How it works

**The same Python engine** runs inside the Forge function. Pyodide (CPython compiled to WebAssembly) executes `api/forge.py`
and `actpath/` unchanged. The legal graph runs in the official WebAssembly build of the Relate database
(`@relate/relate-wasm` 1.5.0, the same engine version as `relate-db` 1.5.0 on the backend). A small Python module named
`relate` gives `actpath` the part of the `relate-db` API it uses.

```
resolver / Rovo action / trigger
  └─ forge/src/actpath.js call(path)            ENGINE_MODE === 'local' → forge/src/engine/local.js
        └─ localCall('/api/forge/classify', body)
              ├─ getEngine()  (one per instance, reused while the instance is warm)
              │    ├─ Relate WASM RelateDb(false, 'hybrid-search') ← graph bundle (forge/engine/build/graph.*)
              │    └─ Pyodide ← wheels + Python sources (forge/engine/build/py/) + relate.py + entry.py
              └─ entry.classify(json) → the same dict api/forge.py returns
```

- **One source of truth.** `forge/scripts/build-engine.mjs` copies the Python from `actpath/`, `api/` and
  `scripts/build_graph.py` when it builds. Nobody edits a second copy, and `forge/engine/build/` is not in git.
- **No network at run time.** Pyodide loads its packages from the bundled folder. The build script checks the SHA-256 of each
  one.
- **Off in the installed app.** `ENGINE_MODE` is `'remote'` in the repository. `forge/marketplace/twin-overlay.mjs` writes
  `'local'` into a temporary copy, removes the external fetch permission and the web trigger, and gives the evidence CSV to
  the browser through a resolver.

## What was measured

| Check | Result | Where |
| --- | --- | --- |
| Full answers of the backend's engine and the local engine, compared field by field | **6,259 of 6,259** requests identical (16 December 2026) | [Parity report](../../evaluations/forge_local_parity.md) |
| Queries on native Relate and on Relate in WebAssembly | 863/863 identical Cypher results | [Query report](../../evaluations/parity_wasm.md) |
| Up to 300 cases per corpus and the offline examples | Compared again in CI | `forge-local-engine` in [`tests.yml`](../../.github/workflows/tests.yml) |

The first answer after a cold start must take less than 8 seconds and later ones less than 2.5 seconds on Node.js 24. The
[check](../engine/COLD-START.md) runs on a local machine. This repository has no timing from inside Forge yet.

## Before a release

1. The parity report shows identical answers on every corpus.
2. The version runs on a development site: Jira, Confluence, Rovo and the CSV export, with cold and warm times inside
   Forge's limits.
3. `forge eligibility` confirms "Runs on Atlassian". Until then ActPath does not claim it.

Risks we know: Forge may be slow to start a package of about 35 MB, and Pyodide has other Python and pydantic versions than
the backend. That is why the parity check compares whole answers and not only the verdict.
