// "Start here" on the register: creates the sample work items once, in two short steps, and never loses or doubles one.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const calls = [];
const created = [];
const unrelated = [];
const deleted = [];
const storage = new Map();
const reads = [];
const links = [];
let nextId = 1;
/** Return a reply (or throw) to change what Jira does for one call; undefined keeps the default. */
let jiraOverride;
let kvsFailure;
let hidePending = false;

const reply = (status, body, headers = {}) => ({
  ok: status >= 200 && status < 300, status, headers: { get: (name) => headers[name] ?? null },
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
const TYPES = [
  { id: '1', name: 'Epic', hierarchyLevel: 1 }, { id: '2', name: 'Story', hierarchyLevel: 0 },
  { id: '3', name: 'Task', hierarchyLevel: 0 }, { id: '4', name: 'Subtask', hierarchyLevel: -1, subtask: true },
];
const project = (body) => body.fields.project.key;

async function requestJira(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path, body });
  const override = await jiraOverride?.({ path, method, body, attempt: calls.filter((c) => c.method === method && c.path === path).length });
  if (override) return override;
  const bare = path.split('?')[0];
  const all = [...created, ...unrelated];
  if (bare === '/rest/api/3/project/search') return reply(200, { values: [{ key: 'AI', name: 'AI systems' }] });
  if (bare.endsWith('/issuetypes')) return reply(200, { issueTypes: TYPES });
  if (method === 'POST' && bare === '/rest/api/3/issue/bulkfetch') {
    assert.deepEqual(body.properties, ['actpath-classification']);
    return reply(200, { issues: all.filter((issue) => body.issueIdsOrKeys.includes(issue.id)) });
  }
  if (/^\/rest\/api\/3\/issue\/\d+$/.test(bare)) {
    const issue = all.find((i) => i.id === bare.split('/').at(-1));
    if (!issue) return reply(404, {});
    if (method !== 'DELETE') return reply(200, issue);
    assert.match(path, /deleteSubtasks=false/);
    assert.ok(created.includes(issue), 'only work items this app created may be deleted');
    deleted.push(issue.key);
    created.splice(created.indexOf(issue), 1);
    return reply(204);
  }
  if (bare === '/rest/api/3/search/jql') {
    const jql = decodeURIComponent(path.split('jql=')[1].split('&')[0]);
    // Before it deletes the epic, reset asks for the children that are not samples.
    const [, parent] = jql.match(/^parent = "([^"]+)" AND \(labels IS EMPTY OR labels not in \("actpath-sample"\)\)$/) ?? [];
    if (parent) return reply(200, { issues: all.filter((i) => i.fields.parent?.key === parent && !i.fields.labels?.includes('actpath-sample')) });
    const [, inProject, label] = jql.match(/^project = "([^"]+)" AND labels = "([^"]+)"$/);
    const pending = label.startsWith('actpath-attempt-');
    return reply(200, { issues: pending && hidePending ? [] : all.filter((i) => i.fields.project.key === inProject && i.fields.labels?.includes(label)) });
  }
  if (bare === '/rest/api/3/issueLinkType') return reply(200, { issueLinkTypes: [{ id: '7', name: 'Blocks' }, { id: '9', name: 'Relates' }] });
  if (method === 'POST' && bare === '/rest/api/3/issueLink') { links.push(body); return reply(201); }
  if (method === 'POST' && bare === '/rest/api/3/issue') {
    const marker = body.fields.labels.find((label) => label.startsWith('actpath-attempt-'));
    assert.ok([...storage.values()].some((record) => record?.pending === marker), 'the attempt marker is stored before the create call');
    return reply(201, add(body));
  }
  return reply(404, { errorMessages: ['not found'] });
}
/** What Jira does with a create request, also when its answer never arrives. */
function add(body) {
  const issue = { id: String(10000 + nextId), key: `${project(body)}-${nextId++}`, fields: structuredClone(body.fields) };
  created.push(issue);
  return { id: issue.id, key: issue.key };
}

mock.module('@forge/api', { defaultExport: { asUser: () => ({ requestJira }) }, namedExports: { route, fetch: async () => reply(500, {}) } });
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => { reads.push(key); kvsFailure?.('get', key); return structuredClone(storage.get(key)); },
  set: async (key, value, options) => {
    kvsFailure?.('set', key, value);
    if (options?.keyPolicy === 'FAIL_IF_EXISTS' && storage.has(key)) throw new Error('Already exists');
    storage.set(key, structuredClone(value));
  },
  delete: async (key) => { kvsFailure?.('delete', key); storage.delete(key); },
  query: () => ({ where: (field, { beginsWith }) => ({ limit: () => ({ getMany: async () => ({
    results: [...storage].filter(([key]) => key.startsWith(beginsWith)).map(([key, value]) => ({ key, value: structuredClone(value) })),
  }) }) }) }),
}, WhereConditions: { beginsWith: (value) => ({ beginsWith: value }) } } });
const { createSampleData, checkSample, resetSampleData, pickTypes, sampleFor, sampleProjects, sampleStart, SAMPLE, SAMPLE_LABEL } = await import('../src/sample.js');

