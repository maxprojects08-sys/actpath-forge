// Retrieval parity: native relate-db (Python) vs the local engine (Relate WASM
// in a worker + Pyodide), on the same texts, with exact JSON equality of every
// row (ids and float scores). Offline. Run from the repository root:
//   node forge/engine/retrieval-parity.mjs [--python .venv/bin/python] [--count 250]
//     [--native native.json] [--save-local local.json] [--output report.json]
// Exits non-zero on any structural difference (ids, order, rows, non-float
// values). Float-only differences are reported per field with their size.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { engineForEvaluation } from '../src/engine/local.js';

const args = process.argv.slice(2);
const arg = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const python = arg('--python', 'python');
const count = arg('--count', '250');
const output = arg('--output', 'forge/engine/results/retrieval-parity.json');
const probe = new URL('./retrieval_parity.py', import.meta.url);
const scratch = mkdtempSync(join(tmpdir(), 'actpath-retrieval-'));
globalThis.fetch = () => { throw new Error('network access forbidden during retrieval parity'); };
const env = { ...process.env, ACTPATH_RATE_PER_MINUTE: '0' };
try {
  const textsFile = join(scratch, 'texts.json');
  const nativeFile = join(scratch, 'native.json');
  // --native FILE reuses an earlier native run (same texts); --save-local FILE keeps the local rows.
  let started = performance.now();
  if (!arg('--native')) {
    execFileSync(python, [probe.pathname, 'texts', textsFile, '--count', count], { env, stdio: 'inherit' });
    execFileSync(python, [probe.pathname, 'run', textsFile, nativeFile], { env, stdio: 'inherit' });
  }
  const nativeMs = performance.now() - started;
  const native = JSON.parse(readFileSync(arg('--native', nativeFile), 'utf8'));
  const texts = native.map(({ text }) => text);

  const { py, metrics } = await engineForEvaluation();
  py.FS.mkdirTree('/engine/eval');
  py.FS.writeFile('/engine/eval/retrieval_parity.py', readFileSync(probe, 'utf8'));
  py.globals.set('PARITY_TEXTS', JSON.stringify(texts));
  started = performance.now();
  const local = JSON.parse(py.runPython(`
import json, sys
sys.path.insert(0, '/engine/eval')
import retrieval_parity
retrieval_parity.run_texts(json.loads(PARITY_TEXTS), '/engine/py/data/ai_act.local')
`));
  const localMs = performance.now() - started;
  if (arg('--save-local')) writeFileSync(arg('--save-local'), JSON.stringify(local));

  const probes = ['hybrid', 'retrieve', 'annex_vector', 'annex_hybrid'];
  const counts = Object.fromEntries(probes.map((name) => [name, { compared: 0, identical: 0, rows: 0 }]));
  const differences = [];
  // A difference is classified: does it change ids, order or any non-float
  // field (structural), or only float values, and in which fields by how much?
  let structural = 0;
  let maxScoreDifference = 0;
  let maxRelativeDifference = 0;
  const floatFields = {};
  const shape = (value) => Array.isArray(value) ? value.map(shape)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
      : typeof value === 'number' && !Number.isInteger(value) ? 'float' : value;
  const floats = (a, b, key = '') => {
    if (typeof a === 'number' && typeof b === 'number') {
      if (a !== b) {
        floatFields[key] = (floatFields[key] ?? 0) + 1;
        maxScoreDifference = Math.max(maxScoreDifference, Math.abs(a - b));
        maxRelativeDifference = Math.max(maxRelativeDifference, Math.abs(a - b) / Math.max(Math.abs(a), Number.MIN_VALUE));
      }
    } else if (Array.isArray(a)) a.forEach((item, i) => floats(item, b?.[i], key));
    else if (a && typeof a === 'object') for (const [k, item] of Object.entries(a)) floats(item, b?.[k], k);
  };
  if (native.length !== local.length) throw new Error('Result counts differ');
  native.forEach((expected, index) => {
    const actual = local[index];
    if (expected.text !== actual.text) throw new Error('Text order differs at ' + index);
    for (const name of probes) {
      const stats = counts[name];
      stats.compared++;
      const rows = expected[name]?.candidates ?? expected[name];
      stats.rows += Array.isArray(rows) ? rows.length : 0;
      if (JSON.stringify(expected[name]) === JSON.stringify(actual[name])) stats.identical++;
      else {
        if (JSON.stringify(shape(expected[name])) !== JSON.stringify(shape(actual[name]))) structural++;
        else floats(expected[name], actual[name]);
        differences.push({ index, text: expected.text, probe: name, expected: expected[name], actual: actual[name] });
      }
    }
  });
  const identical = differences.length === 0;
  const report = {
    texts: texts.length, probes, counts, identical, differences: differences.length,
    // Differences that change ids, order, row count or any non-float value.
    structuralDifferences: structural,
    floatOnlyDifferences: { fields: floatFields, maxAbsolute: maxScoreDifference, maxRelative: maxRelativeDifference },
    nativeMs: Math.round(nativeMs), localMs: Math.round(localMs), engine: metrics, node: process.version,
    firstDifferences: differences.slice(0, 5),
  };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ texts: report.texts, counts, identical, differences: report.differences,
    structuralDifferences: structural, floatOnlyDifferences: report.floatOnlyDifferences }));
  if (structural) process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
