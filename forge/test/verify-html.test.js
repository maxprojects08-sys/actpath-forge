// The browser verifier (verify/verify.html) gives the same answers as the command-line verifier on the same files.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evidenceRows, toCsv } from '../src/evidence.js';
import { appendDecision, setDecisionStore } from '../src/decisions.js';
import { verifyCsv as cliVerify } from '../scripts/verify-evidence.mjs';
import { signExport, verifyTrailer } from '../src/signing.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = readFileSync(join(root, 'verify/verify.html'), 'utf8');
const code = page.slice(page.indexOf('// BEGIN verifier'), page.indexOf('// END verifier'));
const browser = await import(`data:text/javascript,${encodeURIComponent(`${code}\nexport { verifyCsv, verifyTrailer, entryHash, parseCsv };`)}`);

let logs;
beforeEach(() => {
  logs = new Map();
  setDecisionStore({ get: async (k) => structuredClone(logs.get(k)), set: async (k, v) => { logs.set(k, structuredClone(v)); } });
});

async function exportCsv() {
  await appendDecision('issue', '101', { action: 'saved', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk', textHash: 'h1' });
  await appendDecision('issue', '101', { action: 'edited', riskLabel: 'HIGH-RISK', textHash: 'h2', note: 'Re-check of the new text: HIGH-RISK' });
  await appendDecision('issue', '101', { action: 'reviewed', riskLabel: 'HIGH-RISK', textHash: 'h2' });
  await appendDecision('issue', '101', { action: 'saved', riskLabel: 'HIGH-RISK', textHash: 'h2' });
  return toCsv(await evidenceRows({
    jira: { ok: true, issues: [
      { key: 'PLAT-1', id: '101', summary: 'CV ranker, "v2"', riskLabel: 'HIGH-RISK', textHash: 'h2' },
      { key: 'PLAT-2', id: '102', summary: '=cmd', riskLabel: 'MINIMAL', textHash: 'z' },
    ] },
    confluence: { ok: true, pages: [] },
  }));
}

const same = async (csv) => assert.deepEqual(await browser.verifyCsv(csv), cliVerify(csv));

test('the page is self-contained: no external script, style or request', () => {
  assert.doesNotMatch(page, /<script[^>]+src=|<link[^>]+href=|fetch\(|XMLHttpRequest|https?:\/\/(?!www\.w3)/);
  assert.match(page, /default-src 'none'/);
});

test('an untouched export verifies the same way in the browser and on the command line', async () => {
  const csv = await exportCsv();
  await same(csv);
  assert.deepEqual((await browser.verifyCsv(csv)).map((r) => r.status), ['ok', 'no-log']);
});

test('one changed character is caught by both verifiers, with the same message', async () => {
  const csv = await exportCsv();
  const forged = csv.replace('""action"":""edited"",""actor"":""user"",""riskLabel"":""HIGH-RISK""', '""action"":""edited"",""actor"":""user"",""riskLabel"":""MINIMAL""');
  assert.notEqual(forged, csv);
  await same(forged);
  assert.match((await browser.verifyCsv(forged))[0].problems.join(' '), /entry 2 was changed/);
  const relabelled = csv.replace(/\r\nJira,PLAT-1,"CV ranker, ""v2""",([^,]*),HIGH-RISK/, '\r\nJira,PLAT-1,"CV ranker, ""v2""",$1,MINIMAL');
  assert.notEqual(relabelled, csv);
  await same(relabelled);
});

test('a file that is not an evidence export is refused', async () => {
  await assert.rejects(browser.verifyCsv('a,b\n1,2\n'), /not an ActPath evidence export/);
});

test('both verifiers distinguish signed, broken, mismatched and unsigned evidence', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const key = publicKey.export({ type: 'spki', format: 'pem' });
  const csv = await exportCsv();
  const signed = `${csv}${signExport(csv, privateKey)}\r\n`;
  for (const [file, status] of [[signed, 'valid'], [csv, 'unsigned'], [signed.replace('CV ranker', 'CV sorter'), 'invalid']]) {
    await same(file);
    const result = await browser.verifyTrailer(file, key);
    assert.deepEqual(result, verifyTrailer(file, key));
    assert.equal(result.status, status);
  }
  const broken = signed.replace('Re-check of the new text: HIGH-RISK', 'Edited evidence');
  assert.notEqual(broken, signed);
  await same(broken);
  assert.equal((await browser.verifyCsv(broken))[0].status, 'failed');
});
