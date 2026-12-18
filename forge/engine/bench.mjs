// Local engine timing: cold first answer, warm classify latency and RSS.
// Run in a fresh process (cold start is only meaningful once per process):
//   node forge/engine/bench.mjs [--calls 30] [--output file.json]
// Requires forge/engine/build (node forge/scripts/build-engine.mjs). Offline.
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const arg = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const calls = Number(arg('--calls', '30'));
const output = arg('--output');
globalThis.fetch = () => { throw new Error('network access forbidden during local engine bench'); };

const oracle = JSON.parse(readFileSync(new URL('./native-oracle.json', import.meta.url), 'utf8'));
const bodies = oracle.cases.map(({ body }) => body);
const started = performance.now();
const { localCall, engineMetrics } = await import('../src/engine/local.js');
await localCall('/api/forge/classify', { method: 'POST', body: bodies[0] });
const coldFirstAnswerMs = performance.now() - started;
const warm = [];
for (let i = 0; i < calls; i++) {
  const body = bodies[(i + 1) % bodies.length];
  const start = performance.now();
  await localCall('/api/forge/classify', { method: 'POST', body });
  warm.push(performance.now() - start);
}
const sorted = [...warm].sort((a, b) => a - b);
const pick = (q) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
const round = (value) => Math.round(value);
const report = {
  node: process.version,
  coldFirstAnswerMs: round(coldFirstAnswerMs),
  metrics: Object.fromEntries(Object.entries(await engineMetrics()).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])),
  warmCalls: calls,
  warmP50Ms: round(pick(0.5)),
  warmP95Ms: round(pick(0.95)),
  warmMaxMs: round(sorted.at(-1)),
  rssMB: round(process.memoryUsage().rss / 1e6),
};
console.log(JSON.stringify(report));
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
