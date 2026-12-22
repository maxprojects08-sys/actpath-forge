#!/usr/bin/env node
// Quick health check of the ActPath backend the Forge app calls.
// Usage: node forge/scripts/healthcheck.mjs [baseUrl] [--expect-commit=<sha>]
//        (default base https://actpath-forge-api.vercel.app; EXPECT_COMMIT works too)
// Checks GET /api/health, one POST /api/forge/classify, the serving region (expects fra1) and latency.
// With --expect-commit it also checks that /api/health reports that commit (first 7 characters).
// Exit code 0 when all pass, 1 otherwise. Node 18+, no dependencies.
const args = process.argv.slice(2);
const expectCommit = (args.find((a) => a.startsWith('--expect-commit='))?.split('=')[1] || process.env.EXPECT_COMMIT || '').slice(0, 7);
const base = (args.find((a) => !a.startsWith('--')) || process.env.BACKEND_URL || 'https://actpath-forge-api.vercel.app').replace(/\/$/, '');
const SLOW_MS = 15000;
let failed = 0;
const check = (ok, label, detail) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`); };

// Vercel's own reason when it answers instead of the service, for example DEPLOYMENT_PAUSED (RUNBOOK.md, "Capacity for judging").
const reason = (res) => (res.headers.get('x-vercel-error') ? ` ${res.headers.get('x-vercel-error')}` : '');

async function timed(path, init) {
  const started = Date.now();
  const res = await fetch(`${base}${path}`, init);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { res, json, ms: Date.now() - started };
}

try {
  const h = await timed('/api/health');
  check(h.res.ok && h.json?.ok === true, 'health', `HTTP ${h.res.status}${reason(h.res)}, graph ${h.json?.graph_version ?? '?'}, ${h.ms} ms`);
  const region = (h.res.headers.get('x-vercel-id') || '').split('::').slice(-2, -1)[0] || '?';
  check(region === 'fra1', 'region', `served from ${region}`);
  if (expectCommit) check(h.json?.commit === expectCommit, 'commit', `serving ${h.json?.commit ?? '?'}, expected ${expectCommit}`);

  const c = await timed('/api/forge/classify', {
    method: 'POST',
    headers: { ...(process.env.ACTPATH_API_KEY ? { 'X-ActPath-Key': process.env.ACTPATH_API_KEY } : {}), 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'An AI model ranks job applicants and shortlists CVs for our recruiters.', role: 'deployer' }),
  });
  check(c.res.ok && c.json?.status === 'classified', 'classify', `HTTP ${c.res.status}${reason(c.res)}, status ${c.json?.status ?? '?'}, ${c.ms} ms`);
  check(c.ms < SLOW_MS, 'latency', `${c.ms} ms (limit ${SLOW_MS} ms; Forge resolvers stop at 25 s)`);
} catch (err) {
  check(false, 'request', err.message);
}

console.log(failed ? `${failed} check(s) failed for ${base}` : `All checks pass for ${base}`);
process.exit(failed ? 1 : 0);