const ROLES = Object.keys(SAMPLE);
const ledger = (role, at = 'AI') => `judge-sample:v1:jira:${at}:${role}`;
const LOCK = 'judge-sample:v1:lock:AI';
const INDEX = 'judge-sample:v1:index';
/** How Forge names a module of this installation, here the register that "Start here" is on. */
const moduleOf = (key) => `ari:cloud:ecosystem::extension/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/static/${key}`;
const localId = moduleOf('actpath-register');
const creates = () => calls.filter(({ method, path }) => method === 'POST' && path === '/rest/api/3/issue');
const byRole = (result, role) => result.items.find((item) => item.role === role);
const issueOf = (role) => created.find((issue) => issue.fields.summary === SAMPLE[role].summary);
const saveVerdict = (role, riskLabel = 'HIGH-RISK') => { issueOf(role).properties = { 'actpath-classification': { riskLabel, plainLabel: `Plain ${riskLabel}` } }; };
const isCreate = ({ method, path }, body, role) => method === 'POST' && path === '/rest/api/3/issue' && body.fields.summary === SAMPLE[role].summary;

beforeEach(() => {
  storage.clear();
  for (const list of [calls, created, unrelated, deleted, reads, links]) list.length = 0;
  nextId = 1; jiraOverride = undefined; kvsFailure = undefined; hidePending = false;
});

test('work types: epic, story and task, never a sub-task', () => {
  const t = pickTypes([{ id: '4', name: 'Sub-task', hierarchyLevel: 0, subtask: true }, { id: '1', name: 'Epic', hierarchyLevel: 1 }, { id: '3', name: 'Task', hierarchyLevel: 0 }]);
  assert.equal(t.epic.id, '1');
  assert.equal(t.story.id, '3');
  assert.equal(t.task.id, '3');
});

test('projects come from the create-permission search', async () => {
  assert.deepEqual(await sampleProjects(), [{ key: 'AI', name: 'AI systems' }]);
  assert.match(calls.at(-1).path, /action=create/);
});

test('the picker offers software projects first: the first one is preselected and needs epics and sub-tasks', async () => {
  // Names and types of the projects Atlassian seeds on a Forge demo site, in the order Jira returns them.
  const seeded = [['CLSD', 'service_desk'], ['CX', 'product_discovery'], ['DESIGN', 'business'], ['MSD', 'software'], ['PLAT', 'software'], ['NEW', undefined]];
  jiraOverride = () => reply(200, { values: seeded.map(([key, projectTypeKey]) => ({ key, name: key, projectTypeKey })) });
  assert.deepEqual((await sampleProjects()).map(({ key }) => key), ['MSD', 'PLAT', 'CLSD', 'DESIGN', 'NEW', 'CX']);
});

test('project discovery reports Jira permission and server errors in plain words', async () => {
  jiraOverride = () => reply(403);
  await assert.rejects(sampleProjects(), /do not have permission to list projects/);
  jiraOverride = () => reply(502, { errorMessages: ['Gateway unavailable'] });
  await assert.rejects(sampleProjects(), /^ActPathError: Jira could not list projects\. Gateway unavailable\. Try again in a moment\.$/);
});

test('creates all samples once, links the story to its epic, and leaves four of them unchecked', async () => {
  const first = await createSampleData('ai');
  assert.equal(first.projectKey, 'AI');
  assert.deepEqual(first.failed, []);
  assert.deepEqual(first.items.map((i) => i.role), ROLES);
  assert.ok(first.items.every((i) => i.created && i.owned && i.verdict === null));
  assert.equal(created.length, ROLES.length);
  assert.deepEqual(ROLES.map((role) => issueOf(role).fields.issuetype.id), ['1', '2', '3', '3', '3', '3', '3', '3']);
  assert.deepEqual(issueOf('story').fields.parent, { key: issueOf('epic').key });
  assert.equal(created.filter((i) => i.fields.parent).length, 1);
  assert.ok(created.every((i) => i.fields.labels.includes(SAMPLE_LABEL)));
  // The register shows these at once. The others are the ones a judge checks, or "find unchecked work" finds.
  assert.deepEqual(first.items.filter((i) => i.check).map((i) => i.role), ['epic', 'loanScoring', 'modelProvider', 'spamFilter']);
  assert.equal(byRole(first, 'workplaceEmotion').check, false);
  assert.equal(byRole(first, 'task').check, false);
  assert.ok(!calls.some(({ path }) => path.includes('/properties/')), 'creating never saves a verdict');
  assert.equal(storage.has(LOCK), false);
});

