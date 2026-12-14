#!/usr/bin/env node
// Checks the features that wait on a backend or Forge deploy, in minutes, right after the deploy (RUNBOOK step after
// verify-deploy.mjs). Run from the repo root; Node 22+.
//   node forge/scripts/verify-features.mjs [--api=<url>] [--site=<host>] [--issue=<KEY>] [--csv=<evidence.csv>] [--no-site]
// Backend (no login):
//   1. compliance plan: all_duties returns every duty (more than the 12-duty cut) and a deadlines list that adds up
//   2. Article 6(3): the guided check is open for a narrow provider task and closed, with a reason, for profiling
//   3. engine coverage: German, Spanish, French and Catalan uses, and emotion read from workers' voices (Art. 5(1)(f))
//   4. negated, removed and hypothetical texts no longer give PROHIBITED / HIGH-RISK on their own (backend thread's
//      work; reported, counted as a failure only with --strict-negation)
// Site (FORGE_EMAIL and FORGE_API_TOKEN, basic auth; skipped with --no-site):
//   5. the JQL aliases aiActFreshness and aiActReview parse
//   6. edit round trip on a saved work item (default PLAT-33539): an edit makes it stale and indexes its review state,
//      editing it back makes it current again (the Jira edit trigger, freshness and reviewState of the deployed app)
// Evidence (with --csv, a file from the register's "Export evidence (CSV)" after the deploy):
//   7. verify-evidence.mjs re-computes every fingerprint and decision-log hash
// Exit code 0 only when every check that ran passed. Never prints credentials.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const forgeDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? '').split('=').slice(1).join('=') || fallback;
const api = opt('api', 'https://actpath-forge-api.vercel.app').replace(/\/$/, '');
const site = opt('site', 'one-atlas-swun.atlassian.net').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const issueKey = opt('issue', 'PLAT-33539');
const csv = opt('csv', '');
const noSite = args.includes('--no-site');
const strictNegation = args.includes('--strict-negation');

