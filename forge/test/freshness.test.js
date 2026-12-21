// Auto re-check on edit: fingerprints on save, the stale mark written by the edit triggers, and the panel notice.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const calls = [];
let jiraRoutes = {};
let confluenceRoutes = {};
let fetchReply = null;

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});
function dispatch(table, product) {
  return async (path, init = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ product, method, path, body });
    const handler = table[`${method} ${path.split('?')[0]}`];
    return handler ? handler(body) : reply(404, {});
  };
}
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
const requester = () => ({ requestJira: dispatch(jiraRoutes, 'jira'), requestConfluence: dispatch(confluenceRoutes, 'confluence') });
mock.module('@forge/api', {
  defaultExport: { asUser: requester, asApp: requester },
  namedExports: { route, fetch: async (url, init) => fetchReply(url, init.body ? JSON.parse(init.body) : undefined) },
});
class FakeResolver { constructor() { this.defs = {}; } define(n, f) { this.defs[n] = f; } getDefinitions() { return this.defs; } }
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { setClassifyCache } = await import('../src/actpath.js');
const { textHash, isStale } = await import('../src/integrity.js');
const { textChanged, nextSavedValue, onIssueUpdated, onPageUpdated, freshnessFor } = await import('../src/freshness.js');
const { saveResult, reviewSummary } = await import('../src/jira.js');
const handlers = await import('../src/index.js');
const { readDecisions, setDecisionStore } = await import('../src/decisions.js');
setClassifyCache(null);
let logs = new Map();
setDecisionStore({ get: async (k) => logs.get(k), set: async (k, v) => { logs.set(k, v); } });

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const classified = (label) => ({
  status: 'classified',
  system: { title: 't', role: 'deployer', annex_iii_points: [{ point_code: '4(a)' }], understood: [] },
  verdict: { label, plain_label: label, why: 'w', legal_basis: [], verified: true },
  duties: [], citations: [], next_deadline: null, duty_count: 0, provenance: { graph_version: 'g', as_of: '2026-12-14' },
});
const OLD = 'CV ranker\n\nWe use a vendor AI that ranks job applicants.';
const issueWith = (description) => ({ key: 'AI-7', id: '10007', fields: { summary: 'CV ranker', description: adf(description), labels: [] } });

beforeEach(() => { logs = new Map(); calls.length = 0; jiraRoutes = {}; confluenceRoutes = {}; fetchReply = async () => reply(200, classified('MINIMAL')); });

test('textHash ignores whitespace only, and isStale needs both hashes', () => {
  assert.equal(textHash('a  b\n c '), textHash('a b c'));
  assert.notEqual(textHash('a b c'), textHash('a b d'));
  assert.match(textHash('x'), /^[0-9a-f]{64}$/);
  assert.equal(isStale({ textHash: 'a' }, 'b'), true);
  assert.equal(isStale({ textHash: 'a' }, 'a'), false);
  assert.equal(isStale({}, 'b'), false, 'results saved before fingerprints are not called stale');
});

test('only summary or description edits count as text changes', () => {
  assert.equal(textChanged({ items: [{ fieldId: 'labels' }, { field: 'status' }] }), false);
  assert.equal(textChanged({ items: [{ fieldId: 'description' }] }), true);
  assert.equal(textChanged({ items: [{ field: 'Summary' }] }), true);
  assert.equal(textChanged(undefined), true, 'no changelog: check, to be safe');
});

test('saving stores the fingerprint of the work item text, never the text', async () => {
  let stored = null;
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = (body) => { stored = body; return reply(200); };
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '1' });
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(204);
  await saveResult({ key: 'AI-7', labels: [], text: OLD }, classified('HIGH-RISK'), { description: OLD });
  assert.equal(stored.textHash, textHash(OLD));
  assert.equal(stored.freshness, 'current');
  assert.ok(!JSON.stringify(stored).includes('job applicants'));
});

