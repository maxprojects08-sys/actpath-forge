// "Try with sample data": keeps the linked hero scenario first and reuses all samples across runs.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
const created = [];
let nextId = 1;
let jiraOverride;
let lostResponse = false;
let failLedger = false;
let hidePending = false;
let rejectParent = false;
let failPending = false;
const storage = new Map();
const unrelated = [];
const deleted = [];
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');

async function requestJira(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path, body });
  const override = jiraOverride?.(path, init);
  if (override) return override;
  const bare = path.split('?')[0];
  if (bare === '/rest/api/3/project/search') return reply(200, { values: [{ key: 'AI', name: 'AI systems' }] });
  if (bare.endsWith('/issuetypes')) {
    return reply(200, { issueTypes: [
      { id: '1', name: 'Epic', hierarchyLevel: 1 }, { id: '2', name: 'Story', hierarchyLevel: 0 },
      { id: '3', name: 'Task', hierarchyLevel: 0 }, { id: '4', name: 'Subtask', hierarchyLevel: -1, subtask: true },
    ] });
  }
  if (/^\/rest\/api\/3\/issue\/\d+$/.test(bare)) {
    const id = bare.split('/').at(-1);
    const issue = [...created, ...unrelated].find((i) => i.id === id);
    if (!issue) return reply(404, {});
    if (method === 'DELETE') {
      assert.match(path, /deleteSubtasks=false/);
      assert.ok(created.includes(issue), 'only actually seeded issues may be deleted');
      deleted.push(issue.key);
      created.splice(created.indexOf(issue), 1);
      return reply(204);
    }
    return reply(200, issue);
  }
  if (bare === '/rest/api/3/search/jql') {
    const jql = decodeURIComponent(path.split('jql=')[1].split('&')[0]);
    const marker = jql.match(/labels = "(actpath-attempt-[0-9a-f-]+)"/)?.[1];
    if (marker) return reply(200, { issues: hidePending ? [] : [...created, ...unrelated].filter((i) => i.fields.labels?.includes(marker)) });
    return reply(200, { issues: [...created, ...unrelated].filter((i) => jql.includes(i.fields.summary) && i.fields.labels?.includes('actpath-sample')).map((i) => ({ key: i.key, fields: { summary: i.fields.summary } })) });
  }
  if (method === 'POST' && bare === '/rest/api/3/issue') {
    const marker = body.fields.labels.find((label) => label.startsWith('actpath-attempt-'));
    assert.ok([...storage.values()].some((record) => record?.pending === marker), 'attempt marker is persisted before POST');
    if (rejectParent && body.fields.parent) return reply(400, { errors: { parent: 'not permitted' } });
    const issue = { id: String(10000 + nextId), key: `AI-${nextId++}`, fields: body.fields };
    created.push(issue);
    if (lostResponse) { lostResponse = false; throw Error('Jira response lost after successful creation'); }
    return reply(201, { id: issue.id, key: issue.key });
  }
  return reply(404, { errorMessages: ['not found'] });
}

mock.module('@forge/api', { defaultExport: { asUser: () => ({ requestJira }) }, namedExports: { route, fetch: async () => reply(500, {}) } });
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => storage.get(key),
  set: async (key, value, options) => {
    if (options?.keyPolicy === 'FAIL_IF_EXISTS' && storage.has(key)) throw new Error('Already exists');
    if (failLedger && value?.id) { failLedger = false; throw Error('KVS confirmation failed'); }
    if (failPending && value?.pending) { failPending = false; throw Error('KVS pending write failed'); }
    storage.set(key, value);
  },
  delete: async (key) => { storage.delete(key); },
} } });
class FakeResolver { constructor() { this.defs = {}; } define(name, fn) { this.defs[name] = fn; } getDefinitions() { return this.defs; } }
mock.module('@forge/resolver', { defaultExport: FakeResolver });
const { createSampleData, resetSampleData, pickTypes, sampleProjects, SAMPLE, SAMPLE_LABEL } = await import('../src/sample.js');
const DEFAULT_SAMPLES = 7; // what a site with every opt-in setting off gets
const { surfaceError } = await import('../src/frontend/components/model.js');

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
  const original = jiraOverride;
  // Names and types of the projects Atlassian seeds on a Forge demo site, in the order Jira returns them.
  const seeded = [['CLSD', 'service_desk'], ['CX', 'product_discovery'], ['DESIGN', 'business'], ['MSD', 'software'], ['PLAT', 'software'], ['NEW', undefined]];
  jiraOverride = () => reply(200, { values: seeded.map(([key, projectTypeKey]) => ({ key, name: key, projectTypeKey })) });
  try {
    assert.deepEqual((await sampleProjects()).map(({ key }) => key), ['MSD', 'PLAT', 'CLSD', 'DESIGN', 'NEW', 'CX']);
  } finally { jiraOverride = original; }
});

