// The three X-ray resolvers as the app registers them (src/index.js), against a fake Jira and the engine's recorded
// answers: what is checked, what is skipped, and that nothing is written that was not classified again just before.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { issues: texts, answers } = JSON.parse(readFileSync(new URL('./fixtures/xray-engine.json', import.meta.url)));
const reply = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body ?? null), headers: { get: () => null } });
const adf = (text) => ({ type: 'doc', version: 1, content: text.split('\n').map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })) });

/** The fake site: work items by key, every write, and what the engine was asked. */
let site;
const PROPERTY = 'actpath-classification';
const ISSUE_PATH = /^\/rest\/api\/3\/issue\/([^/?]+)(\/[^?]*)?/;
const asJira = (item) => ({
  id: item.id, key: item.key, properties: item.saved ? { [PROPERTY]: item.saved } : {},
  fields: { summary: item.summary, description: adf(item.body), labels: item.labels, updated: '2026-12-01T09:00:00.000+0000', project: { key: item.key.split('-')[0] }, ...(item.parent ? { parent: { key: item.parent } } : {}) },
});

async function requestJira(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  if (path.endsWith('/search/approximate-count')) return reply(200, { count: 48234 });
  if (path.endsWith('/search/jql')) {
    site.searches.push(body.jql);
    if (body.jql.includes('linkedIssues')) return reply(200, { issues: [] });
    if (site.searchStatus) return reply(site.searchStatus, {});
    const keys = /^key IN \((.*)\)$/.exec(body.jql)?.[1].split(', ');
    return reply(200, { issues: Object.values(site.items).filter(({ key, hidden }) => !hidden && (!keys || keys.includes(key))).map(asJira) });
  }
  const [, key, rest = ''] = ISSUE_PATH.exec(path) ?? [];
  const item = site.items[key];
  if (!item || item.hidden) return reply(404, {});
  if (method !== 'GET') {
    if (item.deny || (item.denyComment && rest === '/comment')) return reply(403, {});
    site.writes.push([method, key, rest || '/labels', body]);
    if (rest === `/properties/${PROPERTY}`) item.saved = body;
    return reply(rest === '/comment' ? 201 : 204, { id: '1' });
  }
  if (rest === `/properties/${PROPERTY}`) return item.saved ? reply(200, { key: PROPERTY, value: item.saved }) : reply(404, {});
  return rest ? reply(404, {}) : reply(200, asJira(item));
}

async function engine(url, init) {
  // A save asks for every duty, as the panel does; the recorded verdicts are the same.
  const { all_duties: allDuties, ...request } = JSON.parse(init.body);
  site.asked.push({ ...request, allDuties });
  site.open += 1;
  site.mostOpen = Math.max(site.mostOpen, site.open);
  await new Promise((resolve) => { setTimeout(resolve, 2); });
  site.open -= 1;
  const status = site.engineStatus?.(request);
  if (status) return reply(status, { detail: 'no' });
  // A role the engine reads from the text itself cannot change the answer when a person gives it too.
  const { role, ...withoutRole } = request;
  const same = answers[JSON.stringify(withoutRole)];
  const recorded = answers[JSON.stringify(request)] ?? (same?.system.role === role ? same : undefined) ?? site.withLinkedWork?.(request);
  assert.ok(recorded, `not recorded: ${init.body.slice(0, 120)}`);
  return reply(200, { duties: [], disclaimer: 'Legal information, not legal advice.', ...recorded, verdict: recorded.verdict && { why: 'w', legal_basis: [], ...recorded.verdict } });
}