test('an edit marks the saved result stale and re-checks the new text with the confirmed facts', async () => {
  const saved = { riskLabel: 'HIGH-RISK', textHash: textHash(OLD), request: { role: 'deployer', annex_iii_points: ['4(a)'], answers: null } };
  const sent = [];
  const next = await nextSavedValue(saved, 'CV ranker\n\nNow we only sort CVs by date.', {
    classifyFn: async (request) => { sent.push(request); return classified('MINIMAL'); },
    today: new Date('2026-12-15T10:00:00Z'),
  });
  assert.equal(next.stale, true);
  assert.equal(next.freshness, 'stale');
  assert.equal(next.riskLabel, 'HIGH-RISK', 'the recorded verdict is kept until a person saves again');
  assert.equal(next.staleSince, '2026-12-15T10:00:00.000Z');
  assert.deepEqual({ ...next.recheck, at: undefined }, { textHash: textHash('CV ranker\n\nNow we only sort CVs by date.'), at: undefined, status: 'classified', riskLabel: 'MINIMAL', plainLabel: 'MINIMAL', changed: true });
  assert.equal(sent[0].role, 'deployer');
  assert.deepEqual(sent[0].annex_iii_points, ['4(a)']);
});

test('no write when nothing changed, the text was re-checked already, or nothing was saved', async () => {
  const saved = { riskLabel: 'HIGH-RISK', textHash: textHash(OLD) };
  assert.equal(await nextSavedValue(saved, OLD), null);
  assert.equal(await nextSavedValue({ riskLabel: 'HIGH-RISK' }, 'new'), null);
  assert.equal(await nextSavedValue(null, 'new'), null);
  const already = { ...saved, stale: true, recheck: { textHash: textHash('new text') } };
  assert.equal(await nextSavedValue(already, 'new  text'), null);
});

test('editing back to the saved text makes the result count again', async () => {
  const next = await nextSavedValue({ riskLabel: 'HIGH-RISK', textHash: textHash(OLD), stale: true, staleSince: 'x', recheck: {} }, OLD);
  assert.deepEqual([next.stale, next.freshness, next.staleSince, next.recheck], [false, 'current', null, null]);
});

test('a failed re-check still marks the result stale', async () => {
  const next = await nextSavedValue({ riskLabel: 'HIGH-RISK', textHash: 'old' }, 'new', { classifyFn: async () => { throw new Error('down'); } });
  assert.equal(next.stale, true);
  assert.equal(next.recheck.status, 'error');
  assert.equal(next.recheck.changed, null);
});

test('a result saved before the financial-sector rules were turned on still gets its re-check', async () => {
  // Nobody is there to answer in a trigger. The question only adds notes, so "not sure" keeps verdict and duties.
  const { question } = JSON.parse(readFileSync(new URL('./fixtures/needs-input-financial.json', import.meta.url), 'utf8'));
  const asked = [];
  const backend = (request) => {
    asked.push(request.answers);
    return request.answers?.financial_sector ? classified('HIGH-RISK') : { status: 'needs_input', question };
  };
  const saved = { riskLabel: 'HIGH-RISK', textHash: textHash(OLD), request: { role: 'deployer', answers: { human_final_decision: true } } };
  const next = await nextSavedValue(saved, 'Our bank uses a vendor AI to score loan applicants.', { classifyFn: async (request) => backend(request) });
  assert.deepEqual([next.recheck.status, next.recheck.riskLabel, next.recheck.changed], ['classified', 'HIGH-RISK', false]);
  assert.deepEqual(asked, [{ human_final_decision: true }, { human_final_decision: true, financial_sector: 'unsure' }]);
  // Every other open question can change the verdict, so it still needs a person.
  const open = await nextSavedValue(saved, 'Our bank uses AI.', { classifyFn: async () => ({ status: 'needs_input', question: { id: 'role' } }) });
  assert.deepEqual([open.recheck.status, open.recheck.riskLabel], ['needs_input', null]);
});