test('creates all samples once and leaves the linked story for the user to check', async () => {
  const saved = [];
  const classifyAndSave = async (key) => {
    saved.push(key);
    if (key === 'AI-4') return { verdict: 'PROHIBITED', plainLabel: 'Potentially prohibited practice — Article 5' };
    return { verdict: key === 'AI-1' ? 'HIGH-RISK' : 'TRANSPARENCY' };
  };
  const first = await createSampleData('ai', { classifyAndSave });
  assert.equal(first.projectKey, 'AI');
  const keys = ['epic', 'story', 'task', 'workplaceEmotion', 'modelProvider', 'spamFilter', 'payrollExport'];
  assert.deepEqual(first.items.map((i) => [i.role, i.key, i.created]), keys.map((role, i) => [role, `AI-${i + 1}`, true]));
  assert.deepEqual(created.map((i) => i.fields.issuetype.id), ['1', '2', '3', '3', '3', '3', '3']);
  assert.deepEqual(created[1].fields.parent, { key: 'AI-1' });
  assert.ok(created.every((i) => i.fields.labels.includes(SAMPLE_LABEL)));
  assert.deepEqual(saved, ['AI-1', 'AI-3', 'AI-4', 'AI-5', 'AI-6', 'AI-7']);
  assert.equal(first.items[0].verdict, 'HIGH-RISK');
  assert.equal(first.items[3].plainLabel, 'Potentially prohibited practice — Article 5', 'the register shows the verdict as hedged as the badge');

  const again = await createSampleData('AI', { classifyAndSave });
  assert.deepEqual(again.items.map((i) => i.created), Array(keys.length).fill(false));
  assert.equal(created.length, keys.length);
});

test('sample descriptions cover the planned practice classes with unique summaries', () => {
  const summaries = Object.values(SAMPLE).map((sample) => sample.summary);
  assert.equal(new Set(summaries).size, summaries.length);
  assert.match(SAMPLE.workplaceEmotion.description, /emotions of employees at work/);
  assert.match(SAMPLE.modelProvider.description, /general-purpose AI model.*under our name/);
  assert.match(SAMPLE.spamFilter.description, /filter spam/);
  assert.match(SAMPLE.payrollExport.description, /do not use AI/);
  assert.match(SAMPLE.bankCredit.description, /creditworthiness/);
  assert.equal(SAMPLE.bankCredit.save, false, "the user confirms the financial-sector context");
});