test('a sample comes with its check open, as if somebody had added the panel, so nobody has to look for it', async () => {
  const start = Date.now();
  await createSampleData('AI', { localId });
  assert.equal(creates().length, ROLES.length, 'in the request that creates the work item');
  for (const { body: { properties } } of creates()) {
    const [{ value: [panel] }, { value: flag }] = properties;
    // What Jira itself keeps on a work item after somebody chose the app there.
    assert.deepEqual(properties, [
      { key: moduleOf('actpath-issue-panel'), value: [{ added: panel.added, id: panel.id, collapsed: false }] },
      { key: 'issue.content.panel.customised.flag', value: { createdOn: flag.createdOn } },
    ]);
    for (const at of [panel.added, Date.parse(flag.createdOn)]) assert.ok(at >= start && at <= Date.now());
    assert.match(panel.id, /^[0-9a-f]{8}$/);
  }
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  assert.match(manifest, /jira:issuePanel:\n\s+- key: actpath-issue-panel\n/, 'the module that the property names');
});

test('without a name for this installation, or when Jira refuses the open panel, the samples are made all the same', async () => {
  for (const unknown of [undefined, 'actpath-register', 'ari:cloud:ecosystem::extension/../../static/actpath-register']) {
    await createSampleData('AI', { localId: unknown });
    assert.equal(created.length, ROLES.length);
    assert.ok(creates().every(({ body }) => !Object.hasOwn(body, 'properties')));
    storage.clear(); created.length = 0; calls.length = 0;
  }
  jiraOverride = ({ path, method, body }) => (method === 'POST' && path === '/rest/api/3/issue' && body.properties ? reply(400, { errorMessages: ['Invalid property'] }) : undefined);
  const result = await createSampleData('AI', { localId });
  assert.deepEqual(result.failed, []);
  assert.deepEqual(created.map(({ fields }) => fields.summary).sort(), ROLES.map((role) => SAMPLE[role].summary).sort(), 'each one once');
  assert.equal(creates().length, 2 * ROLES.length, 'asked with the panel, then without it');
});

test('running it again creates nothing, finds each sample, and only asks for the checks that are missing', async () => {
  const first = await createSampleData('AI', { localId });
  saveVerdict('epic');
  saveVerdict('spamFilter', 'MINIMAL');
  calls.length = 0;
  const again = await createSampleData('AI', { localId });
  assert.deepEqual(calls.filter(({ method, path }) => method !== 'GET' && !path.endsWith('/bulkfetch')), [], 'nothing in Jira changes');
  assert.equal(created.length, ROLES.length);
  assert.deepEqual(again.items.map((i) => [i.role, i.key, i.created]), first.items.map((i) => [i.role, i.key, false]));
  assert.deepEqual([byRole(again, 'epic').verdict, byRole(again, 'epic').plainLabel], ['HIGH-RISK', 'Plain HIGH-RISK']);
  assert.deepEqual(again.items.filter((i) => i.check).map((i) => i.role), ['loanScoring', 'modelProvider']);
  assert.equal(calls.filter(({ path }) => path.endsWith('/bulkfetch')).length, 1, 'one call reads all of them');
});

test('sample descriptions cover the planned practice classes with unique summaries', () => {
  const summaries = Object.values(SAMPLE).map((sample) => sample.summary);
  assert.equal(new Set(summaries).size, summaries.length);
  assert.match(SAMPLE.workplaceEmotion.description, /listens to support calls and tells team leads which of our agents sound stressed/);
  assert.match(SAMPLE.loanScoring.description, /creditworthiness of people who apply for a loan/);
  assert.match(SAMPLE.modelProvider.description, /general-purpose AI model.*under our name/);
  assert.match(SAMPLE.spamFilter.description, /filter spam/);
  assert.match(SAMPLE.payrollExport.description, /do not use AI/);
});

test('slow Jira creates run side by side, so the whole step stays far under the Forge deadline', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const createDelayMs = 5_000;
  jiraOverride = async ({ method, path }) => {
    if (method === 'POST' && path === '/rest/api/3/issue') await new Promise((resolve) => { setTimeout(resolve, createDelayMs); });
  };
  const running = createSampleData('AI');
  const settle = async () => { for (let i = 0; i < 5; i += 1) await new Promise(setImmediate); };
  await settle();
  assert.equal(creates().length, ROLES.length - 1, 'only the story waits, for its epic');
  t.mock.timers.tick(createDelayMs);
  await settle();
  assert.equal(creates().length, ROLES.length);
  t.mock.timers.tick(createDelayMs);
  const done = await Promise.race([running, settle()]);
  assert.equal(done?.items.length, ROLES.length, 'eight 5-second creates finish in two 5-second windows');
});

