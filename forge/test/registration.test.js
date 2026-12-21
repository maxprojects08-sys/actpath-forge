import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const title = 'Eligibility assessment';
const body = '<p>Provider name: Example &amp; Sons</p><p>Intended purpose: An AI model helps assess eligibility for a public benefit.</p><p>FRIA findings summary: Confirm a route to appeal.</p>';
const page = { id: '42', spaceId: '98', title, body: { storage: { value: body } } };
const saved = {
  riskLabel: 'HIGH-RISK', role: 'deployer', annexIiiPoints: '5(a)', articles: ['Article 49(3)'],
  evaluatedAsOf: '2026-12-15', request: { role: 'deployer', annex_iii_points: ['5(a)'], answers: { public_body: true } },
};
function assessment(role, duty, point = '5(a)') {
  return {
    status: 'classified', verdict: { label: 'HIGH-RISK' },
    system: { role, annex_iii_points: [{ point_code: point }] },
    duties: duty ? [{ id: duty, applies_from: '2027-12-02' }] : [],
    duty_ids: duty ? [duty] : [],
  };
}
const provider = assessment('provider', 'provider_registration');
const deployer = assessment('deployer', 'deployer_public_registration');
const calls = [];
const requests = [];
let enabled, classified, currentSaved, draft;
const reply = (status, data) => ({ status, ok: status < 300, json: async () => data, text: async () => JSON.stringify(data) });
const route = (strings, ...values) => strings.reduce((path, part, index) =>
  path + part + (index < values.length ? encodeURIComponent(values[index]) : ''), '');

async function confluence(path, init = {}) {
  const method = init.method ?? 'GET';
  const pathname = path.split('?')[0];
  const value = init.body ? JSON.parse(init.body) : null;
  calls.push({ method, pathname, value });
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/42') return reply(200, page);
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/43') {
    return reply(200, { ...page, id: '43', title: 'AI Act registration: Eligibility assessment' });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/42/properties') {
    return reply(200, { results: currentSaved ? [{ id: '8', value: currentSaved }] : [] });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages') {
    const query = new URLSearchParams(path.split('?')[1]);
    assert.equal(query.get('title'), 'AI Act registration: Eligibility assessment');
    return reply(200, { results: draft ? [{ id: draft.id }] : [] });
  }
  if (method === 'GET' && pathname === '/wiki/api/v2/pages/55') return reply(200, draft);
  if (method === 'POST' && pathname === '/wiki/api/v2/pages') {
    draft = { ...value, id: '55', version: { number: 1 } };
    return reply(201, draft);
  }
  if (method === 'PUT' && pathname === '/wiki/api/v2/pages/55') {
    draft = { ...draft, ...value };
    return reply(200, draft);
  }
  assert.fail('Unexpected Confluence call: ' + method + ' ' + path);
}