test('slow sample saves complete in parallel under the Forge deadline and report individual failures', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saveDelayMs = 5_000;
  const started = [];
  const classifyAndSave = async (key) => {
    started.push(key);
    await new Promise((resolve) => setTimeout(resolve, saveDelayMs));
    if (key === 'AI-4') throw new Error('Sample save failed');
    if (key === 'AI-7') return { question: 'Does the system use AI?' };
    return { verdict: 'MINIMAL' };
  };
  const running = createSampleData('AI', { classifyAndSave });
  // Let the mocked Jira calls settle without advancing the simulated clock.
  await new Promise(setImmediate);
  assert.deepEqual(started, ['AI-1', 'AI-3', 'AI-4', 'AI-5', 'AI-6', 'AI-7']);
  t.mock.timers.tick(saveDelayMs);
  const completed = await Promise.race([running, new Promise(setImmediate)]);
  assert.ok(completed, 'six 5-second saves must finish in one 5-second window, within the 25-second Forge limit');
  const { items } = completed;
  assert.equal(items.find(({ key }) => key === 'AI-4').saveError, 'Sample save failed');
  assert.equal(items.find(({ key }) => key === 'AI-5').verdict, 'MINIMAL');
  assert.equal(items.find(({ key }) => key === 'AI-7').question, 'Does the system use AI?');
  assert.equal(items.find(({ key }) => key === 'AI-2').verdict, undefined);
});

test('a bad project key or a failed save is reported, not thrown away', async () => {
  await assert.rejects(createSampleData('not a key', { classifyAndSave: async () => ({}) }), /Choose a Jira project/);
  const result = await createSampleData('AI', { classifyAndSave: async () => { throw new Error('backend down'); } });
  assert.equal(result.items[0].saveError, 'backend down');
});

test('missing issue types are reported before attempting to create work items', async () => {
  const original = jiraOverride;
  jiraOverride = (path) => path.includes('/issuetypes') ? reply(200, {}) : undefined;
  try {
    await assert.rejects(createSampleData('AI', { classifyAndSave: async () => assert.fail('Unexpected save') }),
      /no standard work type/);
  } finally { jiraOverride = original; }
});

test('project discovery reports Jira permission and server errors', async () => {
  try {
    jiraOverride = () => reply(403);
    await assert.rejects(sampleProjects(), /do not have permission to list projects/);
    jiraOverride = () => reply(502, { errorMessages: ['Gateway unavailable'] });
    await assert.rejects(sampleProjects(), /HTTP 502.*Gateway unavailable/);
  } finally { jiraOverride = undefined; }
});

test('reset needs explicit confirmation and protects unrelated, moved, relabelled and parent items with subtasks', async () => {
  const snapshot = created.map((i) => i.key);
  await assert.rejects(resetSampleData('AI'), /Confirm reset/);
  assert.deepEqual(deleted, []);
  unrelated.push({ id: '99999', key: 'AI-999', fields: { project: { key: 'AI' }, summary: SAMPLE.task.summary, labels: [SAMPLE_LABEL] } });
  // A copied label/title cannot enter the app-owned creation ledger.
  const relabelled = created.find((i) => i.key === 'AI-4');
  relabelled.fields.labels = [];
  const moved = created.find((i) => i.key === 'AI-5');
  moved.fields.project.key = 'OTHER';
  const parent = created.find((i) => i.key === 'AI-1');
  parent.fields.subtasks = [{ id: '99998', key: 'AI-998' }];
  const result = await resetSampleData('AI', { confirmed: true, keys: ['AI-999'] });
  assert.deepEqual(new Set(result.deleted), new Set(snapshot.filter((k) => !['AI-1', 'AI-4', 'AI-5'].includes(k))));
  assert.deepEqual(new Set(created.map((i) => i.key)), new Set(['AI-1', 'AI-4', 'AI-5']));
  assert.equal(result.skipped.length, 3);
  assert.ok(!deleted.includes('AI-999'));
  assert.ok(unrelated.some((i) => i.key === 'AI-999'));
});

test('sample operation rejects a concurrent reset without issuing deletes', async () => {
  storage.set('judge-sample:v1:lock:AI', 'another invocation');
  const before = deleted.length;
  try {
    await assert.rejects(resetSampleData('AI', { confirmed: true }), /Another sample operation/);
    assert.equal(deleted.length, before);
  } finally { storage.delete('judge-sample:v1:lock:AI'); }
});


