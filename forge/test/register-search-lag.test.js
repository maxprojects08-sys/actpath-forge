// Jira's search learns about a change seconds later, sometimes minutes (developer.atlassian.com, "Search and
// reconcile"). The register opens right after samples or results were saved, so it names those work items to the search.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
let storageDown = false;
let refuseReconcile = false;
let indexed;
let saved;
let searches;

const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body ?? null) });
const adf = (value) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] });
const ID = { 'AI-1': '101', 'AI-7': '107' };

async function jira(path, init = {}) {
  const [, key, property] = /\/issue\/([A-Z]+-\d+)(?:\/properties\/([\w-]+))?/.exec(path) ?? [];
  if (property && init.method === 'PUT') { saved.set(key, JSON.parse(init.body)); return reply(200); }
  if (path === '/rest/api/3/search/jql') {
    const body = JSON.parse(init.body);
    if (!body.jql.startsWith('aiActRisk')) return reply(200, { issues: [] });
    searches.push(body);
    if (body.reconcileIssues && refuseReconcile) return reply(400, { errorMessages: ['No.'] });
    const shown = [...saved.keys()].filter((one) => indexed.has(one) || body.reconcileIssues?.includes(Number(ID[one])));
    return reply(200, { issues: shown.map((one) => ({ key: one, id: ID[one], fields: { summary: one }, properties: { 'actpath-classification': saved.get(one) } })) });
  }
  if (path.endsWith('/comment')) return reply(201, { id: '1' });
  if (init.method === 'PUT') return reply(204);
  return reply(200, { key, id: ID[key], fields: { summary: 'CV ranker', description: adf('An AI model ranks the CVs of job applicants for our recruiters.'), labels: [] } });
}

const client = () => ({ requestJira: jira, requestConfluence: async () => reply(200, { results: [] }), requestTeamworkGraph: async () => reply(404, {}) });
mock.module('@forge/api', { defaultExport: { asUser: client, asApp: client }, namedExports: {
  route: (parts, ...values) => String.raw({ raw: parts }, ...values.map(encodeURIComponent)),
  fetch: async () => reply(200, { status: 'classified', system: { role: 'deployer', annex_iii_points: [], understood: [] }, verdict: { label: 'HIGH-RISK' }, duties: [], duty_count: 0, citations: [], provenance: {} }),
} });
const up = () => { if (storageDown) throw new Error('storage is down'); };
mock.module('@forge/kvs', { namedExports: {
  WhereConditions: { beginsWith: (prefix) => prefix },
  kvs: {
    get: async (key) => { up(); return structuredClone(storage.get(key)); },
    set: async (key, value) => { up(); storage.set(key, structuredClone(value)); },
    delete: async (key) => { up(); storage.delete(key); },
    query: () => ({ where: (_, prefix) => ({ limit: () => ({ getMany: async () => {
      up();
      return { results: [...storage].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value })) };
    } }) }) }),
  },
} });
mock.module('@forge/resolver', { defaultExport: class {
  definitions = {};
  define(name, fn) { this.definitions[name] = fn; }
  getDefinitions() { return this.definitions; }
} });
const { resolver } = await import('../src/index.js');

const save = (key) => resolver.saveIssue({ payload: {}, context: { accountId: 'me', extension: { issue: { key } } } });
const register = async () => (await resolver.registerList({ payload: {}, context: { extension: { type: 'jira:globalPage' } } })).jira;
const keys = (jiraPart) => jiraPart.issues.map(({ key }) => key).sort();

beforeEach(() => {
  storage.clear(); storageDown = false; refuseReconcile = false;
  indexed = new Set(['AI-1']); saved = new Map([['AI-1', { riskLabel: 'MINIMAL' }]]); searches = [];
});

test('a result saved a moment ago is in the register, although the search does not know it yet', async () => {
  assert.equal((await save('AI-7')).ok, true);
  assert.deepEqual(keys(await register()), ['AI-1', 'AI-7']);
  assert.deepEqual(searches.map(({ reconcileIssues }) => reconcileIssues), [[107]]);
});

test('without a recent save the search is asked as before, and an old save is not named any more', async (t) => {
  await register();
  assert.ok(!('reconcileIssues' in searches[0]));
  await save('AI-7');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 11 * 60_000 });
  await register();
  assert.ok(!('reconcileIssues' in searches[1]));
});

test('the register still opens when Jira refuses the extra ids or storage is down', async () => {
  await save('AI-7');
  refuseReconcile = true;
  assert.deepEqual(keys(await register()), ['AI-1']);
  assert.equal(searches.length, 2);
  storageDown = true;
  assert.equal((await save('AI-7')).ok, true, 'and the save works without it');
  assert.deepEqual(keys(await register()), ['AI-1']);
});