test('a check saves one sample through the caller, and only the samples that are not left to the user', async () => {
  const { items } = await createSampleData('AI');
  const saved = [];
  const classifyAndSave = async (key) => { saved.push(key); return { verdict: 'HIGH-RISK' }; };
  assert.deepEqual(await checkSample('ai', 'epic', { classifyAndSave }), { role: 'epic', key: items[0].key, verdict: 'HIGH-RISK' });
  for (const role of ['workplaceEmotion', 'task', 'story', 'payrollExport', 'nope', 'constructor', undefined]) {
    await assert.rejects(checkSample('AI', role, { classifyAndSave }), /left for you to check/);
  }
  assert.deepEqual(saved, [items[0].key]);
  await assert.rejects(checkSample('OTHER', 'epic', { classifyAndSave }), /not there/);
  await assert.rejects(checkSample('not a key', 'epic', { classifyAndSave }), /Choose a Jira project/);
  // A failed check is the caller's to report: it must not be swallowed here.
  await assert.rejects(checkSample('AI', 'epic', { classifyAndSave: async () => { throw new Error('backend down'); } }), /backend down/);
  // Records written before the key was stored are still usable.
  storage.set(ledger('spamFilter'), { id: issueOf('spamFilter').id, marker: storage.get(ledger('spamFilter')).marker });
  assert.equal((await checkSample('AI', 'spamFilter', { classifyAndSave })).key, issueOf('spamFilter').key);
});

test('a bad project key or a project without work types is reported before anything is created', async () => {
  await assert.rejects(createSampleData('not a key'), /Choose a Jira project/);
  assert.equal(calls.length, 0);
  jiraOverride = ({ path }) => (path.includes('/issuetypes') ? reply(200, {}) : undefined);
  await assert.rejects(createSampleData('AI'), /no standard work type/);
  assert.equal(creates().length, 0);
  assert.equal(storage.has(LOCK), false, 'the next click is not blocked');
});

test('one refused sample is reported with the reason and the rest stay usable, and a retry makes only that one', async () => {
  jiraOverride = ({ path, method, body }) => (isCreate({ path, method }, body, 'modelProvider') ? reply(400, { errors: { customfield_1: 'Team is required' } }) : undefined);
  const result = await createSampleData('AI');
  assert.deepEqual(result.items.map((i) => i.role), ROLES.filter((role) => role !== 'modelProvider'));
  assert.deepEqual(result.failed, [{
    role: 'modelProvider', summary: SAMPLE.modelProvider.summary,
    reason: 'Jira did not accept "General-purpose AI model provider": Team is required. Choose another project, or ask an admin of this one.',
  }]);
  assert.equal(storage.has(ledger('modelProvider')), false, 'a definite refusal leaves nothing to look for');
  jiraOverride = undefined;
  calls.length = 0;
  const again = await createSampleData('AI');
  assert.deepEqual(again.failed, []);
  assert.deepEqual(again.items.filter((i) => i.created).map((i) => i.role), ['modelProvider']);
  assert.equal(creates().length, 1);
});

test('when Jira refuses all of them, the reason says what to do and no status code', async () => {
  const refuse = (status, body) => { jiraOverride = ({ path, method }) => (method === 'POST' && path === '/rest/api/3/issue' ? reply(status, body) : undefined); };
  refuse(403, { errorMessages: ['no'] });
  await assert.rejects(createSampleData('AI'), /do not have permission to create work items in this project\. Choose another project\./);
  refuse(400, { errors: { labels: "Field 'labels' cannot be set." } });
  await assert.rejects(createSampleData('AI'), (error) => /no Labels field.*Choose another project/.test(error.message) && !/HTTP|400/.test(error.message));
  refuse(400, { errors: { fixVersions: 'Fix version is required.' } });
  await assert.rejects(createSampleData('AI'), /did not accept "Hiring assistant": Fix version is required\. Choose another project/);
  assert.equal(created.length, 0);
  assert.deepEqual([...storage.keys()], [], 'nothing is left behind, so another project can be tried at once');
});

