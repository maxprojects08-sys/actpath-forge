// "Try with sample data": keeps the linked hero scenario first and reuses all samples across runs.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
const created = [];
let nextId = 1;
let jiraOverride;
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');

async function requestJira(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path, body });
  const override = jiraOverride?.(path);
  if (override) return override;
  const bare = path.split('?')[0];
  if (bare === '/rest/api/3/project/search') return reply(200, { values: [{ key: 'AI', name: 'AI systems' }] });
  if (bare.endsWith('/issuetypes')) {
    return reply(200, { issueTypes: [
      { id: '1', name: 'Epic', hierarchyLevel: 1 }, { id: '2', name: 'Story', hierarchyLevel: 0 },
      { id: '3', name: 'Task', hierarchyLevel: 0 }, { id: '4', name: 'Subtask', hierarchyLevel: -1, subtask: true },
    ] });
  }
  if (bare === '/rest/api/3/search/jql') {
    const jql = decodeURIComponent(path.split('jql=')[1].split('&')[0]);
    return reply(200, { issues: created.filter((i) => jql.includes(i.fields.summary)).map((i) => ({ key: i.key, fields: { summary: i.fields.summary } })) });
  }
  if (method === 'POST' && bare === '/rest/api/3/issue') {
    const issue = { key: `AI-${nextId++}`, fields: body.fields };
    created.push(issue);
    return reply(201, { key: issue.key });
  }
  return reply(404, { errorMessages: ['not found'] });
}

mock.module('@forge/api', { defaultExport: { asUser: () => ({ requestJira }) }, namedExports: { route, fetch: async () => reply(500, {}) } });
const { createSampleData, pickTypes, sampleProjects, SAMPLE, SAMPLE_LABEL } = await import('../src/sample.js');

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

test('creates all samples once and leaves the linked story for the user to check', async () => {
  const saved = [];
  const classifyAndSave = async (key) => { saved.push(key); return { verdict: key === 'AI-1' ? 'HIGH-RISK' : 'TRANSPARENCY' }; };
  const first = await createSampleData('ai', { classifyAndSave });
  assert.equal(first.projectKey, 'AI');
  const keys = ['epic', 'story', 'task', 'workplaceEmotion', 'modelProvider', 'spamFilter', 'payrollExport'];
  assert.deepEqual(first.items.map((i) => [i.role, i.key, i.created]), keys.map((role, i) => [role, `AI-${i + 1}`, true]));
  assert.deepEqual(created.map((i) => i.fields.issuetype.id), ['1', '2', '3', '3', '3', '3', '3']);
  assert.deepEqual(created[1].fields.parent, { key: 'AI-1' });
  assert.ok(created.every((i) => i.fields.labels.includes(SAMPLE_LABEL)));
  assert.deepEqual(saved, ['AI-1', 'AI-3', 'AI-4', 'AI-5', 'AI-6', 'AI-7']);
  assert.equal(first.items[0].verdict, 'HIGH-RISK');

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
