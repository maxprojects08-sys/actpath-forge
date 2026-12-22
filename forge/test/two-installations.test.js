// ActPath is installed twice on a site, once in Jira and once in Confluence, and Forge storage is not shared:
// "data stored in Jira is not accessible from Confluence or vice versa"
// (https://developer.atlassian.com/platform/forge/storage-reference/kvs/). The Rovo agent and MCP clients can run in
// either installation. These tests give each installation its own store.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const KEY = 'AI-7';
const stores = { jira: new Map(), confluence: new Map() };
let installation;
let verdict;
let properties;

const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body ?? null) });
const adf = (value) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] });

async function jira(path, init = {}) {
  const property = /\/properties\/([\w-]+)$/.exec(path)?.[1];
  if (property && init.method === 'PUT') { properties.set(property, JSON.parse(init.body)); return reply(200); }
  if (property) return properties.has(property) ? reply(200, { value: structuredClone(properties.get(property)) }) : reply(404, {});
  if (path.endsWith('/comment')) return reply(201, { id: '1' });
  if (path === '/rest/api/3/search/jql') {
    return reply(200, { issues: [{ key: KEY, id: '203', fields: { summary: 'CV ranker' }, properties: Object.fromEntries(properties) }] });
  }
  if (path.startsWith('/rest/api/3/mypermissions')) return reply(200, { permissions: { ADMINISTER_PROJECTS: { havePermission: true } } });
  if (init.method === 'PUT') return reply(204);
  return reply(200, { key: KEY, id: '203', fields: {
    summary: 'CV ranker', description: adf('An AI model ranks the CVs of job applicants for our recruiters.'), labels: [], reporter: { accountId: 'reporter' },
  } });
}

async function confluence(path) {
  if (path.startsWith('/wiki/api/v2/pages/42/properties')) return reply(200, { results: [] });
  return reply(200, { id: '42', spaceId: '98', title: 'Benefit checks', body: { storage: { value: '<p>An AI model decides who is eligible for a public benefit.</p>' } } });
}

const client = () => ({ requestJira: jira, requestConfluence: confluence, requestTeamworkGraph: async () => reply(404, {}) });
mock.module('@forge/api', {
  defaultExport: { asUser: client, asApp: client },
  namedExports: {
    route: (parts, ...values) => String.raw({ raw: parts }, ...values.map(encodeURIComponent)),
    webTrigger: { getUrl: async () => 'https://example.test/x' },
    fetch: async () => reply(200, {
      status: 'classified', system: { title: 'System', role: 'provider', annex_iii_points: [{ point_code: '5(a)' }], understood: [] },
      verdict: { label: verdict, plain_label: verdict, why: 'w', legal_basis: [] },
      duties: [{ id: 'provider_registration', applies_from: '2027-12-02' }], duty_count: 1, duty_ids: ['provider_registration'],
      candidate_uses: [], citations: [], provenance: { graph_version: 'g', as_of: '2026-12-14' }, disclaimer: 'd',
    }),
  },
});
mock.module('@forge/kvs', { namedExports: {
  WhereConditions: { beginsWith: (prefix) => prefix },
  kvs: {
    get: async (key) => structuredClone(stores[installation].get(key)),
    set: async (key, value) => { stores[installation].set(key, structuredClone(value)); },
    delete: async (key) => { stores[installation].delete(key); },
    query: () => ({ where: (_, prefix) => ({ limit: () => ({ getMany: async () => ({
      results: [...stores[installation]].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value })),
    }) }) }) }),
  },
} });
mock.module('@forge/resolver', { defaultExport: class {
  definitions = {};
  define(name, fn) { this.definitions[name] = fn; }
  getDefinitions() { return this.definitions; }
} });

const { resolver, listClassifiedIssues, publishFindingToGraph, saveClassificationToIssue } = await import('../src/index.js');
const { Settings, SettingsView } = await importBundled('src/frontend/settings.jsx');
const manifest = parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'));

const caller = () => ({ installContext: `ari:cloud:${installation}::site/0a1b2c3d-0000-4000-8000-000000000000`, principal: { accountId: 'someone' } });
const panel = (name, payload = {}) => resolver[name]({ payload, context: { accountId: 'someone', extension: { issue: { key: KEY } } } });
const page = (name, payload = {}) => resolver[name]({ payload, context: { accountId: 'someone', extension: { content: { id: '42' } } } });
const settings = (name, moduleKey, payload = {}) => resolver[name]({ payload, context: { accountId: 'admin', moduleKey } });

