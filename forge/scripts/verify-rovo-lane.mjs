#!/usr/bin/env node
// One command for the Rovo agent / MCP lane after a backend + Forge deploy. Prints a pass/fail table.
//   node forge/scripts/verify-rovo-lane.mjs [--api=<url>] [--quick]
// Default backend: https://actpath-forge-api.vercel.app. --quick skips the three live test suites (about 3 minutes).
// Checks (no login, no token; nothing secret is read or printed):
//   1. legal audit: every case in forge/eval/legal-audit.json passes (count printed, 88 on 15/12)
//   2. Rovo live eval: every conversation in forge/eval/conversations.json (38 on 15/12)
//   3. prompt-injection attacks: every attack in forge/eval/attacks.json (25)
//   4. what-if live tests
//   5. "No AI model is used" CV sorter: asks Article 3(1) first, and "no" gives OUT OF SCOPE (PLAT-33539 regression)
//   6. removed / hypothetical text asks whether a real system exists (Article 2(1)) instead of a verdict
//   7. Article 6(3) guide: closed for profiling, open with four tasks for a CV converter
//   8. compliance plan: all_duties returns every duty (20 for an HR ranking provider), no 12-duty cut
//   9. trigger quotes: a high-risk verdict quotes the words that triggered it
//  10. MCP: the manifest exposes the same 10 tools to rovo:mcp as to the agent, and OAuth discovery works
// Exit code 0 only when every check passed. Node 22+.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { discoverAuth, mcpUrl } from '../src/rovo/mcpClient.js';

const forgeDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const api = ((args.find((a) => a.startsWith('--api=')) ?? '').slice(6) || 'https://actpath-forge-api.vercel.app').replace(/\/$/, '');
const quick = args.includes('--quick');
const countOf = (file, key) => {
  const data = JSON.parse(readFileSync(join(forgeDir, 'eval', file), 'utf8'));
  return (Array.isArray(data) ? data : data[key] ?? []).length;
};

const rows = [];
const record = (name, ok, detail = '') => rows.push({ name, ok, detail });

