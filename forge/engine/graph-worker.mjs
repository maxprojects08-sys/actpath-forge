// Copied alongside the graph by build-engine.mjs. The same load path is used
// by the offline retrieval gate and by the worker serving the Python shim.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';

export async function loadGraph(expected, packed = readFileSync(new URL('./graph.json.gz', import.meta.url))) {
  if (createHash('sha256').update(packed).digest('hex') !== expected) throw new Error('Wrong graph digest');
  const { nodes, edges, plan } = JSON.parse(gunzipSync(packed));
  const relate = await import('./relate/relate.js');
  relate.initSync({ module: readFileSync(new URL('./relate/relate_bg.wasm', import.meta.url)) });
  const db = new relate.RelateDb(false, 'hybrid-search');
  let createdNodes = 0, createdEdges = 0;
  try {
    for (const [query, params] of plan) {
      const result = JSON.parse(db.execute(query, params));
      if (result.error) throw new Error('Invalid graph batch');
      createdNodes += result.stats.nodes_created;
      createdEdges += result.stats.relationships_created;
    }
    // A missing MATCH can silently skip a relationship, even without an error.
    if (createdNodes !== nodes || createdEdges !== edges) throw new Error('Incomplete graph');
    return db;
  } catch (error) {
    db.free();
    throw error;
  }
}

if (parentPort) {
  globalThis.fetch = () => { throw new Error('Offline graph worker'); };
  const { channel, signal, digest } = workerData;
  const db = await loadGraph(digest);
  channel.on('message', ([query, params]) => {
    try {
      channel.postMessage(db.execute(query, params));
    } finally {
      Atomics.store(signal, 0, 1);
      Atomics.notify(signal, 0);
    }
  });
  parentPort.postMessage('ready');
}