beforeEach(() => {
  stores.jira.clear();
  stores.confluence.clear();
  properties = new Map();
  installation = 'jira';
  verdict = 'HIGH-RISK';
});

test('Confluence has its own ActPath settings page, so its admin can switch registration drafts off', async () => {
  const [wiki] = manifest.modules['confluence:globalSettings'] ?? [];
  assert.equal(wiki?.resource, 'settings');
  assert.equal(wiki?.render, 'native');
  installation = 'confluence';
  assert.equal((await page('classifyPage')).registrationDraft, true, 'on until an admin decides otherwise');
  assert.equal((await settings('saveSettings', wiki.key, { settings: { registrationDraftEnabled: false } })).ok, true);
  assert.equal((await settings('getSettings', wiki.key)).settings.registrationDraftEnabled, false);
  assert.equal((await page('classifyPage')).registrationDraft, undefined);
});

test('Jira and Confluence keep their settings apart, and only their own settings pages may change them', async () => {
  await settings('saveSettings', 'actpath-settings', { settings: { registrationDraftEnabled: false, requireIndependentReviewer: false } });
  installation = 'confluence';
  const wiki = await settings('getSettings', 'actpath-settings-wiki');
  assert.equal(wiki.settings.registrationDraftEnabled, true);
  assert.equal(wiki.product, 'confluence');
  assert.equal(wiki.configured, false);
  assert.equal(wiki.settings.requireIndependentReviewer, true);
  installation = 'jira';
  assert.equal((await settings('getSettings', 'actpath-settings')).product, 'jira');
  for (const moduleKey of ['actpath-register-wiki', 'actpath-page-byline', 'constructor', undefined]) {
    assert.equal((await settings('getSettings', moduleKey)).code, 'forbidden', moduleKey);
    assert.equal((await settings('saveSettings', moduleKey, { settings: { gateEnabled: false } })).code, 'forbidden', moduleKey);
  }
  assert.equal((await settings('getSettings', 'actpath-settings')).settings.gateEnabled, true);
});

test('someone who meets the switched-off draft is sent to the settings page that has the switch', async () => {
  installation = 'confluence';
  await settings('saveSettings', 'actpath-settings-wiki', { settings: { registrationDraftEnabled: false } });
  const refused = await page('createRegistrationDraft');
  assert.equal(refused.code, 'registration_disabled');
  assert.match(refused.error, /Confluence admin.*Confluence settings/);
});

/** The words on the screen. */
const words = (node) => (Array.isArray(node) ? node.map(words).join(' ') : typeof node === 'string' ? node
  : node ? [node.props?.title, words(node.children ?? [])].filter((part) => typeof part === 'string').join(' ') : '');

async function shown(product) {
  let view;
  await act(async () => {
    view = TestRenderer.create(React.createElement(SettingsView, {
      settings: { gateEnabled: true, requireIndependentReviewer: true }, product, onSave: async () => ({ ok: true }),
    }));
  });
  return { switches: view.root.findAllByType('Toggle').map(({ props }) => props.id), copy: words(view.toJSON()) };
}

test('each settings page shows only the switches that work in its product', async () => {
  const jiraPage = await shown('jira');
  assert.ok(jiraPage.switches.includes('actpath-gate') && jiraPage.switches.includes('actpath-independent'));
  assert.ok(!jiraPage.switches.includes('actpath-registration-draft'));
  assert.match(jiraPage.copy, /EU database registration drafts.*Confluence settings/);
  const wikiPage = await shown('confluence');
  assert.ok(wikiPage.switches.includes('actpath-registration-draft'));
  for (const id of ['actpath-gate', 'actpath-independent', 'actpath-audit-binder']) assert.ok(!wikiPage.switches.includes(id), id);
  assert.doesNotMatch(wikiPage.copy, /Check my setup|(Turn|Add) the gate|every project on this site/);
  assert.match(wikiPage.copy, /ActPath in Confluence/);
});

