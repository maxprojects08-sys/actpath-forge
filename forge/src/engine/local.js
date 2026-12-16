// A warm Forge instance owns one read-only graph and interpreter. Every runtime
// dependency is bundled by build-engine.mjs; there are no external service calls.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

let warm;
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const failure = (status, message) => Object.assign(new Error(message), { status });
const digestFile = (file) => hash(readFileSync(file));

function bundleDirectory() {
  const candidates = [
    resolve(process.cwd(), 'engine/build'),
    fileURLToPath(new URL('../../engine/build/', import.meta.url)),
  ];
  const found = candidates.find((candidate) => existsSync(join(candidate, 'bundle.json')));
  if (!found) throw failure(503, 'Local legal engine bundle is missing.');
  return found;
}

async function initialize() {
  const root = bundleDirectory();
  const manifest = JSON.parse(readFileSync(join(root, 'bundle.json'), 'utf8'));
  const check = (path, expected) => {
    if (digestFile(join(root, path)) !== expected) throw failure(503, 'Local engine bundle integrity check failed.');
  };
  check('graph.json', manifest.graphSha256);
  check('py/data/ai_act.json', manifest.sourceSha256);
  for (const [file, digest] of Object.entries(manifest.wheels)) check(join('pyodide', file), digest);
  const marker = readFileSync(join(root, 'py/data/ai_act.local'), 'utf8').trim();
  if (marker !== manifest.nativeStoreSha256) throw failure(503, 'Local graph fingerprint differs.');
  const relate = await import(pathToFileURL(join(root, 'relate/relate.js')).href);
  relate.initSync({ module: readFileSync(join(root, 'relate/relate_bg.wasm')) });
  let started = performance.now();
  const db = new relate.RelateDb(false, 'hybrid-search');
  try {
    for (const statement of JSON.parse(readFileSync(join(root, 'graph.json'), 'utf8'))) {
      const result = JSON.parse(db.execute(statement, null));
      if (result.error) throw failure(503, 'Local legal graph could not be loaded.');
    }
    const graphLoadMs = performance.now() - started;
    started = performance.now();
    const indexURL = join(root, 'pyodide') + '/';
    const { loadPyodide } = await import(pathToFileURL(join(indexURL, 'pyodide.mjs')).href);
    const py = await loadPyodide({ indexURL, packageBaseUrl: indexURL, packageCacheDir: indexURL });
    const quiet = { messageCallback: () => {} };
    await py.loadPackage(manifest.roots, quiet);
    await py.loadPackage(join(indexURL, manifest.multipart), quiet);
    py.FS.mkdirTree('/engine/py');
    py.FS.mount(py.FS.filesystems.NODEFS, { root: join(root, 'py') }, '/engine/py');
    py.registerJsModule('actpath_relate_host', {
      execute: (query, params) => db.execute(query, params ?? null),
      store_path: '/engine/py/data/ai_act.local',
    });
    py.runPython("import sys; sys.path.insert(0, '/engine/py'); import entry");
    return { classify: py.runPython('entry.classify'), health: py.runPython('entry.health'),
      metrics: { graphLoadMs, pythonLoadMs: performance.now() - started } };
  } catch (error) {
    db.free();
    throw error;
  }
}

function engine() {
  if (!warm) warm = initialize().catch((error) => {
    warm = undefined;
    throw error.status ? error : failure(503, 'Local legal engine could not initialize.');
  });
  return warm;
}

export async function localCall(path, { method = 'GET', body } = {}) {
  const classify = path === '/api/forge/classify' && method === 'POST';
  const health = path === '/api/health' && method === 'GET';
  if (!classify && !health) throw failure(404, 'Local API route or method not supported.');
  const payload = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  if (classify && Buffer.byteLength(payload, 'utf8') > 65536) throw failure(413, 'Request body too large.');
  const instance = await engine();
  const response = JSON.parse(classify ? instance.classify(payload) : instance.health());
  if (!response.ok) throw failure(response.status, response.message);
  return response.value;
}

export async function engineMetrics() {
  return { ...(await engine()).metrics };
}