const results = [];
const record = (name, ok, detail = '', { info = false } = {}) => {
  results.push({ name, ok, info });
  console.log(`${ok ? 'PASS' : info ? 'INFO' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function classify(body) {
  const response = await fetch(`${api}/api/forge/classify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  return { http: response.status, ...data };
}
const labelOf = (r) => r.verdict?.label ?? r.status ?? `HTTP ${r.http}`;

// ---- backend ---------------------------------------------------------------------------------------------------
const HR = 'We build an AI system that ranks job applicants for our clients and rejects the bottom half automatically.';
{
  const r = await classify({ description: HR, role: 'provider', all_duties: true });
  const duties = r.duties?.length ?? 0;
  record('1a compliance plan: all_duties accepted and returns every duty', r.http === 200 && duties === r.duty_count && duties > 12,
    `HTTP ${r.http}, ${duties} duties of ${r.duty_count ?? '?'}${r.error ? `, ${r.error.message ?? r.error}` : ''}`);
  const sum = (r.deadlines ?? []).reduce((n, g) => n + (Number(g.duty_count) || 0), 0);
  record('1b law timeline: deadlines list covers every duty', Array.isArray(r.deadlines) && r.deadlines.length > 0 && sum === r.duty_count,
    `${r.deadlines?.length ?? 0} dates, ${sum} duties`);
}
{
  const closed = await classify({ description: HR, role: 'provider' });
  const g = closed.article_6_3;
  record('2a Article 6(3): closed for a system that ranks people', g?.open === false && g?.blocked_by === 'profiling' && Boolean(g?.why_closed),
    g ? `open=${g.open} blocked_by=${g.blocked_by}` : 'no article_6_3 field');
  // The converter case of tests/test_forge_article_6_3.py: high-risk under 4(a), no profiling, so the route is open.
  const narrow = await classify({ description: 'We use a vendor AI that converts CVs into a standard format and anonymises them before recruiters read them; recruiters decide.',
    role: 'deployer' });
  const n = narrow.article_6_3;
  record('2b Article 6(3): open, with the four tasks, for a CV converter', n?.open === true && (n?.tasks?.length ?? 0) === 4 && Boolean(n?.deployer_note),
    n ? `${labelOf(narrow)}, open=${n.open}, ${n.tasks?.length ?? 0} tasks` : `${labelOf(narrow)}, no article_6_3 field`);
}
const ENGINE = [
  ['3a German grading', 'KI-System bewertet Prüfungen von Studierenden und vergibt automatisch Noten.', 'deployer', ['HIGH-RISK']],
  ['3b Spanish CV screening', 'Un sistema de IA filtra los currículums de los candidatos y descarta a los que no encajan con la vacante.', 'deployer', ['HIGH-RISK']],
  ['3c French credit scoring', 'Notre banque utilise une IA qui évalue la solvabilité des personnes qui demandent un prêt.', 'deployer', ['HIGH-RISK']],
  ['3d voice emotion at work', 'The AI infers the mood of call-centre agents from their voice to coach them.', 'deployer', ['PROHIBITED', 'POSSIBLY PROHIBITED']],
  ['3e Catalan emotion at work', 'Volem una IA que detecti les emocions dels treballadors per la veu durant les trucades.', 'deployer', ['PROHIBITED', 'POSSIBLY PROHIBITED']],
  ['3f customer emotion stays out of Art. 5', 'The AI detects frustration in customers\' voices so agents can calm them down.', 'deployer', ['HIGH-RISK', 'TRANSPARENCY', 'MINIMAL']],
];
for (const [name, description, role, want] of ENGINE) {
  const r = await classify({ description, role });
  record(name, want.includes(labelOf(r)), `${labelOf(r)} (want ${want.join(' or ')})`);
}
const NEGATION = [
  ['4a removed feature', 'The emotion recognition feature for employees was removed in v2. The app now only books meeting rooms.', ['PROHIBITED', 'POSSIBLY PROHIBITED']],
  ['4b denied biometric identification', 'This system does not perform real-time remote biometric identification in public spaces. It counts people entering the shop with an anonymous sensor.', ['PROHIBITED', 'POSSIBLY PROHIBITED']],
  ['4c no AI used', 'No AI model is used. Recruiters read every CV by hand and decide who to interview.', ['HIGH-RISK']],
  ['4d decided not to build', 'We decided NOT to build the AI CV ranking tool; recruiters will keep screening by hand.', ['HIGH-RISK']],
];
for (const [name, description, notWanted] of NEGATION) {
  const r = await classify({ description, role: 'deployer' });
  record(name, !notWanted.includes(labelOf(r)), `${labelOf(r)}${r.question ? ` (asks ${r.question.id})` : ''}`, { info: !strictNegation });
}

// ---- site ------------------------------------------------------------------------------------------------------
if (!noSite) {
  const { FORGE_EMAIL: email, FORGE_API_TOKEN: token } = process.env;
  if (!email || !token) record('5-6 site checks', false, 'FORGE_EMAIL and FORGE_API_TOKEN are not set (or pass --no-site)');
  else {
    const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
    const jira = (path, init = {}) => fetch(`https://${site}${path}`, { ...init, headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
    const search = async (jql) => {
      const r = await jira(`/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=summary&maxResults=50`);
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, keys: (data.issues ?? []).map((i) => i.key), error: (data.errorMessages ?? []).join(' ') };
    };
    for (const alias of ['aiActFreshness', 'aiActReview']) {
      const r = await search(`${alias} is not EMPTY`);
      record(`5 JQL alias ${alias} parses`, r.ok, r.ok ? `${r.keys.length} work items` : r.error);
    }
    const prop = await (await jira(`/rest/api/3/issue/${issueKey}/properties/actpath-classification`)).json().catch(() => ({}));
    if (!prop?.value?.textHash) record('6 edit round trip', false, `${issueKey} has no saved result with a fingerprint: save it from the panel first`);
    else {
      const issue = await (await jira(`/rest/api/3/issue/${issueKey}?fields=description`)).json();
      const original = issue.fields.description;
      const marker = `Edited by verify-features ${new Date().toISOString()}: the system now also emails rejected applicants.`;
      const edited = { ...original, content: [...(original?.content ?? []), { type: 'paragraph', content: [{ type: 'text', text: marker }] }] };
      const put = (description) => jira(`/rest/api/3/issue/${issueKey}`, { method: 'PUT', body: JSON.stringify({ fields: { description } }) });
      const waitFor = async (jql, want, seconds = 90) => {
        for (let t = 0; t < seconds; t += 10) {
          await sleep(10_000);
          const r = await search(jql);
          if (r.keys.includes(issueKey) === want) return t + 10;
        }
        return null;
      };
      const readProp = async () => (await (await jira(`/rest/api/3/issue/${issueKey}/properties/actpath-classification`)).json().catch(() => ({})))?.value ?? {};
      // A work item that is already stale (edited since it was saved) proves the trigger by a new re-check fingerprint;
      // one that is current proves it by turning stale, and editing back must make it current again.
      const baseline = prop.value;
      const wasCurrent = !baseline.stale;
      const started = Date.now();
      const edit = await put(edited);
      if (!edit.ok) record('6 edit round trip', false, `could not edit ${issueKey}: HTTP ${edit.status}`);
      else {
        let after = null;
        for (let t = 10; t <= 90 && after === null; t += 10) {
          await sleep(10_000);
          const now = await readProp();
          if (now.stale && (wasCurrent || now.recheck?.textHash !== baseline.recheck?.textHash)) after = t;
        }
        const staleKeys = (await search(`key = ${issueKey} AND aiActFreshness = "stale"`)).keys;
        record('6a an edit marks the saved result stale and re-checks it (Jira edit trigger)', after !== null && staleKeys.includes(issueKey),
          after ? `after ~${after}s${wasCurrent ? '' : ' (was already stale: new re-check)'}` : 'no new re-check after 90s');
        const review = await search(`key = ${issueKey} AND aiActReview is not EMPTY`);
        record('6b the trigger indexes the review state (aiActReview)', review.keys.includes(issueKey), `reviewState=${(await readProp()).reviewState ?? 'none'}`);
        const restore = await put(original);
        if (!wasCurrent) console.log(`SKIP  6c edit back: ${issueKey} was already stale before this run (saved ${baseline.savedAt ?? 'earlier'}); save it again from the panel for a clean baseline`);
        else {
          const currentAfter = restore.ok ? await waitFor(`key = ${issueKey} AND aiActFreshness = "current"`, true) : null;
          record('6c editing it back makes it current again', currentAfter !== null, currentAfter ? `after ~${currentAfter}s, round trip ${Math.round((Date.now() - started) / 1000)}s` : `restore HTTP ${restore.status}`);
        }
      }
    }
  }
}

// ---- evidence --------------------------------------------------------------------------------------------------
if (csv) {
  const run = spawnSync('node', [join(forgeDir, 'scripts', 'verify-evidence.mjs'), csv], { encoding: 'utf8' });
  const last = `${run.stdout}${run.stderr}`.trim().split('\n').at(-1);
  record('7 evidence CSV verifies offline', run.status === 0, last);
} else console.log('SKIP  7 evidence CSV: export it from the register (Export evidence (CSV)) after the deploy, then pass --csv=<file>');

const failed = results.filter((r) => !r.ok && !r.info).length;
const infos = results.filter((r) => !r.ok && r.info).length;
console.log(`\n${results.length - failed - infos} passed, ${failed} failed${infos ? `, ${infos} reported for the backend thread` : ''}`);
process.exit(failed ? 1 : 0);