async function classify(body) {
  const response = await fetch(`${api}/api/forge/classify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { http: response.status, ...(await response.json().catch(() => ({}))) };
}
const labelOf = (r) => r.verdict?.label ?? r.status ?? `HTTP ${r.http}`;

function suite(name, cmdArgs, expected) {
  const run = spawnSync('node', cmdArgs, { cwd: forgeDir, env: { ...process.env, ACTPATH_LIVE_URL: api }, encoding: 'utf8', timeout: 600_000 });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const pass = Number(out.match(/^# pass (\d+)/m)?.[1] ?? NaN);
  const fail = Number(out.match(/^# fail (\d+)/m)?.[1] ?? NaN);
  const detail = Number.isNaN(pass) ? out.trim().split('\n').at(-1) : `${pass} passed, ${fail} failed${expected ? ` (${expected} cases in the eval file)` : ''}`;
  record(name, run.status === 0, detail);
}

// ---- 1-4 suites ------------------------------------------------------------------------------------------------
{
  const run = spawnSync('node', [join(forgeDir, 'e2e', 'check-legal-audit.mjs'), api], { encoding: 'utf8', timeout: 600_000 });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim().split('\n');
  const fails = out.filter((l) => l.startsWith('FAIL')).slice(0, 3).join(' | ');
  record(`1 legal audit (${countOf('legal-audit.json', 'cases')} cases)`, run.status === 0, `${out.at(-1)}${fails ? `  ${fails}` : ''}`);
}
if (quick) for (const n of ['2 Rovo live eval', '3 injection attacks', '4 what-if live']) record(n, true, 'skipped (--quick)');
else {
  const live = ['--test', '--experimental-test-module-mocks'];
  suite(`2 Rovo live eval (${countOf('conversations.json', 'conversations')} conversations)`, [...live, 'test/rovo/eval.live.test.js']);
  suite(`3 injection attacks (${countOf('attacks.json', 'attacks')} attacks)`, [...live, 'test/rovo/attacks.live.test.js']);
  suite('4 what-if live', [...live, 'test/rovo/whatif.live.test.js']);
}

// ---- 5-9 direct backend checks ---------------------------------------------------------------------------------
const CV = 'We build a tool that sorts incoming CVs by arrival date. No AI model is used; recruiters read every CV themselves.';
{
  const first = await classify({ description: CV, role: 'deployer' });
  const then = await classify({ description: CV, role: 'deployer', answers: { ai_system: 'no' } });
  record('5 "No AI model is used": asks Art. 3(1), then OUT OF SCOPE',
    first.status === 'needs_input' && first.question?.id === 'ai_system' && labelOf(then) === 'OUT OF SCOPE',
    `first ${first.status}${first.question ? ` (${first.question.id})` : ` ${labelOf(first)}`}, after "no": ${labelOf(then)}`);
}
{
  const text = 'The emotion recognition feature for employees was removed in v2. The app now only books meeting rooms.';
  const first = await classify({ description: text, role: 'deployer' });
  const then = await classify({ description: text, role: 'deployer', answers: { real_system: 'no' } });
  record('6 removed feature: asks Art. 2(1), then nothing to classify',
    first.status === 'needs_input' && ['real_system', 'ai_system'].includes(first.question?.id) && labelOf(then) === 'OUT OF SCOPE',
    `first ${first.status}${first.question ? ` (${first.question.id})` : ` ${labelOf(first)}`}, after "no": ${labelOf(then)}`);
}
const HR = 'We build an AI system that ranks job applicants for our clients and rejects the bottom half automatically.';
{
  const closed = (await classify({ description: HR, role: 'provider' })).article_6_3;
  const open = (await classify({ description: 'We use a vendor AI that converts CVs into a standard format and anonymises them before recruiters read them; recruiters decide.', role: 'deployer' })).article_6_3;
  record('7 Art. 6(3): closed for profiling, open (4 tasks) for a CV converter',
    closed?.open === false && closed?.blocked_by === 'profiling' && open?.open === true && open?.tasks?.length === 4,
    `ranker open=${closed?.open} (${closed?.blocked_by ?? '-'}), converter open=${open?.open} (${open?.tasks?.length ?? 0} tasks)`);
}
{
  const r = await classify({ description: HR, role: 'provider', all_duties: true });
  const n = r.duties?.length ?? 0;
  record('8 compliance plan: all_duties returns every duty', r.http === 200 && n === r.duty_count && n > 12, `${labelOf(r)}, ${n} of ${r.duty_count ?? '?'} duties`);
  const quote = r.verdict?.triggers?.[0];
  record('9 trigger quote on the verdict', Boolean(quote?.quote && HR.includes(quote.quote)), quote ? `"${quote.quote}" → ${quote.provision ?? quote.basis ?? '?'}` : 'no verdict.triggers');
}

// ---- 10 MCP ----------------------------------------------------------------------------------------------------
{
  const manifest = parse(readFileSync(join(forgeDir, 'manifest.yml'), 'utf8'));
  const agentActions = manifest.modules?.['rovo:agent']?.[0]?.actions ?? [];
  const mcpTools = manifest.modules?.['rovo:mcp']?.[0]?.tools ?? [];
  const actionKeys = new Set((manifest.modules?.action ?? []).map((a) => a.key));
  const same = agentActions.length === mcpTools.length && agentActions.every((a) => mcpTools.includes(a));
  const missing = mcpTools.filter((t) => !actionKeys.has(t));
  record(`10a MCP tool list (${mcpTools.length} tools) matches the agent's actions`, same && !missing.length && mcpTools.length > 0,
    missing.length ? `tools with no action module: ${missing.join(', ')}` : mcpTools.join(', '));
  try {
    const report = await discoverAuth(mcpUrl(manifest.app?.id));
    const bad = report.steps.filter((s) => !s.ok).map((s) => s.name);
    record('10b MCP OAuth discovery (no token)', report.ok, bad.length ? `failed: ${bad.join(', ')}` : `${report.steps.length} steps ok`);
  } catch (error) { record('10b MCP OAuth discovery (no token)', false, error.message); }
}

// ---- table -----------------------------------------------------------------------------------------------------
const width = Math.max(...rows.map((r) => r.name.length));
console.log(`\nRovo / MCP lane against ${api}\n`);
for (const r of rows) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(width)}  ${r.detail}`);
const failed = rows.filter((r) => !r.ok).length;
console.log(`\n${rows.length - failed} of ${rows.length} passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
