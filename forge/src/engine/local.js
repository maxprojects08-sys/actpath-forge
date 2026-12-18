// A warm Forge instance owns one read-only graph and interpreter. Every runtime
// dependency is bundled by build-engine.mjs; there are no external service calls.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MessageChannel, Worker, receiveMessageOnPort } from 'node:worker_threads';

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

const yieldToEventLoop = () => new Promise((resolve) => setImmediate(resolve));

// Python start-up does not need the graph, so it runs while the graph loads:
// Pyodide's WebAssembly compilation and file reads proceed between load steps.
async function startPython(root, manifest) {
  const started = performance.now();
  const indexURL = join(root, 'pyodide') + '/';
  const { loadPyodide } = await import(/* webpackIgnore: true */ pathToFileURL(join(indexURL, 'pyodide.mjs')).href);
  const py = await loadPyodide({ indexURL, packageBaseUrl: indexURL, packageCacheDir: indexURL });
  const quiet = { messageCallback: () => {} };
  await py.loadPackage(manifest.roots, quiet);
  await py.loadPackage(join(indexURL, manifest.multipart), quiet);
  // Bytecode compiled at build time from the same verified wheels (unchecked
  // hash pycs), so imports skip compiling pydantic/fastapi on every cold start.
  const site = py.runPython("import sysconfig; sysconfig.get_paths()['purelib']");
  py.unpackArchive(new Uint8Array(readFileSync(join(indexURL, manifest.bytecode.file))), 'zip', { extractDir: site });
  py.FS.mkdirTree('/engine/py');
  py.FS.mount(py.FS.filesystems.NODEFS, { root: join(root, 'py') }, '/engine/py');
  py.runPython("import sys; sys.path.insert(0, '/engine/py'); import fastapi, pydantic, starlette");
  return { py, pythonLoadMs: performance.now() - started };
}

function readPlan(root) {
  const plan = JSON.parse(readFileSync(join(root, 'graph.json'), 'utf8'));
  if (plan.version !== 2) throw failure(503, 'Local legal graph plan has an unsupported format.');
  return plan;
}

// In-thread graph load (fallback when a worker thread is unavailable). It yields
// between steps so Python start-up can interleave with it.
async function loadGraphInThread(root) {
  const started = performance.now();
  const relate = await import(/* webpackIgnore: true */ pathToFileURL(join(root, 'relate/relate.js')).href);
  relate.initSync({ module: readFileSync(join(root, 'relate/relate_bg.wasm')) });
  const plan = readPlan(root);
  const db = new relate.RelateDb(false, 'hybrid-search');
  try {
    // The parameter text is passed verbatim, exactly as export_graph.py wrote it.
    for (const [query, params] of plan.steps) {
      if (JSON.parse(db.execute(query, params)).error) throw failure(503, 'Local legal graph could not be loaded.');
      await yieldToEventLoop();
    }
  } catch (error) {
    db.free();
    throw error;
  }
  return { execute: (query, params) => db.execute(query, params), free: () => db.free(),
    graphLoadMs: performance.now() - started, graphThread: 'main' };
}

