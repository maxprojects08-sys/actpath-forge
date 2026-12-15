#!/usr/bin/env node
// Verify an ActPath evidence export (the CSV from "Export evidence (CSV)" in the AI Act register) without Jira,
// Confluence or the app: recompute every decision-log hash, check that each entry points to the one before it,
// that the latest hash is the one printed in the row, and that the newest save matches the row's risk level and
// text fingerprint. Node 18+ only, no dependencies, nothing is sent anywhere.
//
//   node scripts/verify-evidence.mjs actpath-ai-act-evidence-2026-12-14.csv
//
// Exit code 0 for intact signed evidence, 1 for a broken chain, 2 for an invalid signature or input, 3 for unsigned evidence.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { splitTrailer, verifyTrailer } from '../src/signing.js';

export const GENESIS = '0'.repeat(64);
// Must match src/decisions.js: the hash is SHA-256 over these fields, in this order, as a JSON array.
const FIELDS = ['seq', 'at', 'action', 'actor', 'riskLabel', 'plainLabel', 'textHash', 'note', 'prev'];

export function entryHash(entry) {
  return createHash('sha256').update(JSON.stringify(FIELDS.map((f) => entry[f] ?? null))).digest('hex');
}

/** RFC 4180 CSV to rows of strings (quoted cells, doubled quotes, CRLF or LF), BOM removed. */
export function parseCsv(text) {
  const src = String(text).replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ''));
}

/** Undo the export's formula guard: a leading ' before = + - @ was added so spreadsheets do not run the cell. */
const unguard = (value) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);

/** Check one row: { status: 'ok' | 'failed' | 'no-log', problems: [...] }. */
export function verifyRow(record) {
  const raw = record['Decision log (JSON)'];
  if (!raw) return { status: 'no-log', problems: [] };
  const problems = [];
  let log;
  try { log = JSON.parse(raw); } catch { return { status: 'failed', problems: ['The decision log is not valid JSON.'] }; }
  const entries = Array.isArray(log?.entries) ? log.entries : [];
  let prev = log?.anchor ?? GENESIS;
  let seq = null;
  for (const entry of entries) {
    if (seq !== null && entry.seq !== seq + 1) problems.push(`entry ${entry.seq} does not follow entry ${seq} (missing or reordered)`);
    if (entry.prev !== prev) problems.push(`entry ${entry.seq} does not point to the entry before it`);
    if (entryHash(entry) !== entry.hash) problems.push(`entry ${entry.seq} was changed after it was written`);
    prev = entry.hash;
    seq = entry.seq;
  }
  const head = entries.at(-1)?.hash ?? '';
  if (record['Latest log hash'] && record['Latest log hash'] !== head) problems.push('the latest hash in the row is not the end of the chain');
  if (record['Decision log entries'] && Number(record['Decision log entries']) !== entries.length) problems.push('the entry count in the row does not match the chain');
  const lastSave = [...entries].reverse().find((e) => e.action === 'saved');
  if (lastSave) {
    if (record['Risk level'] && record['Risk level'] !== lastSave.riskLabel) problems.push(`the row says ${record['Risk level']}, the last recorded save says ${lastSave.riskLabel}`);
    const fingerprint = record['Text fingerprint (SHA-256)'];
    if (fingerprint && lastSave.textHash && fingerprint !== lastSave.textHash) problems.push('the text fingerprint is not the one of the last recorded save');
  }
  return { status: problems.length ? 'failed' : 'ok', problems, entries: entries.length };
}

export function verifyCsv(text) {
  const [header, ...rows] = parseCsv(splitTrailer(text).csv);
  if (!header?.includes('Decision log (JSON)')) throw new Error('This is not an ActPath evidence export with decision logs (no "Decision log (JSON)" column).');
  return rows.map((cells) => {
    const record = Object.fromEntries(header.map((name, i) => [name, unguard(cells[i] ?? '')]));
    return { id: record['Key or page id'], name: record.Name, ...verifyRow(record) };
  });
}

function main(argv) {
  let file;
  let keyPath;
  try {
    const { values, positionals } = parseArgs({ args: argv.slice(2), options: { key: { type: 'string' } }, allowPositionals: true });
    if (positionals.length !== 1) throw new Error();
    [file] = positionals;
    keyPath = values.key;
  } catch {
    console.error('Usage: node scripts/verify-evidence.mjs <evidence export>.csv [--key=<public-key.pem>]');
    return 2;
  }
  let csv;
  let results;
  try {
    csv = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file));
    results = verifyCsv(csv);
  } catch (error) {
    console.error(`Cannot verify ${file}: ${error.message}`);
    return 2;
  }
  let failed = 0;
  for (const r of results) {
    if (r.status === 'ok') console.log(`OK      ${r.id}  ${r.entries} entr${r.entries === 1 ? 'y' : 'ies'}, chain intact, matches the row`);
    else if (r.status === 'no-log') console.log(`NO LOG  ${r.id}  saved before the decision log existed`);
    else { failed += 1; console.log(`FAILED  ${r.id}  ${r.problems.join('; ')}`); }
  }
  const checked = results.filter((r) => r.status !== 'no-log').length;
  console.log(`\n${checked - failed} of ${checked} decision logs verified${failed ? `, ${failed} FAILED` : ''}.`);
  if (failed) return 1;
  let publicKey;
  try {
    publicKey = readFileSync(keyPath ?? new URL('../verify/actpath-evidence-public-key.pem', import.meta.url), 'utf8');
  } catch (error) {
    if (keyPath || error.code !== 'ENOENT') { console.error(`Cannot read public key: ${error.message}`); return 2; }
  }
  const signature = verifyTrailer(csv, publicKey);
  if (signature.status === 'unsigned') { console.log('UNSIGNED: decision-log check complete.'); return 3; }
  if (signature.status === 'invalid') { console.error(`NOT VERIFIED: ${signature.reason}.`); return 2; }
  console.log(`VERIFIED: intact and signed by ActPath key ${signature.fingerprint}.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) process.exitCode = main(process.argv);
