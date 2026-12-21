import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { localCall, engineMetrics } from '../src/engine/local.js';

const budget = process.env.ACTPATH_VERIFY_LATENCY === '1';
const build = new URL('../engine/build/bundle.json', import.meta.url);
const noBundle = !budget && !existsSync(fileURLToPath(build)) && 'engine/build absent; run scripts/build-engine.mjs first';
const oracle = JSON.parse(readFileSync(new URL('../engine/native-oracle.json', import.meta.url), 'utf8'));
const canonical = (value) => JSON.stringify(value, (key, item) =>
  item !== null && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]]))
    : item);

test('reference fingerprint identifies the committed native store', () => {
  const expected = readFileSync(new URL('../../data/ai_act.rl.sha256', import.meta.url), 'utf8').trim().split(/\s+/)[0];
  const actual = createHash('sha256').update(readFileSync(new URL('../../data/ai_act.rl', import.meta.url))).digest('hex');
  assert.equal(actual, expected);
  assert.equal(oracle.nativeStoreSha256, expected);
});

test('local engine: complete canonical JSON parity with 20 native responses, offline', { skip: noBundle }, async (t) => {
  const fetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('network access forbidden during local engine test'); };
  try {
    // No warm-up: include the entire graph/interpreter start in the first
    // real classification. A simultaneous metrics read shares that startup.
    const first = oracle.cases[0];
    const started = performance.now();
    const [cold, metrics] = await Promise.all([
      localCall('/api/forge/classify', { method: 'POST', body: first.body }), engineMetrics(),
    ]);
    const firstAnswerMs = performance.now() - started;
    assert.equal(canonical(cold), canonical(first.result), first.id);
    assert.equal(canonical(await localCall('/api/health')), canonical(oracle.health));
    assert.deepEqual(await engineMetrics(), metrics);
    const timings = [];
    for (const { id, body, result } of oracle.cases) {
      const start = performance.now();
      const actual = await localCall('/api/forge/classify', { method: 'POST', body });
      timings.push(performance.now() - start);
      assert.equal(canonical(actual), canonical(result), id);
      t.diagnostic(`${id}: ${Math.round(timings.at(-1))} ms`);
    }
    await assert.rejects(localCall('/api/forge/classify', { method: 'POST', body: {} }),
      (error) => error.status === 422 && /description/.test(error.message));
    await assert.rejects(localCall('/api/other'), (error) => error.status === 404);
    const warmP95Ms = timings.sort((a, b) => a - b)[Math.ceil(timings.length * 0.95) - 1];
    t.diagnostic(JSON.stringify({ ...metrics, firstAnswerMs, warmP95Ms }));
    // Opt in on an idle Node 24 host, not a loaded shared CI runner.
    if (budget) {
      assert.equal(process.versions.node.split('.')[0], '24');
      assert.ok(firstAnswerMs < 8000, `First answer took ${firstAnswerMs} ms`);
      assert.ok(warmP95Ms < 2500, `Warm p95 was ${warmP95Ms} ms`);
    }
    t.diagnostic(`RSS: ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
  } finally {
    globalThis.fetch = fetch;
  }
});

test('graph loader refuses a wrong digest and a silently missing edge', { skip: noBundle }, async () => {
  const { loadGraph } = await import(new URL('graph-worker.mjs', build));
  const packed = gzipSync(JSON.stringify({ nodes: 1, edges: 1, plan: [
    ['CREATE (:LegalNode {id: "a"})', null],
    ['MATCH (a:LegalNode {id: "a"}), (b:LegalNode {id: "absent"}) CREATE (a)-[:LINKS]->(b)', null],
  ] }));
  await assert.rejects(loadGraph('wrong', packed), /Wrong graph digest/);
  const digest = createHash('sha256').update(packed).digest('hex');
  await assert.rejects(loadGraph(digest, packed), /Incomplete graph/);
});
