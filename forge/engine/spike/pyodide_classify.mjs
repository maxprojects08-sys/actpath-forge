// Spike: the same Python handler (api/forge.py + actpath/) run inside Node on Pyodide, with relate-db replaced by
// relate.py, a shim over the Relate WebAssembly build. No network at run time once the Pyodide wheels are cached.
//
//   node forge/engine/spike/pyodide_classify.mjs <relate-wasm dir> <statements.json> <out.json>
// Needs `npm i pyodide` (resolvable from here, or PYODIDE_MODULE=<dir>/pyodide.mjs) and @relate/relate-wasm 1.5.0 unpacked in <relate-wasm dir>.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// PYODIDE_MODULE: path to pyodide.mjs when the pyodide package is not resolvable from here.
const { loadPyodide } = await import(process.env.PYODIDE_MODULE ? pathToFileURL(process.env.PYODIDE_MODULE).href : 'pyodide');

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const [wasmDir, statementsPath, outPath] = process.argv.slice(2);
const relate = await import(pathToFileURL(resolve(wasmDir, 'relate.js')).href);
relate.initSync({ module: readFileSync(join(wasmDir, 'relate_bg.wasm')) });

let t = performance.now();
const db = new relate.RelateDb(false, 'hybrid-search');
for (const statement of JSON.parse(readFileSync(statementsPath, 'utf8'))) {
  const envelope = JSON.parse(db.execute(statement, null));
  if (envelope.error) throw new Error(envelope.error);
}
const graphLoadMs = performance.now() - t;
globalThis.relateExecute = (query, params) => db.execute(query, params ?? null);

t = performance.now();
const py = await loadPyodide();
await py.loadPackage(['pydantic', 'fastapi', 'tzdata'], { messageCallback: () => {} });
const pyodideLoadMs = performance.now() - t;
py.FS.mkdirTree('/repo');
py.FS.mount(py.FS.filesystems.NODEFS, { root: repo }, '/repo');
py.FS.mkdirTree('/shim/python_multipart');
py.FS.writeFile('/shim/relate.py', readFileSync(join(here, 'shim', 'relate.py'), 'utf8'));
py.FS.writeFile('/shim/multipart.py', '');
py.FS.writeFile('/shim/python_multipart/__init__.py', "__version__ = '0.0.34'\n");

t = performance.now();
py.globals.set('CASES', readFileSync(join(here, 'cases.json'), 'utf8'));
const out = JSON.parse(await py.runPythonAsync(`
import json, os, sys, time
sys.path[:0] = ["/shim", "/repo"]
os.environ["ACTPATH_RATE_PER_MINUTE"] = "0"
from api.forge import ForgeClassifyRequest, forge_classify
results, seconds = [], []
for case in json.loads(CASES):
    started = time.time()
    results.append(forge_classify(ForgeClassifyRequest(**{**case, "as_of": "2026-12-15"})))
    seconds.append(round(time.time() - started, 2))
json.dumps({"results": results, "seconds": seconds}, default=str, sort_keys=True)
`));
writeFileSync(outPath, JSON.stringify(out.results));
console.log({ graphLoadMs: Math.round(graphLoadMs), pyodideLoadMs: Math.round(pyodideLoadMs),
  classifyMs: Math.round(performance.now() - t), perCaseSeconds: out.seconds,
  rssMB: Math.round(process.memoryUsage().rss / 1e6) });
