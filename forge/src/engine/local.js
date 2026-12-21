// A warm Forge instance owns one read-only graph and interpreter. Every runtime
// dependency is bundled by build-engine.mjs; there are no external service calls.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';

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

// Graph construction and Python imports are both CPU-bound. Promise.all alone
// cannot overlap them on the same thread. Keep the graph in its own isolate
// after startup: the WASM handle cannot be transferred between isolates.
function startGraph(root, digest, invalidate) {
  const started = performance.now();
  const { port1: port, port2: channel } = new MessageChannel();
  const signal = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
  const worker = new Worker(join(root, 'graph-worker.mjs'), {
    workerData: { digest, channel, signal }, transferList: [channel], env: {}, execArgv: [],
  });
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    port.close();
    void worker.terminate();
  }
  const ready = new Promise((resolve, reject) => {
    worker.once('message', () => {
      worker.unref();
      resolve(performance.now() - started);
    });
    const lost = () => {
      if (!closed) {
        close();
        invalidate();
      }
      reject(failure(503, 'Local legal graph could not be loaded.'));
    };
    worker.on('error', lost);
    worker.once('exit', lost);
  });
  // A call into the Python shim is synchronous, so only one query is ever
  // outstanding. The worker enqueues the reply *before* signalling completion.
  function execute(query, params) {
    if (closed) throw failure(503, 'Local legal graph is unavailable.');
    Atomics.store(signal, 0, 0);
    port.postMessage([query, params ?? null]);
    const status = Atomics.wait(signal, 0, 0, 15000);
    const reply = status !== 'timed-out' && receiveMessageOnPort(port);
    if (!reply) {
      // Do not let a late response reach a different request.
      close();
      invalidate();
      throw failure(503, 'Local legal graph did not respond.');
    }
    return reply.message;
  }
  return { ready, execute, close };
}

async function startPython(root, manifest, execute) {
  const started = performance.now();
  const indexURL = join(root, 'pyodide') + '/';
  const { loadPyodide } = await import(pathToFileURL(join(indexURL, 'pyodide.mjs')).href);
  const snapshot = readFileSync(join(root, 'stdlib.gz'));
  if (hash(snapshot) !== manifest.snapshotSha256) throw failure(503, 'Local Python snapshot integrity check failed.');
  const py = await loadPyodide({ indexURL, packageBaseUrl: indexURL, packageCacheDir: indexURL,
    _loadSnapshot: gunzipSync(snapshot) });
  const quiet = { messageCallback: () => {} };
  await py.loadPackage(manifest.roots, quiet);
  await py.loadPackage(join(indexURL, manifest.multipart), quiet);
  py.FS.mkdirTree('/engine/py');
  py.FS.mount(py.FS.filesystems.NODEFS, { root: join(root, 'py') }, '/engine/py');
  py.registerJsModule('actpath_relate_host', { execute, store_path: '/engine/py/data/ai_act.local' });
  py.runPython("import sys; sys.path.insert(0, '/engine/py'); import entry");
  return { classify: py.runPython('entry.classify'), health: py.runPython('entry.health'),
    pythonLoadMs: performance.now() - started };
}

async function initialize(invalidate) {
  const root = bundleDirectory();
  const manifest = JSON.parse(readFileSync(join(root, 'bundle.json'), 'utf8'));
  const check = (path, expected) => {
    if (digestFile(join(root, path)) !== expected) throw failure(503, 'Local engine bundle integrity check failed.');
  };
  if (manifest.version !== 2) throw failure(503, 'Rebuild the local legal engine bundle.');
  check('py/data/ai_act.json', manifest.sourceSha256);
  for (const [file, digest] of Object.entries(manifest.wheels)) check(join('pyodide', file), digest);
  const marker = readFileSync(join(root, 'py/data/ai_act.local'), 'utf8').trim();
  if (marker !== manifest.nativeStoreSha256) throw failure(503, 'Local graph fingerprint differs.');
  const graph = startGraph(root, manifest.graphSha256, invalidate);
  try {
    const [graphLoadMs, { classify, health, pythonLoadMs }] = await Promise.all([
      graph.ready, startPython(root, manifest, graph.execute),
    ]);
    return { classify, health, metrics: { graphLoadMs, pythonLoadMs } };
  } catch (error) {
    graph.close();
    throw error;
  }
}

function engine() {
  if (!warm) {
    // A late worker exit must not discard a newer, healthy instance.
    const invalidate = () => { if (warm === current) warm = undefined; };
    const current = initialize(invalidate).catch((error) => {
      invalidate();
      throw error.status ? error : failure(503, 'Local legal engine could not initialize.');
    });
    warm = current;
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

export async function engineMetrics() {
  return { ...(await engine()).metrics };
}
