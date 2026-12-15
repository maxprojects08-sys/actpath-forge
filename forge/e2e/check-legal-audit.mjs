#!/usr/bin/env node
// Plays the legal audit (eval/legal-audit.json) against a deployed backend, the same way
// tests/test_forge_legal_audit.py plays it in-process: when the endpoint asks a question, the option that matches
// the case is picked. Use it right after a backend deploy (verify-deploy.mjs runs it).
// Usage: node e2e/check-legal-audit.mjs [baseUrl]   (default: env BACKEND_URL)
// Exit code 0 when every case matches. Node 18+, no dependencies.
import { readFile } from 'node:fs/promises';

const base = (process.argv[2] || process.env.BACKEND_URL || '').replace(/\/$/, '');
if (!base) { console.error('Give the backend URL: node e2e/check-legal-audit.mjs https://<backend> (or set BACKEND_URL)'); process.exit(2); }
const { cases } = JSON.parse(await readFile(new URL('../eval/legal-audit.json', import.meta.url), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

async function classify(body) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${base}/api/forge/classify`, { method: 'POST', headers: { ...(process.env.ACTPATH_API_KEY ? { 'X-ActPath-Key': process.env.ACTPATH_API_KEY } : {}), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (res.status === 429 || res.status >= 500) { await sleep(1500 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }
  throw new Error('no answer after 4 attempts');
}

export async function play(c) {
  const answers = {};
  for (let i = 0; i < 5; i++) {
    const result = await classify({ description: c.description, role: c.role, answers });
    if (result.status !== 'needs_input') return result;
    const options = result.question.options;
    let pick = c.points?.length ? options.find((o) => same(o.facts?.annex_iii_points ?? [null], c.points)) : undefined;
    if (!pick && Array.isArray(c.points) && c.points.length === 0) pick = options.find((o) => Array.isArray(o.facts?.annex_iii_points) && o.facts.annex_iii_points.length === 0);
    pick = options.find((o) => (c.pick ?? []).includes(o.value)) ?? pick ?? options[0];
    Object.assign(answers, pick.facts);
  }
  throw new Error('still asking after five answers');
}

export function problems(c, result) {
  const out = [];
  const expected = [c.verdict].flat();
  if (!expected.includes(result.verdict?.label)) out.push(`verdict ${result.verdict?.label}, want ${expected.join(' or ')}`);
  const points = (result.system?.annex_iii_points ?? []).map((p) => p.point_code);
  if (c.points?.length && !same(points, c.points)) out.push(`points ${points.join(',') || 'none'}, want ${c.points.join(',')}`);
  const ids = result.duty_ids ?? [];
  for (const d of c.must ?? []) if (!ids.includes(d)) out.push(`missing ${d}`);
  for (const d of c.mustNot ?? []) if (ids.includes(d)) out.push(`must not apply: ${d}`);
  for (const d of result.duties ?? []) if (!d.article || !String(d.eurlex_url).startsWith('https://eur-lex.europa.eu/')) out.push(`${d.id} has no EUR-Lex article link`);
  if (!/not legal advice/.test(result.disclaimer ?? '')) out.push('no disclaimer');
  return out;
}

let failed = 0;
for (const c of cases) {
  try {
    const result = await play(c);
    const bad = problems(c, result);
    if (bad.length) { failed++; console.log(`FAIL ${c.id}: ${bad.join('; ')}  [${c.basis}]`); } else console.log(`ok   ${c.id}: ${result.verdict.label}`);
  } catch (error) { failed++; console.log(`FAIL ${c.id}: ${error.message}`); }
}
console.log(failed ? `\n${failed} of ${cases.length} legal audit cases failed against ${base}` : `\nAll ${cases.length} legal audit cases match`);
process.exit(failed ? 1 : 0);