// Isolate each new retry scenario from the shared legacy-reset fixture above.
function clearSamples() {
  storage.clear(); calls.length = 0; created.length = 0; unrelated.length = 0; deleted.length = 0;
  nextId = 1; lostResponse = false; failLedger = false; hidePending = false; rejectParent = false; failPending = false;
}
const classifyAndSave = async () => ({ verdict: 'MINIMAL' });
const creationCalls = () => calls.filter(({ method, path }) => method === 'POST' && path === '/rest/api/3/issue').length;

test('a lost create response does not trigger a duplicate while the Jira index catches up, and reset skips pending data', async () => {
  clearSamples();
  lostResponse = true;
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /earlier sample creation/);
  assert.equal(creationCalls(), 1);
  assert.equal(created.length, 1);
  const marker = storage.get('judge-sample:v1:jira:AI:epic').pending;
  assert.ok(created[0].fields.labels.includes(marker));
  hidePending = true;
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /Retry Start here/);
  assert.equal(creationCalls(), 1);
  const reset = await resetSampleData('AI', { confirmed: true });
  assert.equal(reset.deleted.length, 0);
  assert.match(reset.skipped[0].reason, /not been confirmed/);
  hidePending = false;
  const result = await createSampleData('AI', { classifyAndSave });
  assert.equal(result.items[0].key, created[0].key);
  assert.equal(result.items[0].created, false);
  assert.equal(creationCalls(), DEFAULT_SAMPLES);
  assert.equal(created.length, DEFAULT_SAMPLES);
  assert.deepEqual(storage.get('judge-sample:v1:jira:AI:epic'), { id: created[0].id, marker });
});

test('a failed ledger confirmation recovers by the durable marker, not a second POST', async () => {
  clearSamples();
  failLedger = true;
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /earlier sample creation/);
  assert.equal(creationCalls(), 1);
  assert.equal(created.length, 1);
  const marker = storage.get('judge-sample:v1:jira:AI:epic').pending;
  hidePending = true;
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /Retry Start here/);
  assert.equal(creationCalls(), 1);
  hidePending = false;
  // A second issue using the marker is ambiguous. Neither candidate is adopted.
  unrelated.push({ id: '99999', key: 'AI-999', fields: { ...created[0].fields } });
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /earlier sample creation/);
  assert.equal(creationCalls(), 1);
  unrelated.length = 0;
  await createSampleData('AI', { classifyAndSave });
  assert.equal(creationCalls(), DEFAULT_SAMPLES);
  assert.ok(storage.get('judge-sample:v1:jira:AI:epic').marker === marker);
});

test('a pending-write failure means no creation; a definite parent validation refusal permits the safe fallback', async () => {
  clearSamples();
  failPending = true;
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /earlier sample creation/);
  assert.equal(creationCalls(), 0);
  rejectParent = true;
  await createSampleData('AI', { classifyAndSave });
  assert.equal(creationCalls(), DEFAULT_SAMPLES + 1);
  assert.equal(created.length, DEFAULT_SAMPLES);
  assert.equal(created.find((i) => i.fields.summary === SAMPLE.story.summary).fields.parent, undefined);
});

test('the bank sample needs the financial-sector setting, and reset still removes it after the setting is off again', async () => {
  clearSamples();
  const roles = ({ items }) => items.map(({ role }) => role);
  const off = await createSampleData('AI', { classifyAndSave });
  assert.equal(off.items.length, DEFAULT_SAMPLES);
  assert.ok(!roles(off).includes('bankCredit'), 'without the setting it is one more unchecked high-risk item');
  for (const settings of [{}, { financialSectorEnabled: false }, { financialSectorEnabled: 'yes' }]) {
    assert.deepEqual(roles(await createSampleData('AI', { classifyAndSave, settings })), roles(off));
  }

  const on = await createSampleData('AI', { classifyAndSave, settings: { financialSectorEnabled: true } });
  assert.deepEqual(roles(on), [...roles(off), 'bankCredit'], 'the usual samples first, in the same order');
  const [bank] = on.items.filter((item) => item.created);
  assert.equal(bank.role, 'bankCredit');
  assert.equal(bank.verdict, undefined, 'left for the evaluator, who confirms the financial-sector facts');

  assert.equal((await createSampleData('AI', { classifyAndSave })).items.length, DEFAULT_SAMPLES);
  const reset = await resetSampleData('AI', { confirmed: true });
  assert.ok(reset.deleted.includes(bank.key));
  assert.deepEqual([reset.deleted.length, reset.skipped, created.length], [DEFAULT_SAMPLES + 1, [], 0]);
});