// The graph lives in a worker thread so that it loads in parallel with Python.
// Python's reads stay synchronous: the main thread posts the query, blocks on
// Atomics.wait and takes the reply with receiveMessageOnPort. The worker runs
// the same Relate WASM build and the same plan; only the thread differs.
const GRAPH_WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { root, flag, port } = workerData;
  const signal = new Int32Array(flag);
  const relate = await import(/* webpackIgnore: true */ pathToFileURL(join(root, 'relate/relate.js')).href);
  relate.initSync({ module: readFileSync(join(root, 'relate/relate_bg.wasm')) });
  const started = performance.now();
  const plan = JSON.parse(readFileSync(join(root, 'graph.json'), 'utf8'));
  if (plan.version !== 2) throw new Error('Local legal graph plan has an unsupported format.');
  const db = new relate.RelateDb(false, 'hybrid-search');
  for (const [query, params] of plan.steps) {
    if (JSON.parse(db.execute(query, params)).error) throw new Error('Local legal graph could not be loaded.');
  }
  port.on('message', ({ query, params }) => {
    let reply;
    try { reply = { result: db.execute(query, params) }; } catch (error) { reply = { error: String(error && error.message || error) }; }
    port.postMessage(reply);
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  });
  parentPort.postMessage({ ready: true, graphLoadMs: performance.now() - started });
})().catch((error) => parentPort.postMessage({ ready: false, message: String(error && error.message || error) }));
`;
const QUERY_TIMEOUT_MS = 60000;

function loadGraphInWorker(root, onExit) {
  const signal = new Int32Array(new SharedArrayBuffer(4));
  const { port1, port2 } = new MessageChannel();
  const worker = new Worker(GRAPH_WORKER, { eval: true, workerData: { root, flag: signal.buffer, port: port2 },
    transferList: [port2] });
  let alive = true;
  const host = {
    graphThread: 'worker',
    execute(query, params) {
      if (!alive) throw new Error('Local legal graph worker stopped.');
      Atomics.store(signal, 0, 0);
      port1.postMessage({ query, params });
      if (Atomics.wait(signal, 0, 0, QUERY_TIMEOUT_MS) === 'timed-out') throw new Error('Local legal graph did not answer.');
      const reply = receiveMessageOnPort(port1)?.message;
      if (!reply) throw new Error('Local legal graph returned no reply.');
      if (reply.error) throw new Error(reply.error);
      return reply.result;
    },
    free() {
      alive = false;
      port1.close();
      worker.terminate();
    },
  };
  return new Promise((resolve, reject) => {
    worker.once('message', (message) => {
      if (!message.ready) return reject(failure(503, message.message));
      host.graphLoadMs = message.graphLoadMs;
      worker.unref();
      port1.unref();
      resolve(host);
    });
    worker.once('error', reject);
    worker.once('exit', () => {
      alive = false;
      reject(failure(503, 'Local legal graph worker exited.'));
      if (host.graphLoadMs !== undefined) onExit();
    });
  });
}

async function loadGraph(root, onExit) {
  try {
    return await loadGraphInWorker(root, onExit);
  } catch {
    return loadGraphInThread(root);
  }
}

async function initialize() {
  const started = performance.now();
  const root = bundleDirectory();
  const manifest = JSON.parse(readFileSync(join(root, 'bundle.json'), 'utf8'));
  const check = (path, expected) => {
    if (digestFile(join(root, path)) !== expected) throw failure(503, 'Local engine bundle integrity check failed.');
  };
  check('graph.json', manifest.graphSha256);
  check('py/data/ai_act.json', manifest.sourceSha256);
  for (const [file, digest] of Object.entries(manifest.wheels)) check(join('pyodide', file), digest);
  check(join('pyodide', manifest.bytecode.file), manifest.bytecode.sha256);
  const marker = readFileSync(join(root, 'py/data/ai_act.local'), 'utf8').trim();
  if (marker !== manifest.nativeStoreSha256) throw failure(503, 'Local graph fingerprint differs.');
  const python = startPython(root, manifest);
  python.catch(() => {}); // a graph failure must not leave an unhandled rejection
  // If the worker dies after start-up, the next request starts a new engine.
  const state = { stopped: false };
  const graph = await loadGraph(root, () => { state.stopped = true; });
  try {
    const { py, pythonLoadMs } = await python;
    py.registerJsModule('actpath_relate_host', {
      execute: (query, params) => graph.execute(query, params ?? null),
      store_path: '/engine/py/data/ai_act.local',
    });
    py.runPython('import entry');
    return { state, py, classify: py.runPython('entry.classify'), health: py.runPython('entry.health'),
      metrics: { graphLoadMs: graph.graphLoadMs, graphThread: graph.graphThread, pythonLoadMs,
        initializeMs: performance.now() - started } };
  } catch (error) {
    graph.free();
    throw error;
  }
}

function engine() {
  // A stopped graph worker (crash, out of memory) invalidates the warm instance.
  if (warm?.settled?.state.stopped) warm = undefined;
  if (!warm) {
    const pending = initialize().catch((error) => {
      if (warm === pending) warm = undefined;
      throw error.status ? error : failure(503, 'Local legal engine could not initialize.');
    });
    pending.then((instance) => { pending.settled = instance; }, () => {});
    warm = pending;
  }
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

// Optional: start the engine ahead of the first request and run one read-only
// classification, so lazily built Python indexes exist before a user asks.
// Safe to call repeatedly; it reuses the singleton. Nothing calls it by default.
export async function warmUp() {
  const instance = await engine();
  if (!instance.warmed) {
    instance.warmed = true;
    instance.classify(JSON.stringify({ description: 'Warm-up: a chatbot that answers customer questions.' }));
  }
}

export async function engineMetrics() {
  return { ...(await engine()).metrics };
}

// Evaluation only (forge/engine/retrieval-parity.mjs): the warm interpreter, to
// run the native retrieval probe against the exact engine the routes use.
export async function engineForEvaluation() {
  const { py, metrics } = await engine();
  return { py, metrics: { ...metrics } };
}
