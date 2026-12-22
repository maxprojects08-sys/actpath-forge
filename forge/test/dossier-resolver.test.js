// The dossier resolver end to end with fake Confluence and ActPath API: page read, dossier written, decision logged,
// and a dossier page is never checked as if it were an AI system.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
let routes = {};
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
const dispatch = async (path, init = {}) => {
  const method = init.method ?? 'GET';
  calls.push({ method, path, body: init.body ? JSON.parse(init.body) : undefined });
  const handler = routes[`${method} ${path.split('?')[0]}`];
  return handler ? handler(init.body ? JSON.parse(init.body) : undefined) : reply(404, {});
};
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
const requester = () => ({ requestJira: dispatch, requestConfluence: dispatch });
const classified = {
  status: 'classified',
  system: { title: 't', role: 'provider', annex_iii_points: [{ point_code: '4(a)', title: 'Recruitment' }], understood: [] },
  verdict: { label: 'HIGH-RISK', plain_label: 'High-risk', why: 'w', legal_basis: [], verified: true },
  duties: [{ id: 'd9', title: 'Risk management', article: 'Article 9', eurlex_url: 'https://eur-lex.europa.eu/x', applies_from: '2027-12-02', in_force: false }],
  duty_ids: ['d9'], citations: [], next_deadline: { date: '2027-12-02', days: 353, duty_count: 1 }, duty_count: 1,
  provenance: { graph_version: 'g', as_of: '2026-12-14' },
};
let backend = () => classified;
mock.module('@forge/api', {
  defaultExport: { asUser: requester, asApp: requester },
  namedExports: { route, fetch: async (_url, init) => reply(200, backend(init.body ? JSON.parse(init.body) : undefined)) },
});
class FakeResolver { constructor() { this.defs = {}; } define(n, f) { this.defs[n] = f; } getDefinitions() { return this.defs; } }
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { setClassifyCache } = await import('../src/actpath.js');
const handlers = await import('../src/index.js');
const { readDecisions, setDecisionStore, verifyDecisions } = await import('../src/decisions.js');
setClassifyCache(null);
let logs = new Map();
setDecisionStore({ get: async (k) => logs.get(k), set: async (k, v) => { logs.set(k, v); } });

const page = (id, title) => ({ id, title, spaceId: '98', body: { storage: { value: '<p>We build an AI that ranks job applicants for employers.</p>' } } });
const ctx = (id) => ({ payload: {}, context: { extension: { content: { id } } } });

beforeEach(() => {
  logs = new Map(); calls.length = 0;
  routes = {
    'GET /wiki/api/v2/pages/42': () => reply(200, page('42', 'CV ranking')),
    'GET /wiki/api/v2/pages/43': () => reply(200, page('43', 'AI Act dossier: CV ranking')),
    'GET /wiki/api/v2/pages': () => reply(200, { results: [] }),
    'POST /wiki/api/v2/pages': () => reply(200, { id: '555', _links: { webui: '/spaces/ENGS/pages/555' } }),
  };
});

test('the dossier and the saved result cover every duty the panel lists, not the usual twelve', async (t) => {
  t.after(() => { backend = () => classified; });
  const duties = Array.from({ length: 20 }, (_, i) => ({ ...classified.duties[0], id: `d${i}`, title: `Duty number ${i}`, article: `Article ${i + 8}` }));
  backend = (body) => ({ ...classified, duties: body.all_duties ? duties : duties.slice(0, 12), duty_ids: duties.map(({ id }) => id), duty_count: 20 });
  const out = await handlers.resolver.createDossier(ctx('42'));
  assert.equal(out.ok, true, out.error);
  const written = calls.find((c) => c.method === 'POST').body.body.value;
  for (const duty of duties) assert.ok(written.includes(duty.title), duty.title);
  assert.doesNotMatch(written, /And \d+ more/);
  routes['POST /wiki/api/v2/pages/42/properties'] = () => reply(200, {});
  routes['GET /wiki/api/v2/pages/42/labels'] = () => reply(200, { results: [] });
  routes['POST /wiki/rest/api/content/42/label'] = () => reply(200, {});
  const saved = await handlers.resolver.savePage(ctx('42'));
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.result.duties.length, 20);
});

test('a page whose label Confluence refuses still has a log entry for the result it now holds', async () => {
  routes['POST /wiki/api/v2/pages/42/properties'] = () => reply(200, {});
  routes['GET /wiki/api/v2/pages/42/labels'] = () => reply(200, { results: [] });
  routes['POST /wiki/rest/api/content/42/label'] = () => reply(503, {});
  const out = await handlers.resolver.savePage(ctx('42'));
  // The register finds pages by their label, so a page without one is worth a second try.
  assert.equal(out.ok, false);
  const stored = calls.find((c) => c.path.endsWith('/pages/42/properties') && c.method === 'POST').body.value;
  assert.equal(verifyDecisions(await readDecisions('page', '42'), stored, null).status, 'intact');
});

test('createDossier writes a child page and records it in the page decision log', async () => {
  const out = await handlers.resolver.createDossier(ctx('42'));
  assert.equal(out.ok, true, out.error);
  assert.equal(out.created, true);
  assert.equal(out.url, '/wiki/spaces/ENGS/pages/555');
  assert.equal(out.required, true);
  const post = calls.find((c) => c.method === 'POST');
  assert.equal(post.body.parentId, '42');
  assert.equal(post.body.title, 'AI Act dossier: CV ranking');
  assert.match(post.body.body.value, /Article 9/);
  const log = await readDecisions('page', '42');
  assert.equal(log.entries.at(-1).action, 'dossier');
  assert.match(log.entries.at(-1).note, new RegExp(out.fingerprint.slice(0, 16)));
});

test('a dossier page is not checked, saved or turned into another dossier', async () => {
  for (const key of ['classifyPage', 'savePage', 'createDossier']) {
    const out = await handlers.resolver[key](ctx('43'));
    assert.equal(out.ok, false, key);
    assert.equal(out.code, 'dossier_page', key);
    assert.equal(out.retryable, false, key);
  }
  assert.equal(calls.filter((c) => c.method !== 'GET').length, 0);
});

test('a dossier missing its search version is updated using the current page version', async () => {
  routes['GET /wiki/api/v2/pages'] = () => reply(200, { results: [{ id: '555' }] });
  routes['GET /wiki/api/v2/pages/555'] = () => reply(200, { id: '555', version: { number: 7 } });
  routes['PUT /wiki/api/v2/pages/555'] = () => reply(200, { id: '555' });
  const result = await handlers.resolver.createDossier(ctx('42'));
  assert.equal(result.ok, true, result.error);
  assert.equal(result.created, false);
  assert.equal(result.url, '/wiki/pages/viewpage.action?pageId=555');
  assert.equal(calls.find((call) => call.method === 'PUT').body.version.number, 8);
  assert.ok(calls.every((call) => call.method !== 'POST'));
});

test('missing page context returns a bounded error without calling Confluence', async () => {
  for (const name of ['pageState', 'savePage', 'verifyDecisions']) {
    const result = await handlers.resolver[name]({ context: {}, payload: { pageId: '42' } });
    assert.equal(result.ok, false, name);
    assert.equal(result.retryable, false, name);
    assert.ok(result.code, name);
  }
  assert.equal(calls.length, 0);
});

test('a Confluence permission failure keeps the default byline', async () => {
  routes['GET /wiki/api/v2/pages/42/properties'] = () => reply(403);
  const title = await handlers.pageBylineProperties(ctx('42').context);
  assert.equal(title.title, 'EU AI Act check');
});
