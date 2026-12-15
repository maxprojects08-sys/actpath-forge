#!/usr/bin/env node
// Verify an ActPath evidence export (the CSV from "Export evidence (CSV)" in the AI Act register) without Jira,
// Confluence or the app: recompute every decision-log hash, check that each entry points to the one before it,
// that the latest hash is the one printed in the row, and that the newest save matches the row's risk level and
// text fingerprint. Node 18+ only, no dependencies, nothing is sent anywhere.
//
//   node scripts/verify-evidence.mjs actpath-ai-act-evidence-2026-12-14.csv
//
// Exit code 0 for intact signed evidence, 1 for a broken chain, 2 for an invalid signature or input, 3 for unsigned evidence.
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { entryHash, parseCsv, verifyCsv, verifyTrailer } from '../verify/evidence-verifier.js';

globalThis.crypto ??= webcrypto;
export { entryHash, parseCsv, verifyCsv };

async function main(argv) {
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
    results = await verifyCsv(csv);
  } catch (error) {
    console.error(`Cannot verify ${file}: ${error.message}`);
    return 2;
  }
  let failed = 0;
  for (const r of results) {
    if (r.status === 'ok') console.log(`OK      ${r.id}  ${r.entries} entr${r.entries === 1 ? 'y' : 'ies'}, chain intact, matches the row`);
    else if (r.status === 'no-log') console.log(`NO LOG  ${r.id}  saved before the decision log existed`);
    else { failed += 1; console.log(`FAILED  ${r.id}  CSV row ${r.row}: ${r.problems.join('; ')}`); }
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
  const signature = await verifyTrailer(csv, publicKey);
  if (signature.status === 'unsigned') { console.log('UNSIGNED: decision-log check complete.'); return 3; }
  if (signature.status === 'invalid') { console.error(`NOT VERIFIED: ${signature.reason}.`); return 2; }
  console.log(`VERIFIED: intact and signed by ActPath key ${signature.fingerprint}.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) process.exitCode = await main(process.argv);