const asUser = () => ({ requestJira, requestConfluence: async () => reply(404, {}) });
mock.module('@forge/api', {
  defaultExport: { asUser, asApp: asUser },
  namedExports: { route: (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), ''), fetch: engine },
});
const store = new Map();
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => store.get(key),
  set: async (key, value, { keyPolicy } = {}) => {
    if (site?.storageDown || (keyPolicy === 'FAIL_IF_EXISTS' && store.has(key))) throw new Error('not set');
    store.set(key, value);
  },
  delete: async (key) => { store.delete(key); },
} } });
class FakeResolver {
  constructor() { this.definitions = {}; }
  define(key, handler) { this.definitions[key] = handler; }
  getDefinitions() { return this.definitions; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { resolver } = await import('../src/index.js');
const { setClassifyCache } = await import('../src/actpath.js');
setClassifyCache(null);
const call = (key, payload) => resolver[key]({ payload, context: { accountId: 'me' } });
const outcomes = (response) => Object.fromEntries(response.results.map(({ key, outcome }) => [key, outcome]));

beforeEach(() => {
  store.clear();
  site = { items: {}, searches: [], writes: [], asked: [], open: 0, mostOpen: 0 };
  for (const { key, summary, body } of texts) site.items[key] = { id: `1${key.replace(/\D/g, '')}`, key, summary, body, labels: [] };
});

test('xrayStart counts the site and lists what nobody has checked', async () => {
  site.items['HR-209'].saved = { riskLabel: 'HIGH-RISK' };
  site.items['SALES-11'].labels = ['actpath-plan'];
  const found = await call('xrayStart');
  assert.deepEqual([found.ok, found.total, found.checked, found.nextPageToken], [true, 48234, 1, null]);
  const keys = found.candidates.map(({ key }) => key);
  assert.ok(keys.includes('HR-214'));
  assert.ok(!keys.includes('HR-209') && !keys.includes('SALES-11'));
  assert.equal(site.asked.length + site.writes.length, 0);
  assert.equal((await call('xrayStart', { nextPageToken: 'two' })).total, null);
});

test('no permission to search is said, with the code the screen needs', async () => {
  site.searchStatus = 403;
  const response = await call('xrayStart');
  assert.deepEqual([response.ok, response.code], [false, 'forbidden']);
});

test('xrayCheck runs the law on a batch, at most six at once, and answers for every key', async () => {
  const keys = texts.map(({ key }) => key).slice(0, 12);
  const response = await call('xrayCheck', { keys: [...keys, ...keys] });
  assert.deepEqual(response.results.map(({ key }) => key), keys);
  assert.equal(site.searches.length, 1);
  assert.ok(response.results.some(({ outcome }) => outcome === 'finding'));
  assert.ok(site.mostOpen > 1 && site.mostOpen <= 12, `most at once: ${site.mostOpen}`);
  assert.equal(site.writes.length, 0);
});

test('plan and incident items, saved results and invisible work items are not checked', async () => {
  site.items['HR-209'].labels = ['actpath-plan'];
  site.items['HR-187'].labels = ['actpath-incident'];
  site.items['SHOP-431'].saved = { riskLabel: 'TRANSPARENCY' };
  site.items['SHOP-402'].hidden = true;
  const response = await call('xrayCheck', { keys: ['HR-209', 'HR-187', 'SHOP-431', 'SHOP-402', 'NONE-1', 'HR-214'] });
  assert.deepEqual(outcomes(response), { 'HR-209': 'skipped', 'HR-187': 'skipped', 'SHOP-431': 'skipped', 'SHOP-402': 'unreadable', 'NONE-1': 'unreadable', 'HR-214': 'finding' });
  assert.equal(site.asked.length, 1);
});

test('one failing or busy check does not cost the others, and "busy" is not asked again at once', async () => {
  const of = (key) => site.items[key].summary;
  site.engineStatus = ({ description }) => (description.startsWith(of('HR-209')) ? 500 : description.startsWith(of('HR-187')) ? 429 : 0);
  const response = await call('xrayCheck', { keys: ['HR-209', 'HR-187', 'HR-214'] });
  assert.deepEqual(outcomes(response), { 'HR-209': 'failed', 'HR-187': 'busy', 'HR-214': 'finding' });
  const failed = response.results[0];
  assert.ok(failed.reason && failed.code);
  assert.doesNotMatch(failed.reason, /HTTP|\d{3}/);
  assert.equal(site.asked.filter(({ description }) => description.startsWith(of('HR-187'))).length, 1);
});

test('an answer counts for one work item only, and keys are checked before they reach the search', async () => {
  const facts = { role: 'deployer' };
  const [one] = (await call('xrayCheck', { keys: ['SALES-28'], facts })).results;
  assert.deepEqual([one.outcome, one.label, one.role], ['general', 'MINIMAL', 'deployer']);
  const both = await call('xrayCheck', { keys: ['SALES-28', 'HR-214'], facts });
  assert.deepEqual(outcomes(both), { 'SALES-28': 'finding', 'HR-214': 'finding' });
  site.searches.length = 0;
  for (const payload of [undefined, { keys: [] }, { keys: 'HR-1' }, { keys: ['HR-1) OR project = SECRET'] }]) assert.equal((await call('xrayCheck', payload)).ok, false);
  assert.equal(site.searches.length, 0);
});

test('xraySave reads and checks again, then writes the result, the label and the comment as the user', async () => {
  const response = await call('xraySave', { items: [{ key: 'HR-214', facts: { role: 'deployer' }, expected: 'PROHIBITED' }] });
  assert.deepEqual(response, { ok: true, results: [{ key: 'HR-214', outcome: 'saved' }] });
  assert.deepEqual(site.asked.map(({ allDuties }) => allDuties), [true]);
  assert.deepEqual(site.writes.map(([method, key, what]) => [method, key, what]), [['PUT', 'HR-214', `/properties/${PROPERTY}`], ['PUT', 'HR-214', '/labels'], ['POST', 'HR-214', '/comment']]);
  assert.deepEqual([site.writes[0][3].riskLabel, site.writes[0][3].savedBy], ['PROHIBITED', 'me']);
  // The same click again finds the saved result and writes nothing.
  assert.equal((await call('xraySave', { items: [{ key: 'HR-214', expected: 'PROHIBITED' }] })).results[0].outcome, 'already');
  assert.equal(site.writes.length, 3);
});

test('xraySave reads the linked work, as the panel does: a verdict its epic changes is shown first, not saved', async () => {
  site.items['SHOP-431'].parent = 'HR-209';
  const epic = `${site.items['HR-209'].summary}\n\n${site.items['HR-209'].body}`;
  site.withLinkedWork = ({ description }) => (description.includes('ranks job applicants') ? answers[JSON.stringify({ description: epic })] : undefined);
  const save = () => resolver.xraySave({ payload: { items: [{ key: 'SHOP-431', expected: 'TRANSPARENCY' }] }, context: { accountId: 'me', cloudId: '780ea2eb-0000-4000-8000-000000000000' } });
  assert.deepEqual((await save()).results, [{ key: 'SHOP-431', outcome: 'changed', label: 'HIGH-RISK' }]);
  assert.match(site.asked[0].description, /^Customer support chatbot[^]*Related work items: CV ranking for recruiters/);
  assert.equal(site.writes.length, 0);
});

test('nothing is written for an open question, a changed verdict, or what the browser claims', async () => {
  site.items['HR-209'].labels = ['actpath-plan'];
  site.items['HR-187'].labels = ['actpath-incident'];
  const response = await call('xraySave', { items: [
    { key: 'SALES-28', expected: 'TRANSPARENCY' }, { key: 'HR-214', expected: 'MINIMAL', result: { verdict: { label: 'MINIMAL' } } }, { key: 'SALES-8', facts: { role: 'deployer' }, expected: 'TRANSPARENCY' },
    { key: 'HR-209', expected: 'HIGH-RISK' }, { key: 'HR-187', expected: 'HIGH-RISK' }, { key: 'NONE-1', expected: 'HIGH-RISK' },
  ] });
  assert.deepEqual(outcomes(response), { 'SALES-28': 'open', 'HR-214': 'changed', 'SALES-8': 'changed', 'HR-209': 'failed', 'HR-187': 'failed', 'NONE-1': 'failed' });
  assert.deepEqual(response.results.slice(1, 3).map(({ label }) => label), ['PROHIBITED', 'MINIMAL']);
  assert.ok(response.results.slice(3).every(({ reason }) => reason));
  assert.equal(site.writes.length, 0);
});

test('one denied write does not stop the others, and a missing comment is told apart from a missing result', async () => {
  site.items['HR-209'].deny = true;
  site.items['SHOP-431'].denyComment = true;
  const response = await call('xraySave', { items: [
    { key: 'HR-209', expected: 'HIGH-RISK' }, { key: 'HR-214', expected: 'PROHIBITED' }, { key: 'SHOP-431', expected: 'TRANSPARENCY' },
  ] });
  assert.deepEqual(outcomes(response), { 'HR-209': 'failed', 'HR-214': 'saved', 'SHOP-431': 'saved' });
  assert.ok(response.results[0].reason && response.results[2].reason);
  assert.equal(response.results[1].reason, undefined);
  assert.equal(site.items['HR-209'].saved, undefined);
  assert.equal(site.items['SHOP-431'].saved.riskLabel, 'TRANSPARENCY');
});

test('two people who add the same work item at the same moment write one result and one comment', async () => {
  const add = () => call('xraySave', { items: [{ key: 'HR-214', facts: { role: 'deployer' }, expected: 'PROHIBITED' }] });
  const both = (await Promise.all([add(), add()])).map(({ results: [result] }) => result);
  assert.deepEqual(both.map(({ outcome }) => outcome).sort(), ['failed', 'saved']);
  assert.match(both.find(({ outcome }) => outcome === 'failed').reason, /Somebody else is adding it right now/);
  assert.equal(site.writes.filter(([, , what]) => what === '/comment').length, 1);
  assert.deepEqual([...store.keys()].filter((key) => key.startsWith('xray-save:')), []);
  assert.equal((await add()).results[0].outcome, 'already');
});

test('a lock left behind by a call that Forge stopped does not block the work item, nor does app storage that fails', async () => {
  const add = (key, expected) => call('xraySave', { items: [{ key, facts: { role: 'deployer' }, expected }] });
  store.set(`xray-save:${site.items['HR-214'].id}`, { until: Date.now() - 1 });
  assert.equal((await add('HR-214', 'PROHIBITED')).results[0].outcome, 'saved');
  site.storageDown = true;
  assert.equal((await add('HR-209', 'HIGH-RISK')).results[0].outcome, 'saved');
});

test('a call without work items is refused', async () => {
  for (const payload of [undefined, {}, { items: 'HR-1' }, { items: [null, {}] }]) assert.equal((await call('xraySave', payload)).ok, false);
});