test('Jira trigger: a description edit writes the stale mark as the app', async () => {
  let written = null;
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, { value: { riskLabel: 'HIGH-RISK', textHash: textHash(OLD) } });
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('Now we only sort CVs by date.'));
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = (body) => { written = body; return reply(200); };
  const out = await onIssueUpdated({ issue: { key: 'AI-7' }, changelog: { items: [{ fieldId: 'description' }] } });
  assert.equal(out.done, true);
  assert.equal(written.stale, true);
  assert.equal(written.recheck.riskLabel, 'MINIMAL');
});

test('Jira trigger: label or status edits do not even read the work item', async () => {
  const out = await onIssueUpdated({ issue: { key: 'AI-7' }, changelog: { items: [{ fieldId: 'labels' }] } });
  assert.equal(out.done, false);
  assert.equal(calls.length, 0);
});

test('Jira trigger never throws', async () => {
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(500, {});
  const out = await onIssueUpdated({ issue: { key: 'AI-7' }, changelog: { items: [{ fieldId: 'summary' }] } });
  assert.deepEqual(out, { done: false, reason: 'error' });
});

test('Confluence trigger: a page edit bumps the property version with the stale mark', async () => {
  let written = null;
  const PAGE_TEXT = 'Design\n\nAn AI that ranks job applicants.';
  confluenceRoutes['GET /wiki/api/v2/pages/42/properties'] = () => reply(200, { results: [{ id: 'p1', version: { number: 3 }, value: { riskLabel: 'HIGH-RISK', textHash: textHash(PAGE_TEXT) } }] });
  confluenceRoutes['GET /wiki/api/v2/pages/42'] = () => reply(200, { title: 'Design', body: { storage: { value: '<p>An AI that only sorts CVs by date.</p>' } } });
  confluenceRoutes['PUT /wiki/api/v2/pages/42/properties/p1'] = (body) => { written = body; return reply(200, {}); };
  const out = await onPageUpdated({ content: { id: '42' } });
  assert.equal(out.done, true);
  assert.equal(written.version.number, 4);
  assert.equal(written.key, 'actpath_classification');
  assert.equal(written.value.freshness, 'stale');
});

test('issueState tells the panel the saved result is stale, even before the trigger ran', async () => {
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, { value: { riskLabel: 'HIGH-RISK', textHash: textHash(OLD) } });
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('Now we only sort CVs by date.'));
  const out = await handlers.resolver.issueState({ context: { extension: { issue: { key: 'AI-7' } } } });
  assert.equal(out.ok, true);
  assert.equal(out.freshness.stale, true);
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('We use a vendor AI that ranks job applicants.'));
  const fresh = await handlers.resolver.issueState({ context: { extension: { issue: { key: 'AI-7' } } } });
  assert.equal(fresh.freshness.stale, false);
});

test('freshnessFor only passes on a re-check made for the current text', () => {
  const saved = { riskLabel: 'HIGH-RISK', textHash: 'old', staleSince: 's', recheck: { textHash: textHash('older edit') } };
  assert.equal(freshnessFor(saved, 'newest edit').recheck, null);
  assert.equal(freshnessFor(null, 'x'), null);
});

test('decision log: a save and a later edit are recorded, and Verify checks them against the work item', async () => {
  let stored = null;
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = (body) => { stored = body; return reply(200); };
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '1' });
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(204);
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, { value: stored });
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('We use a vendor AI that ranks job applicants.'));
  const saved = await saveResult({ key: 'AI-7', id: '10007', labels: [], text: OLD }, classified('HIGH-RISK'), { description: OLD });
  assert.equal(saved.decision.seq, 1);

  const ctx = { context: { extension: { issue: { key: 'AI-7' } } } };
  const ok = await handlers.resolver.verifyDecisions(ctx);
  assert.equal(ok.status, 'intact');

  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('Now we only sort CVs by date.'));
  await onIssueUpdated({ issue: { key: 'AI-7', id: '10007' }, changelog: { items: [{ fieldId: 'description' }] } });
  const log = await readDecisions('issue', '10007');
  assert.deepEqual(log.entries.map((e) => e.action), ['saved', 'edited']);
  assert.match(log.entries[1].note, /Re-check of the new text: MINIMAL \(differs/);

  // Someone edits the saved property through the REST API: Verify notices.
  stored = { ...stored, riskLabel: 'MINIMAL' };
  const tampered = await handlers.resolver.verifyDecisions(ctx);
  assert.equal(tampered.status, 'mismatch');
  assert.match(tampered.findings.join(' '), /changed outside ActPath/);
});