test('an epic type that Jira refuses falls back to a task, and a refused parent to a story of its own', async () => {
  jiraOverride = ({ path, method, body }) => (method === 'POST' && path === '/rest/api/3/issue' && (body.fields.issuetype.id === '1' || body.fields.parent)
    ? reply(400, { errors: { issuetype: 'Epic name is required' } }) : undefined);
  const result = await createSampleData('AI');
  assert.deepEqual(result.failed, []);
  assert.equal(issueOf('epic').fields.issuetype.id, '3');
  assert.equal(issueOf('story').fields.parent, undefined);
  assert.equal(created.length, ROLES.length);
  assert.equal(creates().length, ROLES.length + 2);
  // Without an epic above it, a link tells ActPath what the story is for. Alone it would read as minimal risk.
  const linked = (made) => [{ type: { id: '9' }, inwardIssue: { key: byRole(made, 'story').key }, outwardIssue: { key: byRole(made, 'epic').key } }];
  assert.deepEqual(links, linked(result));
  // A project without epics gets the same work items without a parent.
  storage.clear(); created.length = 0; calls.length = 0; links.length = 0;
  jiraOverride = ({ path }) => (path.includes('/issuetypes') ? reply(200, { values: TYPES.slice(1) }) : undefined);
  const flat = await createSampleData('AI');
  assert.equal(flat.items.length, ROLES.length);
  assert.ok(created.every((issue) => !issue.fields.parent));
  assert.deepEqual(links, linked(flat));
  assert.deepEqual(flat.failed, []);
});

test('a story under its epic needs no link, and one that Jira does not link says what its check would miss', async () => {
  await createSampleData('AI');
  assert.deepEqual([links, calls.filter(({ path }) => path.includes('issueLink'))], [[], []]);
  storage.clear(); created.length = 0;
  jiraOverride = ({ path }) => (path.includes('/issuetypes') ? reply(200, { values: TYPES.slice(1) }) : path.endsWith('/issueLink') ? reply(404, { errorMessages: ['Issue linking is off'] }) : undefined);
  const { items, failed } = await createSampleData('AI');
  assert.equal(items.length, ROLES.length, 'the story is there');
  assert.deepEqual(failed.map(({ role }) => role), ['story']);
  assert.match(failed[0].reason, /did not link it to Hiring assistant.*Link the two, then check it/);
});

test('a lost create answer is never repeated while Jira search catches up, and is found by its marker later', async () => {
  let lost = 0;
  jiraOverride = ({ path, method, body }) => {
    if (isCreate({ path, method }, body, 'loanScoring') && !lost) { lost += 1; add(body); throw new Error('the answer was lost after Jira created it'); }
  };
  const first = await createSampleData('AI');
  assert.deepEqual(first.failed.map((f) => f.role), ['loanScoring']);
  assert.match(first.failed[0].reason, /has not confirmed.*so it is not created twice/);
  assert.equal(created.length, ROLES.length);
  const marker = storage.get(ledger('loanScoring')).pending;
  assert.ok(issueOf('loanScoring').fields.labels.includes(marker));
  hidePending = true;
  calls.length = 0;
  assert.deepEqual((await createSampleData('AI')).failed.map((f) => f.role), ['loanScoring']);
  assert.equal(creates().length, 0);
  const reset = await resetSampleData('AI', { confirmed: true });
  assert.equal(reset.deleted.length, ROLES.length - 1);
  assert.deepEqual(reset.skipped.map((s) => s.role), ['loanScoring']);
  assert.match(reset.skipped[0].reason, /not confirmed/);
  hidePending = false;
  const later = await createSampleData('AI');
  assert.equal(byRole(later, 'loanScoring').key, issueOf('loanScoring').key);
  assert.equal(byRole(later, 'loanScoring').created, false);
  assert.equal(created.length, ROLES.length);
  assert.deepEqual(storage.get(ledger('loanScoring')), { id: issueOf('loanScoring').id, key: issueOf('loanScoring').key, marker });
});

test('an uncertain epic holds back only its story', async () => {
  jiraOverride = ({ path, method, body }) => { if (isCreate({ path, method }, body, 'epic')) throw new Error('no answer'); };
  const result = await createSampleData('AI');
  assert.deepEqual(result.failed.map((f) => f.role), ['epic', 'story']);
  assert.match(result.failed[1].reason, /belongs under Hiring assistant/);
  assert.equal(result.items.length, ROLES.length - 2);
  assert.equal(creates().filter((c) => c.body.fields.summary === SAMPLE.epic.summary).length, 1, 'no second epic, not even with another type');
});

test('an attempt that Jira still does not know after two minutes was never created, so it is made again', async () => {
  jiraOverride = ({ path, method, body }) => { if (isCreate({ path, method }, body, 'task')) throw new Error('never reached Jira'); };
  await createSampleData('AI');
  jiraOverride = undefined;
  assert.deepEqual((await createSampleData('AI')).failed.map((f) => f.role), ['task']);
  const record = storage.get(ledger('task'));
  storage.set(ledger('task'), { ...record, at: Date.now() - 119_000 });
  assert.deepEqual((await createSampleData('AI')).failed.map((f) => f.role), ['task']);
  storage.set(ledger('task'), { ...record, at: Date.now() - 121_000 });
  const result = await createSampleData('AI');
  assert.deepEqual(result.failed, []);
  assert.equal(byRole(result, 'task').created, true);
  assert.equal(created.filter((i) => i.fields.summary === SAMPLE.task.summary).length, 1);
});