test('Start here reads the admin setting: only an opted-in site gets the bank sample', async () => {
  const { resolver } = await import('../src/index.js');
  for (const [stored, count] of [[undefined, DEFAULT_SAMPLES], [{ financialSectorEnabled: true }, DEFAULT_SAMPLES + 1]]) {
    clearSamples();
    if (stored) storage.set('actpath-settings', stored);
    const out = await resolver.createSampleData({ payload: { projectKey: 'AI' } });
    assert.equal(out.ok, true, out.error);
    assert.deepEqual([out.items.length, created.length], [count, count]);
  }
});

test('a project whose create screen refuses a field: the user reads why and what to do, not "try again"', async () => {
  clearSamples();
  const refusal = "Field 'labels' cannot be set. It is not on the appropriate screen, or unknown.";
  jiraOverride = (path, init) => init?.method === 'POST' ? reply(400, { errorMessages: [], errors: { labels: refusal } }) : undefined;
  try {
    const error = await createSampleData('AI', { classifyAndSave }).then(() => assert.fail('Unexpected success'), (e) => e);
    // The words the register shows: surfaceError replaces anything that looks like a protocol error.
    const shown = surfaceError({ error: error.message, code: error.code }).message;
    assert.ok(shown.includes(refusal), shown);
    assert.match(shown, /Choose another project/);
    assert.equal(storage.size, 0, 'a refused creation leaves no ledger entry or lock behind');
  } finally { jiraOverride = undefined; clearSamples(); }
});

const LOCK = 'judge-sample:v1:lock:AI';
const shownText = (error) => surfaceError({ error: error.message, code: error.code }).message;

test('a lock left by an interrupted run stops blocking once its minute is over, even if Forge still holds the key', async () => {
  clearSamples();
  // Forge ends a resolver at 25 s without running `finally`, and may keep an expired key for up to 48 hours.
  storage.set(LOCK, { token: 'interrupted run', expires: Date.now() - 1 });
  const result = await createSampleData('AI', { classifyAndSave });
  assert.equal(result.items.length, DEFAULT_SAMPLES);
  assert.equal(storage.has(LOCK), false, 'the new run releases its own lock');
});

test('a lock that is still valid blocks a second run, and the user reads that one is running', async () => {
  clearSamples();
  storage.set(LOCK, { token: 'other run', expires: Date.now() + 60_000 });
  const error = await createSampleData('AI', { classifyAndSave }).then(() => assert.fail('Unexpected success'), (e) => e);
  assert.match(shownText(error), /Another sample operation is running/);
  assert.match(shownText(error), /minute/);
  assert.equal(creationCalls(), 0);
  assert.equal(storage.get(LOCK).token, 'other run', 'the lock of the other run is left alone');
  clearSamples();
});

test('a creation that was interrupted before Jira made anything is started again after ten minutes, not refused for ever', async () => {
  const EPIC = 'judge-sample:v1:jira:AI:epic';
  const pending = 'actpath-attempt-00000000-0000-4000-8000-000000000000';
  const attempt = async (record) => {
    clearSamples();
    storage.set(EPIC, record);
    return createSampleData('AI', { classifyAndSave });
  };
  // Recent, or without a time: Jira's search may still be catching up, so nothing is created twice.
  for (const record of [{ pending, at: Date.now() - 60_000 }, { pending }]) {
    const error = await attempt(record).then(() => assert.fail('Unexpected success'), (e) => e);
    assert.match(shownText(error), /not confirmed an earlier sample creation/);
    assert.match(shownText(error), /ten minutes/);
    assert.equal(creationCalls(), 0);
  }
  const result = await attempt({ pending, at: Date.now() - 11 * 60_000 });
  assert.equal(result.items.length, DEFAULT_SAMPLES);
  assert.equal(creationCalls(), DEFAULT_SAMPLES);
  assert.ok(storage.get(EPIC).id, 'the new work item replaces the unfinished record');
});