test('register review summary: an edit the trigger saw makes a review out of date, without reading the text', () => {
  const review = { reviewedAt: '2026-12-14T11:00:00Z', riskLabel: 'HIGH-RISK', textHash: 'h1', independent: true };
  assert.equal(reviewSummary({ riskLabel: 'HIGH-RISK', textHash: 'h1' }, review).state, 'reviewed');
  assert.equal(reviewSummary({ riskLabel: 'HIGH-RISK', textHash: 'h1', stale: true, recheck: { textHash: 'h2' } }, review).state, 'stale');
  assert.equal(reviewSummary({ riskLabel: 'MINIMAL', textHash: 'h1' }, review).state, 'stale', 'verdict changed since the review');
  assert.deepEqual(reviewSummary({ riskLabel: 'HIGH-RISK', textHash: 'h1' }, null), { state: 'unreviewed', reviewedAt: null, independent: null });
  assert.ok(!('reviewer' in reviewSummary({ riskLabel: 'HIGH-RISK', textHash: 'h1' }, { ...review, reviewer: 'acc-1' })));
});

test('searchable review state: an edit makes a valid review stale, and undoing the edit restores it', async () => {
  const { reviewIndex } = await import('../src/review.js');
  const saved = { riskLabel: 'HIGH-RISK', textHash: textHash(OLD) };
  const review = { reviewedAt: '2026-12-14T11:00:00Z', riskLabel: 'HIGH-RISK', textHash: textHash(OLD), independent: true };
  assert.equal(reviewIndex(saved, review, textHash(OLD)), 'current');
  assert.equal(reviewIndex(saved, null, textHash(OLD)), 'needed');
  assert.equal(reviewIndex({ riskLabel: 'MINIMAL' }, null, 'x'), 'not-required');
  assert.equal(reviewIndex(saved, review, 'other'), 'stale');

  let written = null;
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, { value: { ...saved, reviewState: 'current' } });
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-review'] = () => reply(200, { value: review });
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('Now we only sort CVs by date.'));
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = (body) => { written = body; return reply(200); };
  await onIssueUpdated({ issue: { key: 'AI-7', id: '10007' }, changelog: { items: [{ fieldId: 'description' }] } });
  assert.equal(written.reviewState, 'stale');

  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, { value: written });
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, issueWith('We use a vendor AI that ranks job applicants.'));
  await onIssueUpdated({ issue: { key: 'AI-7', id: '10007' }, changelog: { items: [{ fieldId: 'description' }] } });
  assert.equal(written.stale, false);
  assert.equal(written.reviewState, 'current');
});

test('an editorial edit (case, punctuation, spacing) does not mark a result stale', async () => {
  const { fingerprint } = await import('../src/integrity.js');
  const saved = { riskLabel: 'HIGH-RISK', ...fingerprint(OLD) };
  assert.equal(await nextSavedValue(saved, 'cv ranker: we use a vendor AI, that ranks job applicants'), null);
  assert.equal((await nextSavedValue(saved, 'CV ranker. We use a vendor AI that ranks job applicants weekly.', { classifyFn: async () => classified('HIGH-RISK') })).stale, true);
  assert.equal(freshnessFor(saved, 'CV RANKER -- we use a vendor AI that ranks job applicants!').stale, false);
});
