// Integrity tests, not legal verdicts. All values are synthetic. Sign the
// unmodified export once with a disposable test key; never sign a changed file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMNS, evidenceRows, toCsv } from '../src/evidence.js';
import { withDecision } from '../src/decisions.js';
import { signExport } from '../src/signing.js';
import { verifyCsv, verifyTrailer } from '../verify/evidence-verifier.js';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const other = generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
const issues = ['1', '2', '3'].map(id => ({
  id, key: 'CHECK-' + id, summary: 'Synthetic, "record"\n' + id,
  textHash: id.repeat(64), riskLabel: 'TEST', plainLabel: 'Fixture',
}));
const rows = await evidenceRows({ jira: { ok: true, issues } }, {
  readLog: async (_, id) => {
    let log;
    for (const [i, action] of ['saved', 'edited', 'saved', 'reviewed'].entries()) {
      ({ log } = withDecision(log, {
        action, riskLabel: 'TEST', textHash: id.repeat(64), note: 'Step ' + (i + 1),
      }, new Date(i * 1000)));
    }
    return log;
  },
});
const csv = toCsv(rows);
const trailer = signExport(csv, privateKey) + '\r\n';
const signed = csv + trailer;
const logIndex = COLUMNS.indexOf('Decision log (JSON)');

function changeRows(edit) {
  const copy = structuredClone(rows);
  edit(copy);
  return toCsv(copy) + trailer;
}

function changeLog(edit) {
  return changeRows(copy => {
    const log = JSON.parse(copy[1][logIndex]);
    edit(log.entries);
    copy[1][logIndex] = JSON.stringify(log);
  });
}

// A single signature covers the whole file. Only data independently bound
// to a decision log can be located in a particular CSV row without an original.
async function rejectFile(file) {
  assert.notEqual(file, signed);
  assert.deepEqual(await verifyTrailer(file, pem), { status: 'invalid', reason: 'SHA-256 mismatch' });
}

async function firstBadRow(file, diagnostic) {
  const results = await verifyCsv(file);
  const first = results.find(row => row.status === 'failed');
  assert.equal(first?.row, 3); // Logical CSV row, not a physical line inside a quoted field.
  assert.equal(first.id, 'CHECK-2');
  assert.match(first.problems[0], diagnostic);
}

test('the signed control has three intact, independently chained records', async () => {
  assert.equal((await verifyTrailer(signed, pem)).status, 'valid');
  assert.deepEqual((await verifyCsv(signed)).map(r => [r.row, r.id, r.status, r.entries]),
    [[2, 'CHECK-1', 'ok', 4], [3, 'CHECK-2', 'ok', 4], [4, 'CHECK-3', 'ok', 4]]);
});

const linked = new Map([
  ['Risk level', /last recorded save/],
  ['Text fingerprint (SHA-256)', /text fingerprint/],
  ['Decision log entries', /entry count/],
  ['Latest log hash', /end of the chain/],
  ['Decision log (JSON)', /not valid JSON/],
]);
for (const [index, column] of COLUMNS.entries()) {
  test('signed file integrity covers the column: ' + column, async () => {
    const changed = changeRows(copy => { copy[1][index] = String(copy[1][index] ?? '') + '*'; });
    await rejectFile(changed);
    if (linked.has(column)) await firstBadRow(changed, linked.get(column));
  });
}

for (const [operation, edit] of [
  ['deleted', copy => copy.splice(1, 1)],
  ['reordered', copy => copy.reverse()],
  ['duplicated', copy => copy.splice(1, 0, copy[1])],
]) {
  test(operation + ' CSV records invalidate the file even with intact individual logs', async () => {
    const changed = changeRows(edit);
    await rejectFile(changed);
    assert.ok((await verifyCsv(changed)).every(row => row.status === 'ok'));
  });
}

// The inner decision chain must independently locate damage to each field,
// including the link and the stored hash. No signature is needed to find it.
for (const field of ['seq', 'at', 'action', 'actor', 'riskLabel', 'plainLabel', 'textHash', 'note', 'prev', 'hash']) {
  test('the second decision reports damage in ' + field, async () => {
    const changed = changeLog(entries => {
      entries[1][field] = field === 'seq' ? 12 : String(entries[1][field] ?? '') + '*';
    });
    await rejectFile(changed);
    const diagnostic = field === 'seq' ? /entry 12 does not follow entry 1/
      : field === 'prev' ? /entry 2 does not point/ : /entry 2 was changed/;
    await firstBadRow(changed, diagnostic);
  });
}

for (const [operation, edit, firstProblem] of [
  ['missing', entries => entries.splice(1, 1), /entry 3 does not follow entry 1/],
  ['reordered', entries => entries.splice(1, 2, entries[2], entries[1]), /entry 3 does not follow entry 1/],
  ['duplicate', entries => entries.splice(1, 0, entries[1]), /entry 2 does not follow entry 2/],
  ['forked', entries => {
    // Two legitimate histories with the same first save. A continuation
    // belonging to the other history must not be accepted.
    const branch = withDecision({ entries: [entries[0]] }, { action: 'reviewed' }, new Date(1000));
    entries[1] = branch.entry;
  }, /entry 3 does not point to the entry before it/],
]) {
  test(operation + ' decision: name the first broken link in the right row', async () => {
    const changed = changeLog(edit);
    await rejectFile(changed);
    await firstBadRow(changed, firstProblem);
  });
}

test('a truncated file ends in the second record; a cut signature is invalid, not verified', async () => {
  const partial = toCsv(rows.slice(0, 2)).slice(0, -20);
  assert.ok(csv.startsWith(partial));
  await firstBadRow(partial, /not valid JSON/);
  assert.equal((await verifyTrailer(partial, pem)).status, 'unsigned');
  assert.deepEqual(await verifyTrailer(signed.slice(0, -20), pem),
    { status: 'invalid', reason: 'Malformed signature trailer' });
});

test('the CLI distinguishes the first bad CSV row from a wrong public key', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../scripts/verify-evidence.mjs', import.meta.url));
  const file = join(dir, 'records.csv');
  const key = join(dir, 'public.pem');
  function run(contents, publicPem) {
    writeFileSync(file, contents);
    writeFileSync(key, publicPem);
    return spawnSync(process.execPath, [cli, file, '--key=' + key], { encoding: 'utf8' });
  }
  const broken = run(changeLog(entries => entries.splice(1, 1)), pem);
  assert.equal(broken.status, 1);
  assert.match(broken.stdout, /FAILED +CHECK-2 +CSV row 3: entry 3 does not follow entry 1/);
  assert.doesNotMatch(broken.stdout, /FAILED +CHECK-[13]|VERIFIED:/);
  const wrongKey = run(signed, other);
  assert.equal(wrongKey.status, 2);
  assert.match(wrongKey.stderr, /Signature does not match/);
  assert.doesNotMatch(wrongKey.stdout, /VERIFIED:/);
});