test('every new attempt records when it started', async () => {
  clearSamples();
  lostResponse = true;
  await assert.rejects(createSampleData('AI', { classifyAndSave }), /earlier sample creation/);
  assert.ok(Math.abs(Date.now() - storage.get('judge-sample:v1:jira:AI:epic').at) < 5_000);
  clearSamples();
});

test('a save that hangs is reported before Forge stops the run, and the other samples keep their verdict', async (t) => {
  clearSamples();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const running = createSampleData('AI', {
    classifyAndSave: (key) => key === 'AI-3' ? new Promise(() => {}) : Promise.resolve({ verdict: 'MINIMAL' }),
  });
  await new Promise(setImmediate);
  t.mock.timers.tick(22_000);
  const result = await Promise.race([running, new Promise((resolve) => setImmediate(resolve))]);
  assert.ok(result, 'Forge stops a resolver at 25 seconds: the answer must come before that');
  assert.match(result.items.find(({ key }) => key === 'AI-3').saveError, /too long.*EU AI Act check/);
  assert.equal(result.items.find(({ key }) => key === 'AI-1').verdict, 'MINIMAL');
  assert.equal(storage.has(LOCK), false, 'the lock is released, so the user can start again at once');
  clearSamples();
});

test('running it again keeps the result the user saved and adds no second comment', async () => {
  clearSamples();
  await createSampleData('AI', { classifyAndSave });
  jiraOverride = (path) => {
    if (path.endsWith('/issue/AI-1/properties/actpath-classification')) return reply(200, { value: { riskLabel: 'HIGH-RISK', savedBy: 'judge' } });
    if (path.endsWith('/issue/AI-4/properties/actpath-classification')) return reply(500, {});
    return undefined;
  };
  try {
    const saved = [];
    const again = await createSampleData('AI', { classifyAndSave: async (key) => { saved.push(key); return { verdict: 'MINIMAL' }; } });
    assert.deepEqual(saved, ['AI-3', 'AI-5', 'AI-6', 'AI-7'], 'only the samples without a saved result are saved');
    assert.equal(again.items.find(({ key }) => key === 'AI-1').verdict, 'HIGH-RISK');
    assert.ok(again.items.find(({ key }) => key === 'AI-4').saveError, 'an unreadable result is never overwritten');
  } finally { jiraOverride = undefined; clearSamples(); }
});

test('reset leaves the epic alone while it has other child work items: deleting it would orphan them', async () => {
  clearSamples();
  await createSampleData('AI', { classifyAndSave });
  // The compliance plan of an epic, or a story the user added below it. Jira does not list either in `subtasks`.
  let children = [{ id: '777', key: 'AI-777' }];
  const searches = [];
  jiraOverride = (path) => {
    const jql = path.includes('jql=') ? decodeURIComponent(path.split('jql=')[1].split('&')[0]) : '';
    if (!jql.startsWith('parent = ')) return undefined;
    searches.push(jql);
    return reply(200, { issues: children });
  };
  try {
    const first = await resetSampleData('AI', { confirmed: true });
    assert.equal(first.deleted.length, DEFAULT_SAMPLES - 1);
    assert.deepEqual(first.skipped.map(({ key }) => key), ['AI-1']);
    assert.match(first.skipped[0].reason, /child work items/);
    assert.match(searches[0], /^parent = "AI-1" AND .*labels not in \("actpath-sample"\)/, 'the sample story itself does not count');
    children = [];
    const second = await resetSampleData('AI', { confirmed: true });
    assert.deepEqual(second.deleted, ['AI-1']);
  } finally { jiraOverride = undefined; clearSamples(); }
});