const client = () => ({ requestConfluence: confluence });
mock.module('@forge/api', {
  defaultExport: { asUser: client, asApp: client },
  namedExports: { route, fetch: async (_url, init) => {
    requests.push(JSON.parse(init.body));
    return reply(200, typeof classified === 'function' ? classified(requests.at(-1)) : classified);
  } },
});
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => key === 'actpath-settings' ? enabled : undefined,
} } });
class FakeResolver {
  constructor() { this.definitions = {}; }
  define(key, handler) { this.definitions[key] = handler; }
  getDefinitions() { return this.definitions; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { setClassifyCache } = await import('../src/actpath.js');
const { resolver, classifyConfluencePage, compareWhatIf, exportObligationsChecklist } = await import('../src/index.js');
const { buildRegistration } = await import('../src/registration/build.js');
const { registrationDuties, savedRegistrationEligible } = await import('../src/registration/eligibility.js');
const { esc } = await import('../src/dossier/build.js');
const { penaltyFor } = await import('../src/legal/penalties.js');
const { pageProperty } = await import('../src/confluenceSave.js');
const { readPage } = await import('../src/confluence.js');
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx');
const contextFor = (id = '42', payload = { role: 'provider', asOf: '2026-12-15' }) => ({
  context: { extension: { content: { id } } }, payload,
});

setClassifyCache(null);
beforeEach(() => {
  calls.length = 0;
  requests.length = 0;
  enabled = { registrationDraftEnabled: true };
  classified = provider;
  currentSaved = null;
  draft = null;
});

test('Annex VIII Sections A and C quote every point verbatim, alongside real Article 49 timing', async () => {
  const graph = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const source = await readPage('42');
  for (const [result, paragraph, range, section] of [[provider, 1, [1, 13], 'A'], [deployer, 3, [21, 25], 'C']]) {
    const draft = buildRegistration({ page: source, request: {}, result });
    assert.equal(draft.title, 'AI Act registration: ' + title);
    const law = graph.nodes.find(({ id }) => id === 'text_art_49_par_' + paragraph);
    assert.ok(draft.storage.includes('<blockquote><p>' + esc(law.verbatim_text) + '</p></blockquote>'));
    assert.equal((draft.storage.match(new RegExp('Annex VIII Section ' + section + ', point', 'g')) ?? []).length, range[1] - range[0] + 1);
    for (let point = range[0]; point <= range[1]; point += 1) {
      const legal = graph.nodes.find(({ id }) => id === 'text_anx_viii_point_' + String(point).padStart(3, '0'));
      assert.ok(draft.storage.includes('<blockquote><p>' + esc(legal.verbatim_text) + '</p></blockquote>'), legal.id);
      assert.ok(draft.storage.includes('href="' + esc(legal.source_url) + '"'), legal.id);
    }
    assert.match(draft.storage, /applies from 2027-12-02/);
    assert.match(draft.storage, /To complete/);
    assert.match(draft.fingerprint, /^[a-f0-9]{64}$/);
    if (section === 'A') assert.match(draft.storage, /Example &amp; Sons/);
    else assert.match(draft.storage, /Confirm a route to appeal/);
  }
});

test('the Article 49(4) exception flags the secure section and withholds its excluded fields', async () => {
  const source = await readPage('42');
  const result = assessment('deployer', 'deployer_public_registration', '6(a)');
  const draft = buildRegistration({ page: source, request: {}, result });
  assert.match(draft.storage, /Confirm whether the secure section applies/);
  assert.match(draft.storage, /Confirm whether Article 49\(4\) allows this field/);
  assert.doesNotMatch(draft.storage, /Confirm a route to appeal/);
  assert.match(draft.storage, /Annex VIII Section C, point 5/);
});

test('only high-risk Annex III uses with a matching backend duty are eligible', () => {
  for (const result of [
    assessment('deployer', null), assessment('deployer', 'provider_registration'),
    assessment('provider', 'provider_registration', '2'), assessment('provider', 'provider_registration', '2(a)'),
    { ...provider, verdict: { label: 'TRANSPARENCY' } }, { ...provider, status: 'needs_input' },
    { ...provider, system: { role: 'provider' } },
  ]) assert.deepEqual(registrationDuties(result), []);
  const compact = { ...deployer, duties: [] };
  assert.deepEqual(registrationDuties(compact), [{ section: 'C', appliesFrom: null }]);
  assert.equal(savedRegistrationEligible(pageProperty(compact, saved.request, {}, true)), true);
  assert.equal(savedRegistrationEligible({ ...saved, articles: [] }), false);
  assert.equal(savedRegistrationEligible({ ...saved, registrationEligible: false }), false);
});

test('classify and page state preserve the previous response with the setting absent or disabled', async () => {
  for (const settings of [undefined, { registrationDraftEnabled: false }]) {
    enabled = settings;
    const source = await readPage('42');
    const response = await resolver.classifyPage(contextFor());
    assert.equal(JSON.stringify(response), JSON.stringify({
      ok: true, pageId: '42', title, request: { description: source.text, role: 'provider', as_of: '2026-12-15' },
      notices: [], result: { ...provider, penalty: penaltyFor(provider.verdict) },
    }));
    assert.equal(JSON.stringify(await resolver.pageState(contextFor())),
      '{"ok":true,"pageId":"42","saved":null,"freshness":null}');
    assert.equal((await resolver.classifyPage(contextFor('43'))).ok, true);
    assert.equal(Object.hasOwn(pageProperty(provider, response.request, source), 'registrationEligible'), false);
    const before = calls.length;
    const failure = await resolver.createRegistrationDraft(contextFor());
    assert.equal(failure.code, 'registration_disabled');
    assert.equal(calls.length, before, 'disabled action never calls Confluence');
  }
});

test('an enabled provider check creates one child and a saved public deployer can update it', async () => {
  assert.equal((await resolver.classifyPage(contextFor())).registrationDraft, true);
  const first = await resolver.createRegistrationDraft(contextFor());
  assert.equal(first.ok, true, first.error);
  assert.equal(first.created, true);
  assert.equal(draft.parentId, '42');
  assert.match(draft.body.value, /Section A/);
  currentSaved = saved;
  classified = deployer;
  assert.equal((await resolver.pageState(contextFor())).registrationDraft, true);
  const second = await resolver.createRegistrationDraft(contextFor('42', { fromSaved: true, role: 'provider' }));
  assert.equal(second.ok, true, second.error);
  assert.equal(second.id, first.id);
  assert.equal(second.created, false);
  assert.equal(draft.version.number, 2);
  assert.match(draft.body.value, /Section C/);
  assert.deepEqual(requests.at(-1), {
    description: (await readPage('42')).text, role: 'deployer', annex_iii_points: ['5(a)'],
    answers: saved.request.answers, as_of: saved.evaluatedAsOf, all_duties: true,
  });
  assert.deepEqual(calls.filter(({ method }) => method !== 'GET').map(({ method }) => method), ['POST', 'PUT']);
});

test('a result saved before the financial-sector rules were turned on still creates its draft', async () => {
  const unanswered = JSON.parse(readFileSync(new URL('./fixtures/needs-input-financial.json', import.meta.url), 'utf8'));
  currentSaved = saved;
  classified = ({ answers }) => (answers.financial_sector ? deployer : unanswered);
  const output = await resolver.createRegistrationDraft(contextFor('42', { fromSaved: true }));
  assert.equal(output.ok, true, output.error);
  assert.deepEqual(requests.map(({ answers }) => answers),
    [saved.request.answers, { ...saved.request.answers, financial_sector: 'unsure' }]);
});

test('a stale saved result, an absent duty and a same-title page under another parent are refused', async () => {
  currentSaved = { ...saved, textHash: 'changed' };
  assert.equal((await resolver.pageState(contextFor())).registrationDraft, false);
  assert.equal((await resolver.createRegistrationDraft(contextFor('42', { fromSaved: true }))).ok, false);
  assert.equal(requests.length, 0);
  classified = assessment('deployer', null);
  assert.equal((await resolver.createRegistrationDraft(contextFor())).ok, false);
  classified = provider;
  draft = { id: '55', parentId: '77', version: { number: 4 } };
  const collision = await resolver.createRegistrationDraft(contextFor());
  assert.equal(collision.ok, false);
  assert.match(collision.error, /different source page/);
  assert.ok(calls.every(({ method }) => method === 'GET'));
});

test('generated registration pages cannot be checked, saved or turned into more evidence', async () => {
  for (const key of ['classifyPage', 'savePage', 'createDossier', 'createFria', 'createRegistrationDraft']) {
    const response = await resolver[key](contextFor('43'));
    assert.equal(response.code, 'registration_page', key);
    assert.equal(response.retryable, false, key);
  }
  for (const action of [classifyConfluencePage, compareWhatIf, exportObligationsChecklist]) {
    const response = await action({ pageId: '43', change: '{"role":"provider"}' });
    assert.equal(response.status, 'error');
    assert.match(response.error, /registration draft/);
  }
  assert.equal(requests.length, 0);
  assert.ok(calls.every(({ method }) => method === 'GET'));
});

test('the real page panel hides the action when disabled and opens the returned draft for eligible results', async () => {
  for (const mode of ['disabled', 'current', 'saved']) {
    const invocations = [];
    globalThis.__invoke = async (key, payload) => {
      invocations.push([key, payload]);
      if (key === 'pageState') return { ok: true, saved, ...(mode === 'saved' ? { registrationDraft: true } : {}) };
      if (key === 'createRegistrationDraft') {
        return { ok: true, title: 'AI Act registration: ' + title, url: '/wiki/pages/viewpage.action?pageId=55' };
      }
      if (mode === 'saved') return { ok: true, result: { status: 'needs_input', question: { question: 'Who uses it?', options: [] } } };
      return { ok: true, result: deployer, ...(mode === 'current' ? { registrationDraft: true } : {}) };
    };
    let panel;
    await act(async () => { panel = TestRenderer.create(React.createElement(PagePanel)); });
    const registration = panel.root.findAllByType('Button').find(({ children }) => children.includes('Create EU database registration draft'));
    assert.equal(Boolean(registration), mode !== 'disabled', mode);
    if (registration) {
      await act(async () => { await registration.props.onClick(); });
      const request = invocations.find(([key]) => key === 'createRegistrationDraft');
      assert.equal(request?.[1].fromSaved, mode === 'saved' ? true : undefined);
      assert.ok(panel.root.findAllByType('Link').some(({ props }) => props.href === '/wiki/pages/viewpage.action?pageId=55'));
    }
    await act(async () => panel.unmount());
  }
});