test('a failed ledger write recovers by the stored marker, and an ambiguous marker is never adopted', async () => {
  let failed = false;
  kvsFailure = (op, key, value) => { if (op === 'set' && key === ledger('task') && value?.id && !failed) { failed = true; throw new Error('write not confirmed'); } };
  assert.deepEqual((await createSampleData('AI')).failed.map((f) => f.role), ['task']);
  const marker = storage.get(ledger('task')).pending;
  assert.equal(created.length, ROLES.length);
  unrelated.push({ id: '99999', key: 'AI-999', fields: structuredClone(issueOf('task').fields) });
  assert.deepEqual((await createSampleData('AI')).failed.map((f) => f.role), ['task']);
  unrelated.length = 0;
  assert.deepEqual((await createSampleData('AI')).failed, []);
  assert.equal(created.length, ROLES.length);
  assert.equal(storage.get(ledger('task')).marker, marker);
});

test('a marker that cannot be stored means that work item is not created', async () => {
  kvsFailure = (op, key, value) => { if (op === 'set' && key === ledger('task') && value?.pending) throw new Error('storage down'); };
  assert.deepEqual((await createSampleData('AI')).failed.map((f) => f.role), ['task']);
  assert.equal(issueOf('task'), undefined);
});

test('two clicks at once create one set, and a run that was cut off does not block the next one for long', async () => {
  const [one, two] = await Promise.allSettled([createSampleData('AI'), createSampleData('AI')]);
  assert.deepEqual([one.status, two.status], ['fulfilled', 'rejected']);
  assert.match(two.reason.message, /still working on the samples in AI\. Wait half a minute/);
  assert.equal(created.length, ROLES.length);
  storage.set(LOCK, { token: 'cut off', at: Date.now() - 10_000 });
  await assert.rejects(createSampleData('AI'), /still working on the samples/);
  await assert.rejects(resetSampleData('AI', { confirmed: true }), /still working on the samples/);
  assert.deepEqual(deleted, []);
  assert.equal(storage.get(LOCK).token, 'cut off', 'a live lock is never taken');
  storage.set(LOCK, { token: 'cut off', at: Date.now() - 27_000 });
  assert.deepEqual((await createSampleData('AI')).failed, []);
  assert.equal(created.length, ROLES.length);
  assert.equal(storage.has(LOCK), false);
  // Locks of version 5.5 say when they end instead of when they began. Forge may keep an expired key for up to 48 hours.
  storage.set(LOCK, { token: 'version 5.5', expires: Date.now() + 30_000 });
  await assert.rejects(createSampleData('AI'), /still working on the samples/);
  storage.set(LOCK, { token: 'version 5.5', expires: Date.now() - 1 });
  assert.deepEqual((await createSampleData('AI')).failed, []);
  assert.equal(storage.has(LOCK), false);
  // Records without any time come from an older version still: treat them as running.
  storage.set(LOCK, 'another invocation');
  await assert.rejects(createSampleData('AI'), /still working on the samples/);
});

test('when Jira asks to slow down, the create waits and is sent once more', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let refused = 0;
  jiraOverride = ({ path, method, body }) => {
    if (isCreate({ path, method }, body, 'spamFilter') && refused < 1) { refused += 1; return reply(429, {}, { 'Retry-After': '2' }); }
  };
  const running = createSampleData('AI');
  for (let i = 0; i < 5; i += 1) await new Promise(setImmediate);
  assert.equal(issueOf('spamFilter'), undefined);
  t.mock.timers.tick(1_999);
  for (let i = 0; i < 5; i += 1) await new Promise(setImmediate);
  assert.equal(issueOf('spamFilter'), undefined);
  t.mock.timers.tick(1);
  assert.deepEqual((await running).failed, []);
  assert.ok(issueOf('spamFilter'));
  // Still busy after that: say so, and leave nothing uncertain behind.
  storage.clear(); created.length = 0;
  jiraOverride = ({ path, method, body }) => (isCreate({ path, method }, body, 'spamFilter') ? reply(429, {}) : undefined);
  const busy = createSampleData('AI');
  for (let i = 0; i < 5; i += 1) await new Promise(setImmediate);
  t.mock.timers.tick(1_000);
  assert.deepEqual((await busy).failed.map((f) => f.reason), ['Jira is busy. Wait a moment, then try again.']);
  assert.equal(storage.has(ledger('spamFilter')), false);
});

