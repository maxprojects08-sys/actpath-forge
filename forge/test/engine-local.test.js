import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { localCall, engineMetrics } from '../src/engine/local.js';

const build = new URL('../engine/build/bundle.json', import.meta.url);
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

test('local engine: complete canonical JSON parity with 20 native responses, offline', {
  skip: !existsSync(fileURLToPath(build)) && 'engine/build absent; run scripts/build-engine.mjs first',
}, async (t) => {
  const fetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('network access forbidden during local engine test'); };
  try {
    const started = performance.now();
    const health = await localCall('/api/health');
    assert.equal(canonical(health), canonical(oracle.health));
    t.diagnostic(JSON.stringify({ ...await engineMetrics(), firstHealthMs: performance.now() - started }));
    for (const { id, body, result } of oracle.cases) {
      const start = performance.now();
      const actual = await localCall('/api/forge/classify', { method: 'POST', body });
      assert.equal(canonical(actual), canonical(result), id);
      t.diagnostic(`${id}: ${Math.round(performance.now() - start)} ms`);
    }
    await assert.rejects(localCall('/api/forge/classify', { method: 'POST', body: {} }),
      (error) => error.status === 422 && /description/.test(error.message));
    await assert.rejects(localCall('/api/other'), (error) => error.status === 404);
    t.diagnostic(`RSS: ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
  } finally {
    globalThis.fetch = fetch;
  }
});
