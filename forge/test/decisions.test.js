// Hash-chained decision log: appending, tamper detection, and Verify against what is saved on the item.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { appendDecision, chainProblems, entryHash, GENESIS, logKey, MAX_ENTRIES, readDecisions, setDecisionStore, verifyDecisions } from '../src/decisions.js';

let data;
beforeEach(() => {
  data = new Map();
  setDecisionStore({ get: async (k) => structuredClone(data.get(k)), set: async (k, v) => { data.set(k, structuredClone(v)); } });
});

const t = (n) => new Date(Date.UTC(2026, 11, 14, 10, n));
async function threeEntries() {
  await appendDecision('issue', '10007', { action: 'saved', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk', textHash: 'h1' }, t(1));
  await appendDecision('issue', '10007', { action: 'edited', riskLabel: 'MINIMAL', textHash: 'h2', note: 'Re-check of the new text: MINIMAL' }, t(2));
  await appendDecision('issue', '10007', { action: 'saved', riskLabel: 'MINIMAL', textHash: 'h2' }, t(3));
  return readDecisions('issue', '10007');
}

test('entries chain from the genesis hash, each hash covering the previous one', async () => {
  const log = await threeEntries();
  assert.equal(log.entries.length, 3);
  assert.equal(log.entries[0].prev, GENESIS);
  assert.equal(log.entries[1].prev, log.entries[0].hash);
  assert.deepEqual(log.entries.map((e) => e.seq), [1, 2, 3]);
  for (const e of log.entries) assert.equal(entryHash(e), e.hash);
  assert.deepEqual(chainProblems(log), []);
});

test('entries keep no names and no text', async () => {
  const log = await threeEntries();
  assert.deepEqual(Object.keys(log.entries[0]).sort(), ['action', 'actor', 'at', 'hash', 'note', 'plainLabel', 'prev', 'riskLabel', 'seq', 'textHash']);
  assert.equal(log.entries[0].actor, 'user');
});

test('changing a recorded verdict breaks the chain', async () => {
  const log = await threeEntries();
  log.entries[0].riskLabel = 'MINIMAL';
  assert.match(chainProblems(log).join(' '), /Entry 1 was changed/);
  assert.equal(verifyDecisions(log, { riskLabel: 'MINIMAL', textHash: 'h2' }, 'h2').status, 'broken');
});

test('removing an entry, even with its hash recomputed, is detected', async () => {
  const log = await threeEntries();
  log.entries.splice(1, 1);
  assert.match(chainProblems(log).join(' '), /missing or out of order/);
  const forged = await threeEntries();
  forged.entries[1].riskLabel = 'HIGH-RISK';
  forged.entries[1].hash = entryHash(forged.entries[1]);
  assert.match(chainProblems(forged).join(' '), /Entry 3 does not point to the entry before it/);
});

test('Verify: intact log that matches the saved result', async () => {
  const out = verifyDecisions(await threeEntries(), { riskLabel: 'MINIMAL', textHash: 'h2' }, 'h2');
  assert.equal(out.status, 'intact');
  assert.equal(out.count, 3);
  assert.match(out.findings.join(' '), /All 3 entries are unchanged/);
  assert.match(out.findings.join(' '), /matches the last recorded decision/);
  assert.equal(out.entries[0].hash.length, 12);
});

test('Verify: a saved result edited outside ActPath is a mismatch', async () => {
  const out = verifyDecisions(await threeEntries(), { riskLabel: 'MINIMAL', textHash: 'forged' }, 'h2');
  assert.equal(out.status, 'mismatch');
  const relabelled = verifyDecisions(await threeEntries(), { riskLabel: 'NOT HIGH-RISK', textHash: 'h2' }, 'h2');
  assert.match(relabelled.findings.join(' '), /changed outside ActPath/);
  assert.equal(verifyDecisions(await threeEntries(), null, 'h2').status, 'mismatch');
});

test('Verify: an edit since the last save is reported, but is not tampering', async () => {
  const out = verifyDecisions(await threeEntries(), { riskLabel: 'MINIMAL', textHash: 'h2' }, 'h3');
  assert.equal(out.status, 'intact');
  assert.match(out.findings.join(' '), /edited since the last save/);
});

test('Verify: no log yet', () => {
  assert.equal(verifyDecisions(null, null, 'x').status, 'empty');
  assert.match(verifyDecisions(null, { riskLabel: 'HIGH-RISK' }, 'x').findings[0], /saved before the log existed/);
});

test('a long log keeps the newest entries and still verifies from its anchor', async () => {
  for (let i = 0; i < MAX_ENTRIES + 5; i += 1) await appendDecision('page', '42', { action: 'saved', riskLabel: 'MINIMAL', textHash: `h${i}` }, t(i % 60));
  const log = await readDecisions('page', '42');
  assert.equal(log.entries.length, MAX_ENTRIES);
  assert.equal(log.entries[0].seq, 6);
  assert.equal(log.anchor, log.entries[0].prev);
  assert.deepEqual(chainProblems(log), []);
});

test('log keys only accept numeric ids, and unknown actions are refused', async () => {
  assert.equal(logKey('issue', '10007'), 'decisions:issue:10007');
  assert.throws(() => logKey('issue', 'AI-7'));
  await assert.rejects(appendDecision('issue', '1', { action: 'deleted' }));
});