test('a sample that was deleted, renamed or moved by hand is replaced, and the old one is left alone', async () => {
  await createSampleData('AI');
  created.splice(created.indexOf(issueOf('task')), 1);
  const renamed = issueOf('spamFilter');
  renamed.fields.summary = 'Our real spam filter';
  const moved = issueOf('payrollExport');
  moved.fields.project.key = 'OTHER';
  calls.length = 0;
  const result = await createSampleData('AI');
  assert.deepEqual(result.items.filter((i) => i.created).map((i) => i.role), ['task', 'spamFilter', 'payrollExport']);
  assert.equal(creates().length, 3);
  const reset = await resetSampleData('AI', { confirmed: true });
  assert.equal(reset.deleted.length, ROLES.length);
  assert.deepEqual(created, [renamed, moved]);
});

test('samples from before the ledger are shown but never checked, tracked or deleted', async () => {
  unrelated.push({ id: '99999', key: 'AI-999', fields: { project: { key: 'AI' }, summary: SAMPLE.epic.summary, labels: [SAMPLE_LABEL] } });
  const result = await createSampleData('AI');
  assert.deepEqual([byRole(result, 'epic').key, byRole(result, 'epic').owned, byRole(result, 'epic').check], ['AI-999', false, false]);
  assert.deepEqual(issueOf('story').fields.parent, { key: 'AI-999' });
  assert.equal(storage.has(ledger('epic')), false);
  assert.equal((await sampleFor('99999')), null);
  await assert.rejects(checkSample('AI', 'epic', { classifyAndSave: async () => assert.fail('must not save') }), /not there/);
  assert.ok(!(await resetSampleData('AI', { confirmed: true })).deleted.includes('AI-999'));
});

test('reset needs explicit confirmation and protects unrelated, moved, relabelled and parent items with subtasks', async () => {
  await createSampleData('AI');
  const snapshot = created.map((i) => i.key);
  await assert.rejects(resetSampleData('AI'), /Confirm before/);
  await assert.rejects(resetSampleData('AI', { confirmed: 'yes' }), /Confirm before/);
  assert.deepEqual(deleted, []);
  // A copied label and title cannot enter the app-owned creation ledger.
  unrelated.push({ id: '99999', key: 'AI-999', fields: { project: { key: 'AI' }, summary: SAMPLE.task.summary, labels: [SAMPLE_LABEL] } });
  const [parent, relabelled, moved] = ['epic', 'workplaceEmotion', 'modelProvider'].map(issueOf);
  relabelled.fields.labels = [];
  moved.fields.project.key = 'OTHER';
  parent.fields.subtasks = [{ id: '99998', key: 'AI-998' }];
  const kept = [parent, relabelled, moved].map((i) => i.key);
  const result = await resetSampleData('AI', { confirmed: true, keys: ['AI-999'] });
  assert.deepEqual(new Set(result.deleted), new Set(snapshot.filter((key) => !kept.includes(key))));
  assert.deepEqual(new Set(created.map((i) => i.key)), new Set(kept));
  assert.deepEqual(result.skipped.map((s) => [s.role, s.key]), [['epic', parent.key], ['workplaceEmotion', relabelled.key], ['modelProvider', moved.key]]);
  assert.match(result.skipped[0].reason, /sub-tasks/);
  assert.ok(unrelated.some((i) => i.key === 'AI-999'));
});

test('reset leaves the epic alone while it has other child work items: deleting it would orphan them', async () => {
  await createSampleData('AI');
  const epic = issueOf('epic').key;
  // The compliance plan of an epic, or a story the user added below it. Jira does not list either in `subtasks`.
  unrelated.push({ id: '99997', key: 'AI-997', fields: { project: { key: 'AI' }, summary: 'Keep logs for six months', parent: { key: epic }, labels: ['actpath-plan'] } });
  const first = await resetSampleData('AI', { confirmed: true });
  assert.equal(first.deleted.length, ROLES.length - 1, 'the sample story itself does not count');
  assert.deepEqual(first.skipped.map(({ role, key }) => [role, key]), [['epic', epic]]);
  assert.match(first.skipped[0].reason, /child work items/);
  unrelated.length = 0;
  assert.deepEqual((await resetSampleData('AI', { confirmed: true })).deleted, [epic]);
});

test('reset removes the story before its epic and reports a work item the user may not delete', async () => {
  await createSampleData('AI');
  const [story, epic, spam] = ['story', 'epic', 'spamFilter'].map((role) => issueOf(role).key);
  jiraOverride = ({ path, method }) => (method === 'DELETE' && path.includes(issueOf('spamFilter')?.id) ? reply(403) : undefined);
  const result = await resetSampleData('AI', { confirmed: true });
  assert.ok(deleted.indexOf(story) < deleted.indexOf(epic));
  assert.deepEqual(result.skipped.map((s) => s.role), ['spamFilter']);
  assert.match(result.skipped[0].reason, /do not have permission to delete/);
  assert.equal((await sampleFor(created[0].id)).role, 'spamFilter', 'what is left is still known');
  jiraOverride = undefined;
  assert.deepEqual((await resetSampleData('AI', { confirmed: true })).deleted, [spam]);
  assert.equal(storage.has(INDEX), true);
  assert.deepEqual(storage.get(INDEX), { projects: {} });
});

