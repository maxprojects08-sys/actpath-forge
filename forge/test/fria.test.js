import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const source = { id: '42', title: 'Credit assessment', spaceId: '98', body: 'Intended purpose: Score <new> loan applications.\nAffected persons: people applying for a loan & guarantors.' };
source.text = source.title + '\n\n' + source.body;
const saved = {
  riskLabel: 'HIGH-RISK', role: 'deployer', annexIiiPoints: '5(b)', articles: ['Article 27(1)'],
  evaluatedAsOf: '2026-12-15', request: { role: 'deployer', annex_iii_points: ['5(b)'], answers: { human_final_decision: true } },
};
const result = {
  status: 'classified', verdict: { label: 'HIGH-RISK' },
  system: { role: 'deployer', annex_iii_points: [{ point_code: '5(b)', title: 'Creditworthiness' }] },
  duties: [
    { id: 'deployer_fundamental_rights_assessment', article: 'Article 27(1)', applies_from: '2027-12-02' },
    { id: 'deployer_human_oversight', article: 'Article 26(2)', title: 'Assign human oversight' },
  ],
  provenance: { as_of: '2026-12-15', graph_version: 'test-graph' },
};
const calls = [];
let currentSaved, classified, draft, apiRequests;
const reply = (status, data) => ({ status, ok: status < 300, json: async () => data, text: async () => JSON.stringify(data) });
const route = (strings, ...values) => strings.reduce((path, part, index) =>
  path + part + (index < values.length ? encodeURIComponent(values[index]) : ''), '');

async function confluence(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : null;
  const pathname = path.split('?')[0];
  calls.push({ method, pathname, body });
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/42') {
    return reply(200, { ...source, body: { storage: { value: '<p>We use AI to assess loan applicants.</p>' } } });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/43') {
    return reply(200, { ...source, title: 'AI Act FRIA: Credit assessment' });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/42/properties') {
    return reply(200, { results: currentSaved ? [{ value: currentSaved }] : [] });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages') {
    const query = new URLSearchParams(path.split('?')[1]);
    assert.equal(query.get('title'), 'AI Act FRIA: Credit assessment');
    return reply(200, { results: draft ? [{ id: draft.id }] : [] });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/55') return reply(200, draft);
  if (method === 'POST' && pathname === '/wiki/api/v2/pages') {
    draft = { ...body, id: '55', version: { number: 1 } };
    return reply(201, draft);
  }
  if (method === 'PUT' && pathname === '/wiki/api/v2/pages/55') {
    draft = { ...draft, ...body };
    return reply(200, draft);
  }
  throw new Error('Unexpected Confluence call: ' + method + ' ' + path);
}

