// The standalone verifier re-checks an evidence export's decision logs outside Jira, with the same hashes.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evidenceRows, toCsv } from '../src/evidence.js';
import { appendDecision, entryHash as appHash, setDecisionStore } from '../src/decisions.js';
import { entryHash, parseCsv, verifyCsv } from '../scripts/verify-evidence.mjs';
import { signExport } from '../src/signing.js';

let logs;
beforeEach(() => {
  logs = new Map();
  setDecisionStore({ get: async (k) => structuredClone(logs.get(k)), set: async (k, v) => { logs.set(k, structuredClone(v)); } });
});

const register = () => ({
  jira: { ok: true, issues: [
    { key: 'PLAT-1', id: '101', summary: 'CV ranker, "v2"', riskLabel: 'HIGH-RISK', textHash: 'h2', articles: ['Article 26'] },
    { key: 'PLAT-2', id: '102', summary: '=cmd', riskLabel: 'MINIMAL', textHash: 'z' },
  ] },
  confluence: { ok: true, pages: [] },
});

async function exportCsv() {
  await appendDecision('issue', '101', { action: 'saved', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk', textHash: 'h1' });
  await appendDecision('issue', '101', { action: 'edited', riskLabel: 'HIGH-RISK', textHash: 'h2', note: 'Re-check of the new text: HIGH-RISK' });
  await appendDecision('issue', '101', { action: 'saved', riskLabel: 'HIGH-RISK', textHash: 'h2' });
  return toCsv(await evidenceRows(register()));
}

test('the verifier hashes entries exactly like the app', async () => {
  const entry = await appendDecision('page', '5', { action: 'saved', riskLabel: 'MINIMAL', textHash: 't', note: 'n' });
  assert.equal(await entryHash(entry), appHash(entry));
  assert.equal(await entryHash(entry), entry.hash);
});

test('an untouched export verifies; a row without a log is reported as such', async () => {
  const results = await verifyCsv(await exportCsv());
  assert.deepEqual(results.map((r) => [r.id, r.status]), [['PLAT-1', 'ok'], ['PLAT-2', 'no-log']]);
  assert.equal(results[0].entries, 3);
});

test('editing a verdict in the file, or the log inside it, is caught', async () => {
  const csv = await exportCsv();
  const relabelled = csv.replace(/\r\nJira,PLAT-1,"CV ranker, ""v2""",([^,]*),HIGH-RISK/, '\r\nJira,PLAT-1,"CV ranker, ""v2""",$1,MINIMAL');
  assert.notEqual(relabelled, csv);
  assert.match((await verifyCsv(relabelled))[0].problems.join(' '), /row says MINIMAL, the last recorded save says HIGH-RISK/);
  const forged = csv.replace('""action"":""edited"",""actor"":""user"",""riskLabel"":""HIGH-RISK""', '""action"":""edited"",""actor"":""user"",""riskLabel"":""MINIMAL""');
  assert.notEqual(forged, csv);
  assert.match((await verifyCsv(forged))[0].problems.join(' '), /entry 2 was changed/);
});

test('the CSV parser handles quotes, commas, CRLF and the BOM', () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, ""y""",2\r\n'), [['a', 'b'], ['x, "y"', '2']]);
});

test('the command line distinguishes signed, broken, mismatched and unsigned exports', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'actpath-verify-'));
  const good = join(dir, 'good.csv');
  const csv = await exportCsv();
  writeFileSync(good, csv);
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const key = join(dir, 'public.pem');
  writeFileSync(key, publicKey.export({ type: 'spki', format: 'pem' }));
  const trailer = signExport(csv, privateKey);
  const run = (file) => execFileSync(process.execPath, ['scripts/verify-evidence.mjs', file, `--key=${key}`], { encoding: 'utf8' });
  assert.throws(() => run(good), (e) => e.status === 3 && /UNSIGNED/.test(e.stdout));
  writeFileSync(good, `${csv}${trailer}\r\n`);
  const out = run(good);
  assert.match(out, /OK +PLAT-1 +3 entries/);
  assert.match(out, /1 of 1 decision logs verified\./);
  const bad = join(dir, 'bad.csv');
  writeFileSync(bad, csv.replace('""action"":""edited"",""actor"":""user"",""riskLabel"":""HIGH-RISK""', '""action"":""edited"",""actor"":""user"",""riskLabel"":""MINIMAL""'));
  assert.throws(() => run(bad), (e) => e.status === 1 && /FAILED +PLAT-1/.test(e.stdout));
  writeFileSync(bad, `${csv.replace('CV ranker', 'CV sorter')}${trailer}\r\n`);
  assert.throws(() => run(bad), (e) => e.status === 2 && /SHA-256 mismatch/.test(e.stderr));
});
