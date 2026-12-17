// After build-engine.mjs: PYTHON=python node forge/engine/check-retrieval.mjs
// No bundle skip, tolerance, rounding, re-ranking or network fallback.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGraph } from './build/graph-worker.mjs';

globalThis.fetch = () => { throw new Error('Offline retrieval gate'); };
const manifest = JSON.parse(readFileSync(new URL('./build/bundle.json', import.meta.url)));
const native = JSON.parse(execFileSync(process.env.PYTHON || 'python',
  [fileURLToPath(new URL('./retrieval_oracle.py', import.meta.url))], { maxBuffer: 8 * 1024 * 1024 }));
assert.equal(native.cases.length, 100);
const db = await loadGraph(manifest.graphSha256);
function run(query, params) {
  const result = JSON.parse(db.execute(query, params ? JSON.stringify(params) : null));
  assert.equal(result.error, null);
  return result.rows;
}
try {
  const digest = createHash('sha256');
  const vectors = run('MATCH (n:LegalNode) RETURN n.embedding AS v ORDER BY id(n)');
  for (const { v } of vectors) {
    assert.equal(v.type, 'FLOAT32');
    const bytes = Buffer.alloc(v.dim * 4);
    v.values.forEach((value, i) => bytes.writeFloatLE(value, 4 * i));
    digest.update(bytes);
  }
  assert.equal(digest.digest('hex'), native.vectors, 'Stored FLOAT32 coordinates or node order changed');
  let hits = 0;
  for (const [i, { hybrid, annex, params }] of native.cases.entries()) {
    const fused = run(native.hybrid, params).map(row => [row.id, row.rrf_score]);
    assert.deepEqual(fused, hybrid, 'Hybrid WRRF id/score drift at text ' + i);
    const vector = run(native.annex, { embedding: params.embedding, candidate_limit: 200 });
    assert.deepEqual(vector.map(row => [row.id, row.vector_score]), annex, 'Annex III id/score drift at text ' + i);
    hits += fused.length + vector.length;
  }
  console.log(`Exact: ${vectors.length} FLOAT32 vectors, 100 hybrid + 100 Annex III searches, ${hits} ordered id/score pairs`);
} finally {
  db.free();
}
