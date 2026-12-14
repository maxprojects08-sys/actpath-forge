#!/usr/bin/env node
// One command to verify a backend deploy (run from the repo root after deploying, see forge/RUNBOOK.md).
// Usage: node forge/scripts/verify-deploy.mjs [baseUrl] [--expect-commit=<sha>] [--skip-evals]
// Runs, in order, and stops at nothing so the summary shows every result:
//   1. healthcheck.mjs  (health, fra1 region, commit when given, classify smoke, latency)
//   2. e2e/check-backend.mjs  (11 demo cases: verdict, role, points, duty counts)
//      e2e/check-legal-audit.mjs  (legal audit cases: verdict, Annex III points, duties that must and must not apply)
//   3. Rovo live evals (test/rovo/*.live.test.js against the same backend), unless --skip-evals
//   4. forge install list  (production installs up to date), when the forge CLI is installed and logged in
// Exit code 0 only when every step that ran passed. Node 22+.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const forgeDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'https://actpath-forge-api.vercel.app').replace(/\/$/, '');
const commitArg = args.find((a) => a.startsWith('--expect-commit='));
const skipEvals = args.includes('--skip-evals');

const steps = [
  ['health', 'node', [join(forgeDir, 'scripts', 'healthcheck.mjs'), base, ...(commitArg ? [commitArg] : [])]],
  ['demo cases', 'node', [join(forgeDir, 'e2e', 'check-backend.mjs'), base]],
  ['legal audit', 'node', [join(forgeDir, 'e2e', 'check-legal-audit.mjs'), base]],
];
if (!skipEvals) {
  steps.push(['rovo evals', 'node', ['--test', '--experimental-test-module-mocks',
    'test/rovo/eval.live.test.js', 'test/rovo/whatif.live.test.js', 'test/rovo/attacks.live.test.js'], { ACTPATH_LIVE_URL: base }]);
}
const hasForge = spawnSync('forge', ['--version'], { encoding: 'utf8' }).status === 0;
if (hasForge) steps.push(['forge installs', 'forge', ['install', 'list', '-e', 'production']]);

const results = [];
for (const [name, cmd, cmdArgs, env] of steps) {
  console.log(`\n=== ${name} ===`);
  const started = Date.now();
  const run = spawnSync(cmd, cmdArgs, { cwd: forgeDir, env: { ...process.env, ...env }, encoding: 'utf8' });
  const out = `${run.stdout || ''}${run.stderr || ''}`;
  let ok = run.status === 0;
  if (name === 'forge installs') ok = ok && out.includes('production') && !/Upgrade available|Out-of-date/i.test(out);
  console.log(out.trim().split('\n').slice(-12).join('\n'));
  results.push([name, ok, Date.now() - started]);
}

console.log('\n=== summary ===');
for (const [name, ok, ms] of results) console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (${Math.round(ms / 1000)} s)`);
if (!hasForge) console.log('SKIP forge installs (forge CLI not found)');
const failed = results.filter(([, ok]) => !ok).length;
console.log(failed ? `${failed} step(s) failed for ${base}: consider Instant Rollback (RUNBOOK).` : `Deploy verified for ${base}`);
process.exit(failed ? 1 : 0);
