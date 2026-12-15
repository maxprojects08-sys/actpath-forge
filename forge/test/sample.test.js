// "Try with sample data": picks work types, creates the three samples once, reuses them on a second run, saves two.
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
const { createSampleData, pickTypes, sampleProjects, SAMPLE_LABEL } = await import('../src/sample.js');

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

test('creates the epic, the story under it and the chatbot, saves the epic and the chatbot, and reuses them later', async () => {
  const saved = [];
  const classifyAndSave = async (key) => { saved.push(key); return { verdict: key === 'AI-1' ? 'HIGH-RISK' : 'TRANSPARENCY' }; };
  const first = await createSampleData('ai', { classifyAndSave });
  assert.equal(first.projectKey, 'AI');
  assert.deepEqual(first.items.map((i) => [i.role, i.key, i.created]), [['epic', 'AI-1', true], ['story', 'AI-2', true], ['task', 'AI-3', true]]);
  assert.deepEqual(created.map((i) => i.fields.issuetype.id), ['1', '2', '3']);
  assert.deepEqual(created[1].fields.parent, { key: 'AI-1' });
  assert.ok(created.every((i) => i.fields.labels.includes(SAMPLE_LABEL)));
  assert.deepEqual(saved, ['AI-1', 'AI-3']);
  assert.equal(first.items[0].verdict, 'HIGH-RISK');

  const again = await createSampleData('AI', { classifyAndSave });
  assert.deepEqual(again.items.map((i) => i.created), [false, false, false]);
  assert.equal(created.length, 3);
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