const client = () => ({ requestConfluence: confluence });
mock.module('@forge/api', {
  defaultExport: { asUser: client, asApp: client },
  namedExports: { route, fetch: async (_url, init) => {
    apiRequests.push(JSON.parse(init.body));
    return reply(200, typeof classified === 'function' ? classified(apiRequests.at(-1)) : classified);
  } },
});
class FakeResolver {
  constructor() { this.definitions = {}; }
  define(key, handler) { this.definitions[key] = handler; }
  getDefinitions() { return this.definitions; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { setClassifyCache } = await import('../src/actpath.js');
const { classifyConfluencePage, compareWhatIf, exportObligationsChecklist, resolver } = await import('../src/index.js');
const { pageProperty } = await import('../src/confluenceSave.js');
const { buildFria } = await import('../src/fria/build.js');
const { esc, dossierFingerprint } = await import('../src/dossier/build.js');
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx');
const contextFor = (id = '42') => ({ context: { extension: { content: { id } } }, payload: { role: 'provider', asOf: '2035-01-01' } });

setClassifyCache(null);
beforeEach(() => {
  calls.length = 0;
  apiRequests = [];
  classified = result;
  currentSaved = saved;
  draft = null;
});

test('only an eligible saved Annex III deployer result exposes the action in the actual page panel', async () => {
  const question = { status: 'needs_input', question: { question: 'Who uses the system?', options: [] } };
  for (const [label, property, expected, liveResult = result] of [
    ['no saved result even when the live result qualifies', null, false],
    ['saved Article 27 duty', saved, true],
    ['new saved marker when the article was omitted from citations', { ...saved, articles: [], friaEligible: true }, true],
    ['no Article 27 duty', { ...saved, articles: ['Article 26(2)'] }, false],
    ['provider', { ...saved, role: 'provider' }, false],
    ['Annex I only', { ...saved, annexIiiPoints: null }, false],
    ['not high-risk', { ...saved, riskLabel: 'MINIMAL' }, false],
    ['saved result reopened while the live check asks a question', saved, true, question],
    ['saved result marked stale', { ...saved, stale: true }, false],
  ]) {
    globalThis.__invoke = async (key) => key === 'pageState' ? { ok: true, saved: property } : { ok: true, result: liveResult };
    let panel;
    await act(async () => { panel = TestRenderer.create(React.createElement(PagePanel)); });
    const buttons = panel.root.findAllByType('Button');
    assert.equal(buttons.some(({ children }) => children.includes('Create FRIA draft')), expected, label);
    await act(async () => panel.unmount());
  }
});

test('a saved result can retain eligibility even when its compact duties omit Article 27', () => {
  const compact = { ...result, duties: [], duty_ids: ['deployer_fundamental_rights_assessment'] };
  assert.equal(pageProperty(compact, saved.request, source).friaEligible, true);
  assert.equal(pageProperty({ ...compact, duty_ids: [] }, saved.request, source).friaEligible, false);
});

test('draft headings and notification and DPIA quotes match the legal graph', () => {
  const graph = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const { storage, title, fingerprint } = buildFria({ page: source, request: saved.request, result });
  assert.equal(title, 'AI Act FRIA: Credit assessment');
  for (const point of 'abcdef') {
    const legal = graph.nodes.find(({ id }) => id === 'text_art_27_point_' + point + '_par_1');
    assert.ok(storage.includes('<h2>' + esc(legal.verbatim_text) + '</h2>'), point);
    assert.ok(storage.includes(esc(legal.source_url)), point);
  }
  for (const paragraph of [3, 4]) {
    const legal = graph.nodes.find(({ id }) => id === 'text_art_27_par_' + paragraph);
    assert.ok(storage.includes('<blockquote><p>' + esc(legal.verbatim_text) + '</p></blockquote>'), paragraph);
    assert.ok(storage.includes(esc(legal.source_url)), paragraph);
  }
  assert.equal((storage.match(/To complete:/g) ?? []).length, 6);
  assert.match(storage, /Score &lt;new&gt; loan applications/);
  assert.match(storage, /people applying for a loan &amp; guarantors/);
  assert.match(storage, /Article 26\(2\) · Assign human oversight/);
  assert.match(storage, /applies from: 2027-12-02 \(rules evaluated as of 2026-12-15\)/);
  assert.match(storage, /draft for human review.*Legal information, not legal advice/);
  assert.equal(fingerprint, dossierFingerprint({ pageText: source.text, request: saved.request, result }));
  assert.ok(storage.includes('<code>' + fingerprint + '</code>'));
});

test('a purpose alone does not supply affected people, oversight measures, or a date', () => {
  const limited = { ...result, duties: [{ article: 'Article 27(1)' }] };
  const { storage } = buildFria({ page: { ...source, body: 'We use credit scoring.' }, request: {}, result: limited });
  assert.doesNotMatch(storage, /Affected persons or groups named|Oversight duties in the saved check|2027-12-02/);
  assert.match(storage, /To complete\. The engine did not return a date/);
  assert.match(storage, /Confirm the categories of people and groups likely to be affected/);
});

test('resolver uses saved facts and as-of date, then creates and versions the same child page', async () => {
  const first = await resolver.createFria(contextFor());
  const second = await resolver.createFria(contextFor());
  assert.equal(first.ok, true, first.error);
  assert.equal(first.created, true);
  assert.equal(second.ok, true, second.error);
  assert.equal(second.created, false);
  assert.equal(first.id, second.id);
  assert.deepEqual(apiRequests.map(({ role, as_of, all_duties }) => [role, as_of, all_duties]),
    [['deployer', '2026-12-15', true], ['deployer', '2026-12-15', true]]);
  assert.deepEqual(apiRequests[0].answers, saved.request.answers);
  assert.deepEqual(calls.filter(({ method }) => method !== 'GET').map(({ method }) => method), ['POST', 'PUT']);
  assert.equal(draft.parentId, '42');
  assert.equal(draft.version.number, 2);
});

test('a result saved before the financial-sector rules were turned on still creates its draft', async () => {
  const unanswered = JSON.parse(readFileSync(new URL('./fixtures/needs-input-financial.json', import.meta.url), 'utf8'));
  classified = ({ answers }) => (answers.financial_sector ? result : unanswered);
  const output = await resolver.createFria(contextFor());
  assert.equal(output.ok, true, output.error);
  assert.deepEqual(apiRequests.map(({ answers }) => answers),
    [saved.request.answers, { ...saved.request.answers, financial_sector: 'unsure' }]);
});

test('a same-title page under another parent is never overwritten', async () => {
  draft = { id: '55', parentId: '77', version: { number: 4 } };
  const output = await resolver.createFria(contextFor());
  assert.equal(output.ok, false);
  assert.match(output.error, /different source page/);
  assert.ok(calls.every(({ method }) => method === 'GET'));
});

test('the resolver refuses unsaved, stale and no-longer-eligible results before a Confluence write', async () => {
  for (const property of [null, { ...saved, textHash: 'old' }, saved]) {
    currentSaved = property;
    classified = { ...result, duties: [] };
    const output = await resolver.createFria(contextFor());
    assert.equal(output.ok, false);
  }
  assert.equal(apiRequests.length, 1, 'only a current eligible saved record is sent to the engine');
  assert.ok(calls.every(({ method }) => method === 'GET'));
});

test('generated FRIA pages cannot be checked, saved, or converted into more evidence', async () => {
  for (const key of ['classifyPage', 'savePage', 'createDossier', 'createFria']) {
    const response = await resolver[key](contextFor('43'));
    assert.equal(response.code, 'fria_page', key);
    assert.equal(response.retryable, false, key);
  }
  for (const action of [classifyConfluencePage, compareWhatIf, exportObligationsChecklist]) {
    const agent = await action({ pageId: '43', change: '{"role":"provider"}' });
    assert.equal(agent.status, 'error', action.name);
    assert.match(agent.error, /FRIA draft/, action.name);
  }
  assert.equal(apiRequests.length, 0);
  assert.ok(calls.every(({ method }) => method === 'GET'));
});
