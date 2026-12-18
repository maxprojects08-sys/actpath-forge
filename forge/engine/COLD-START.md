# Local engine: retrieval and cold-start checks

Use Node 24, the pinned Forge dependencies and a Python environment with the
repository requirements. From the repository root, after `npm ci` in `forge/`:

```sh
PYTHON=python node forge/scripts/build-engine.mjs
PYTHON=python node forge/engine/check-retrieval.mjs
ACTPATH_VERIFY_LATENCY=1 node --test forge/test/engine-local.test.js
```

The build can use a directory of previously downloaded wheels via
`ACTPATH_WHEEL_CACHE`. The interpreter snapshot is made in a clean process
before loading any wheels, app modules or graph handles. It belongs to the
pinned Pyodide version: rebuild rather than reuse an old bundle.

The graph plan preserves native order, uses the database's stored FLOAT32
coordinates and only batches adjacent records of the same shape. The retrieval
check verifies every stored coordinate in node order, then compares the full
ordered id and search score lists for 100 texts with both search modes.
Scores are the hybrid WRRF output and the Annex III vector score, not the
intermediate full-text component of the fusion. No rounding or tolerance is
applied. The separate API check compares all fields of 20 native responses.

Run the latency check on an idle host in a **fresh process**. There is no
health call before the first classification. The first-answer time includes
the concurrent graph and Python startup; do not sum their individual times.
The warm p95 uses nearest rank over the 20 subsequent calls. The opt-in gate
fails without the bundle, on a different Node major, at 8,000 ms or more for
the first answer, or at 2,500 ms or more for warm p95. These are local
measurements, not deployed Forge timings.