test('switching drafts off from the Confluence page works, and the page stays the Confluence one after saving', async () => {
  installation = 'confluence';
  globalThis.__invoke = (name, payload) => settings(name, 'actpath-settings-wiki', payload);
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(Settings)); });
  const drafts = () => view.root.findAllByType('Toggle').find(({ props }) => props.id === 'actpath-registration-draft');
  assert.equal(drafts().props.isChecked, true);
  await act(async () => { drafts().props.onChange(); });
  await act(async () => { await view.root.find(({ type, children }) => /^(Loading)?Button$/.test(type) && children.includes('Save settings')).props.onClick(); });
  assert.equal(drafts().props.isChecked, false);
  assert.doesNotMatch(words(view.toJSON()), /(Turn|Add) the gate/);
  assert.match(words(view.toJSON()), /Saved\./);
  assert.equal((await page('classifyPage')).registrationDraft, undefined);
});

test('the agent does not call a reviewed work item unreviewed when it runs in Confluence', async () => {
  assert.equal((await panel('saveIssue')).ok, true);
  const listed = async () => (await listClassifiedIssues({ riskLabel: 'HIGH-RISK' }, caller()));
  installation = 'confluence';
  assert.equal((await listed()).issues[0].reviewState, 'unreviewed', 'nobody has reviewed it yet');
  assert.equal((await listed()).reviewNote, undefined);
  installation = 'jira';
  assert.equal((await panel('markReviewed')).ok, false, 'whoever saved it may not review it');
  await settings('saveSettings', 'actpath-settings', { settings: { requireIndependentReviewer: false } });
  assert.equal((await panel('markReviewed')).ok, true);
  assert.equal((await listed()).issues[0].reviewState, 'reviewed');
  assert.equal((await listed()).reviewNote, undefined);
  installation = 'confluence';
  const away = await listed();
  assert.equal(away.issues[0].reviewState, 'unknown');
  assert.match(away.reviewNote, /Jira/);
  const open = await listClassifiedIssues({ riskLabel: 'HIGH-RISK', unreviewedOnly: true }, caller());
  assert.deepEqual(open.issues.map(({ reviewState }) => reviewState), ['unknown']);
  assert.match(open.reviewNote, /Jira/);
});

test('a review that only the work item claims is still not believed in Jira', async () => {
  await panel('saveIssue');
  const saved = properties.get('actpath-classification');
  properties.set('actpath-review', { reviewer: 'colleague', reviewedAt: '2026-12-20T10:00:00.000Z', riskLabel: saved.riskLabel, textHash: saved.textHash, textKey: saved.textKey, independent: true });
  assert.equal((await listClassifiedIssues({}, caller())).issues[0].reviewState, 'unreviewed');
});

test('a save by the agent in Confluence says where the decision log is, and Jira does not blame a person for it', async () => {
  assert.equal((await panel('saveIssue')).ok, true);
  const inJira = await saveClassificationToIssue({ issueKey: KEY, role: 'provider' }, caller());
  assert.equal(inJira.status, 'saved');
  assert.equal(inJira.note, undefined);
  installation = 'confluence';
  verdict = 'MINIMAL';
  const away = await saveClassificationToIssue({ issueKey: KEY, role: 'provider' }, caller());
  assert.equal(away.status, 'saved');
  assert.match(away.note, /decision log.*Jira.*AI-7/s);
  installation = 'jira';
  const changed = await panel('verifyDecisions');
  assert.equal(changed.status, 'mismatch');
  assert.match(changed.findings.join(' '), /changed outside ActPath, or saved by the Rovo agent or an MCP client running in Confluence/);
  stores.jira.clear();
  const first = await panel('verifyDecisions');
  assert.equal(first.status, 'empty');
  assert.match(first.findings[0], /saved before the log existed, or by the Rovo agent or an MCP client running in Confluence/);
});

test('the agent in Confluence does not ask an admin to connect a connector that Jira already has', async () => {
  const publish = () => publishFindingToGraph({ issueKey: KEY, role: 'provider', context: { siteUrl: 'https://demo.atlassian.net' } }, caller());
  assert.equal((await publish()).teamworkGraph.publication.reason, 'not_connected', 'in Jira an admin does have to connect it');
  installation = 'confluence';
  const { publication } = (await publish()).teamworkGraph;
  assert.equal(publication.published, false);
  assert.equal(publication.reason, 'publish_from_jira');
  assert.match(publication.note, /EU AI Act check on AI-7/);
});