test('the panel learns with one storage read whether a work item is a sample, and where the others are', async () => {
  const { items } = await createSampleData('AI');
  reads.length = 0;
  calls.length = 0;
  const { id } = issueOf('workplaceEmotion');
  assert.deepEqual(await sampleFor(id), { role: 'workplaceEmotion', projectKey: 'AI', keys: Object.fromEntries(items.map((i) => [i.role, i.key])) });
  assert.deepEqual([reads, calls], [[INDEX], []]);
  assert.equal(await sampleFor('4242'), null);
  reads.length = 0;
  for (const bad of [undefined, null, '', 'AI-1', '1 OR 1=1']) assert.equal(await sampleFor(bad), null);
  assert.deepEqual(reads, [], 'nothing is read for an ID that cannot be one');
});

test('opening the register finds the samples made last that the user can still see', async () => {
  assert.deepEqual(await sampleStart(), { projects: [{ key: 'AI', name: 'AI systems' }], samples: null });
  assert.ok(!calls.some(({ path }) => path.endsWith('/bulkfetch')), 'an empty site costs no extra Jira call');
  await createSampleData('AI');
  saveVerdict('epic');
  const { samples } = await sampleStart();
  assert.equal(samples.projectKey, 'AI');
  assert.deepEqual(samples.items.map((i) => i.role), ROLES);
  assert.deepEqual([byRole(samples, 'epic').verdict, byRole(samples, 'epic').check], ['HIGH-RISK', false]);
  assert.deepEqual([byRole(samples, 'workplaceEmotion').verdict, byRole(samples, 'workplaceEmotion').check], [null, false]);
  // A second project becomes the one shown; when its samples are gone, the first ones are shown again.
  const index = storage.get(INDEX);
  storage.set(INDEX, { projects: { AI: { ...index.projects.AI, at: 1 } } });
  await createSampleData('LAB');
  assert.equal((await sampleStart()).samples.projectKey, 'LAB');
  created.splice(0, created.length, ...created.filter((i) => i.fields.project.key === 'AI'));
  assert.equal((await sampleStart()).samples.projectKey, 'AI');
});

test('samples that an earlier version made are found by the record of their creation, under the title they had, and can be removed', async () => {
  await createSampleData('AI');
  const { fields } = issueOf('workplaceEmotion');
  fields.summary = 'Workplace emotion recognition';
  created.find((issue) => issue.fields === fields).properties = { 'actpath-classification': { riskLabel: 'PROHIBITED' } };
  // That version kept only the ID and the marker of each work item, and no index.
  storage.delete(INDEX);
  for (const role of ROLES) { const { id, marker } = storage.get(ledger(role)); storage.set(ledger(role), { id, marker }); }
  const { samples } = await sampleStart();
  assert.deepEqual([samples.projectKey, samples.items.map((i) => i.role)], ['AI', ROLES]);
  assert.deepEqual([byRole(samples, 'workplaceEmotion').summary, byRole(samples, 'workplaceEmotion').verdict], ['Workplace emotion recognition', 'PROHIBITED']);
  // Asking for the samples again makes no second one next to it.
  assert.ok((await createSampleData('AI')).items.every((i) => !i.created));
  const { deleted: gone, skipped } = await resetSampleData('AI', { confirmed: true });
  assert.deepEqual([gone.length, skipped, created], [ROLES.length, [], []]);
});

test('a failure to find earlier samples never hides the project list, and a lost index never blocks a create', async () => {
  await createSampleData('AI');
  jiraOverride = ({ path }) => (path.endsWith('/bulkfetch') ? reply(500, {}) : undefined);
  assert.deepEqual(await sampleStart(), { projects: [{ key: 'AI', name: 'AI systems' }], samples: null });
  jiraOverride = undefined;
  kvsFailure = (op, key) => { if (key === INDEX) throw new Error('storage down'); };
  assert.equal((await createSampleData('LAB')).items.length, ROLES.length);
  kvsFailure = undefined;
  // The ledger is the record of what was created, so the next run finds them again.
  calls.length = 0;
  assert.equal((await createSampleData('LAB')).items.filter((i) => i.created).length, 0);
  assert.equal(creates().length, 0);
  assert.equal((await sampleStart()).samples.projectKey, 'LAB');
});
