// Compliance plan: one Jira sub-task per duty, preview first, idempotent, clear errors.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
let existing = [];
let createReplies = [];
let types = [{ id: '10003', name: 'Subtask', subtask: true }];

const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

async function requestJira(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path, body });
  if (method === 'POST' && path === '/rest/api/3/search/jql') return reply(200, { issues: existing });
  if (method === 'PUT') {
    const task = existing.find((item) => path === `/rest/api/3/issue/${item.key}`);
    if (!task || task.noEdit) return reply(403);
    Object.assign(task.fields, body.fields);
    return reply(204);
  }
  if (path.includes('/createmeta/')) return reply(200, { issueTypes: types });
  if (method === 'POST' && path === '/rest/api/3/issue/bulk') return createReplies.shift()?.(body) ?? reply(201, { issues: body.issueUpdates.map((_, i) => ({ key: `AI-${100 + i}` })), errors: [] });
  return reply(404, {});
}

mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira }) },
  namedExports: { route: (s, ...v) => s.reduce((o, p, i) => o + p + (i < v.length ? encodeURIComponent(v[i]) : ''), ''), fetch: async () => { throw new Error('no network'); } },
});
const { planItems, previewPlan, createPlan, readPlanTasks, updatePlanDates, PLAN_LABEL } = await import('../src/plan.js');

const duty = (id, article, applies) => ({ id, title: `Do ${id}`, summary: `Summary of ${id}`, article, eurlex_url: `https://eur-lex.europa.eu/x#${id}`, applies_from: applies });
const RESULT = {
  status: 'classified',
  system: { role: 'provider' },
  verdict: { label: 'HIGH-RISK' },
  duties: [duty('risk_management', 'Article 9(1)', '2027-12-02'), duty('ai_literacy', 'Article 4(1)', '2025-02-02')],
  disclaimer: 'Legal information, not legal advice.',
};
const ISSUE = { key: 'AI-7', projectKey: 'AI', isSubtask: false };

beforeEach(() => { calls.length = 0; existing = []; createReplies = []; types = [{ id: '10003', name: 'Subtask', subtask: true }]; });

test('one item per duty, in date order, with article, link and legal start date', () => {
  const items = planItems(RESULT);
  assert.deepEqual(items.map((i) => i.dutyId), ['ai_literacy', 'risk_management']);
  assert.equal(items[0].summary, 'AI Act: Do ai_literacy (Article 4(1))');
  assert.equal(items[0].alreadyApplies, true);
  assert.equal(items[1].appliesFrom, '2027-12-02');
  assert.equal(items[1].label, 'actpath-duty-risk_management');
});

test('no plan for a banned practice, an open question or a result without duties', () => {
  assert.throws(() => planItems({ ...RESULT, verdict: { label: 'PROHIBITED' } }), /banned practice/);
  assert.throws(() => planItems({ status: 'needs_input' }), /open question/);
  assert.throws(() => planItems({ ...RESULT, duties: [] }), /nothing to plan/);
});

test('preview creates nothing and marks duties already planned', async () => {
  existing = [{ key: 'AI-50', fields: { labels: [PLAN_LABEL, 'actpath-duty-ai_literacy'] } }];
  const plan = await previewPlan(ISSUE, RESULT);
  assert.equal(plan.toCreate, 1);
  assert.equal(plan.alreadyPlanned, 1);
  assert.equal(plan.items.find((i) => i.dutyId === 'ai_literacy').existingKey, 'AI-50');
  assert.ok(calls.every((c) => c.path !== '/rest/api/3/issue/bulk'));
  assert.match(calls[0].body.jql, /parent = "AI-7" AND labels = "actpath-plan"/);
});

test('create makes sub-tasks under the work item with due date, labels and EUR-Lex link', async () => {
  const plan = await createPlan(ISSUE, RESULT);
  assert.deepEqual(plan.created.map((c) => c.key), ['AI-100', 'AI-101']);
  const bulk = calls.find((c) => c.path === '/rest/api/3/issue/bulk').body.issueUpdates;
  assert.equal(bulk.length, 2);
  const f = bulk[1].fields;
  assert.deepEqual(f.parent, { key: 'AI-7' });
  assert.deepEqual(f.issuetype, { id: '10003' });
  assert.equal(f.duedate, '2027-12-02');
  assert.deepEqual(f.labels, ['actpath-plan', 'actpath-duty-risk_management']);
  assert.match(JSON.stringify(f.description), /Article 9\(1\).*eur-lex\.europa\.eu/);
});

test('running it again creates nothing', async () => {
  existing = [
    { key: 'AI-100', fields: { labels: [PLAN_LABEL, 'actpath-duty-ai_literacy'] } },
    { key: 'AI-101', fields: { labels: [PLAN_LABEL, 'actpath-duty-risk_management'] } },
  ];
  const plan = await createPlan(ISSUE, RESULT);
  assert.deepEqual(plan.created, []);
  assert.ok(calls.every((c) => c.path !== '/rest/api/3/issue/bulk'));
});

// Jira's search is a few seconds behind its work items, and a page reloaded right after creating the plan asks it at once.
test('sub-tasks the search does not show yet are not offered or created a second time', async () => {
  const subtasks = [{ key: 'AI-100', summary: 'AI Act: Do ai_literacy (Article 4(1))' }, { key: 'AI-101', summary: 'AI Act: Do risk_management (Article 9(1))' }, { key: 'AI-102', summary: 'Buy cake' }];
  existing = [{ key: 'AI-100', fields: { labels: [PLAN_LABEL, 'actpath-duty-ai_literacy'], duedate: '2025-02-02' } }];
  assert.deepEqual((await readPlanTasks({ ...ISSUE, subtasks })).map(({ key }) => key), ['AI-100', 'AI-101']);
  const plan = await previewPlan({ ...ISSUE, subtasks }, RESULT);
  assert.deepEqual(plan.items.map(({ dutyId, existingKey }) => [dutyId, existingKey]), [['ai_literacy', 'AI-100'], ['risk_management', 'AI-101']]);
  assert.equal(plan.toCreate, 0);
  assert.deepEqual(plan.drift, { moved: [], missing: [], obsolete: [] }, 'a plan that is complete does not open by itself');
  assert.deepEqual((await createPlan({ ...ISSUE, subtasks }, RESULT)).created, []);
  assert.ok(calls.every((c) => c.path !== '/rest/api/3/issue/bulk'));
});

test('a sub-task that was just deleted is planned again, although the search still shows it', async () => {
  existing = [{ key: 'AI-50', fields: { labels: [PLAN_LABEL, 'actpath-duty-ai_literacy'] } }];
  assert.equal((await previewPlan({ ...ISSUE, subtasks: [] }, RESULT)).toCreate, 2);
  // An epic lists no sub-tasks: its children are only in the search.
  assert.equal((await previewPlan({ ...ISSUE, hierarchyLevel: 1, subtasks: [] }, RESULT)).toCreate, 1);
});

test('a project without due dates on its create screen still gets the plan', async () => {
  createReplies = [() => reply(400, { issues: [], errors: [{ status: 400, elementErrors: { errors: { duedate: "Field 'duedate' cannot be set." } } }] })];
  const plan = await createPlan(ISSUE, RESULT);
  assert.equal(plan.created.length, 2);
  const bulks = calls.filter((c) => c.path === '/rest/api/3/issue/bulk');
  assert.equal(bulks.length, 2);
  assert.ok(!('duedate' in bulks[1].body.issueUpdates[0].fields));
});

// Jira's bulk create answers 201 when only some elements were refused: `issues` holds the created ones in the order
// they were sent, and every error names the element it is about (failedElementNumber, counted from 0).
test('when Jira refuses part of the batch, every created key still belongs to its own duty', async () => {
  createReplies = [() => reply(201, {
    issues: [{ key: 'AI-100' }],
    errors: [{ status: 400, elementErrors: { errors: { summary: 'Not this one.' } }, failedElementNumber: 0 }],
  })];
  const plan = await createPlan(ISSUE, RESULT);
  // In date order ai_literacy is sent first: it was refused, so AI-100 is the risk management duty.
  assert.deepEqual(plan.created, [{ key: 'AI-100', dutyId: 'risk_management', summary: 'AI Act: Do risk_management (Article 9(1))' }]);
  assert.equal(plan.failed, 1);
  assert.equal(plan.withoutDueDates, false);
});

test('a plan created without due dates says so', async () => {
  const noDueDate = (body) => reply(400, { issues: [], errors: body.issueUpdates.map((_, i) => ({ status: 400, elementErrors: { errors: { duedate: "Field 'duedate' cannot be set." } }, failedElementNumber: i })) });
  createReplies = [noDueDate];
  const plan = await createPlan(ISSUE, RESULT);
  assert.deepEqual(plan.created.map(({ dutyId }) => dutyId), ['ai_literacy', 'risk_management']);
  assert.equal(plan.withoutDueDates, true);
  assert.equal(plan.failed, 0);
  assert.equal((await createPlan(ISSUE, RESULT)).withoutDueDates, false, 'and only then');
});

test('a second try without due dates sends only what Jira refused, so nothing is created twice', async () => {
  // A duty without a date is sent without a due date, so Jira accepts that one the first time.
  const undated = { ...RESULT, duties: [duty('undated', 'Article 50(1)', null), ...RESULT.duties] };
  const refuseDated = (body) => {
    const dated = body.issueUpdates.map(({ fields }) => 'duedate' in fields);
    return reply(201, {
      issues: dated.flatMap((has, i) => (has ? [] : [{ key: `AI-${200 + i}` }])),
      errors: dated.flatMap((has, i) => (has ? [{ status: 400, elementErrors: { errors: { duedate: "Field 'duedate' cannot be set." } }, failedElementNumber: i }] : [])),
    });
  };
  createReplies = [refuseDated];
  const plan = await createPlan(ISSUE, undated);
  const sent = calls.filter((c) => c.path === '/rest/api/3/issue/bulk').map((c) => c.body.issueUpdates.map(({ fields }) => fields.labels[1]));
  assert.deepEqual(sent, [['actpath-duty-undated', 'actpath-duty-ai_literacy', 'actpath-duty-risk_management'], ['actpath-duty-ai_literacy', 'actpath-duty-risk_management']]);
  assert.deepEqual(plan.created.map(({ key, dutyId }) => [key, dutyId]), [['AI-200', 'undated'], ['AI-100', 'ai_literacy'], ['AI-101', 'risk_management']]);
  assert.equal(plan.withoutDueDates, true);
});

test('an outage of Jira while creating the plan is a retryable Jira error, not an unknown one', async () => {
  const html = (status) => ({ ok: false, status, text: async () => '<!DOCTYPE html><title>Service Unavailable</title>' });
  createReplies = [() => html(503)];
  await assert.rejects(createPlan(ISSUE, RESULT), (error) => error.name === 'ActPathError' && error.status === 503 && error.code === 'site_error');
});

test('clear errors: sub-task parent, project without sub-tasks, Jira refusal', async () => {
  await assert.rejects(previewPlan({ ...ISSUE, isSubtask: true }, RESULT), /is a sub-task/);
  types = [{ id: '1', subtask: false }];
  await assert.rejects(createPlan(ISSUE, RESULT), /no sub-task work type/);
  types = [{ id: '10003', subtask: true }];
  createReplies = [() => reply(400, { issues: [], errors: [{ status: 400, elementErrors: { errors: { summary: 'Summary is required.' } } }] })];
  await assert.rejects(createPlan(ISSUE, RESULT), /did not create the sub-tasks: Summary is required/);
});

test('plan sub-tasks are refused as AI systems and point to the parent', async () => {
  const { refusePlanItem } = await import('../src/plan.js');
  assert.throws(() => refusePlanItem({ labels: [PLAN_LABEL], parentKey: 'AI-7' }), (e) => e.code === 'plan_item' && /compliance plan for AI-7\. Run the check on AI-7/.test(e.message));
  assert.doesNotThrow(() => refusePlanItem({ labels: ['aiact-high-risk'] }));
});

test('the plan asks for every duty and falls back on a backend without the flag', async () => {
  const { classifyForPlan } = await import('../src/plan.js');
  const { ActPathError } = await import('../src/actpath.js');
  const seen = [];
  const full = await classifyForPlan(async (r) => { seen.push(r); return { ok: 1 }; }, { description: 'x' });
  assert.deepEqual(seen.at(-1), { description: 'x', all_duties: true });
  assert.deepEqual(full, { ok: 1 });
  const old = async (r) => { seen.push(r); if (r.all_duties) throw new ActPathError('Extra inputs are not permitted', 422, 'api_rejected'); return { ok: 2 }; };
  assert.deepEqual(await classifyForPlan(old, { description: 'x' }), { ok: 2 });
  assert.deepEqual(seen.at(-1), { description: 'x' });
});

test('the preview says when the backend listed only part of the duties', async () => {
  const plan = await previewPlan(ISSUE, { ...RESULT, duty_count: 20 });
  assert.equal(plan.dutyCount, 20);
  assert.equal(plan.notListed, 18);
});

test('updating dates writes only changed due dates and safely retries a partial update', async () => {
  existing = [
    { key: 'AI-50', fields: { labels: [PLAN_LABEL, 'actpath-duty-ai_literacy'], duedate: '2024-12-01' } },
    { key: 'AI-51', noEdit: true, fields: { labels: [PLAN_LABEL, 'actpath-duty-risk_management'], duedate: '2026-08-02' } },
    { key: 'AI-52', fields: { labels: [PLAN_LABEL, 'actpath-duty-retired'], duedate: '2026-08-02' } },
  ];
  assert.deepEqual(await updatePlanDates(ISSUE, RESULT), { updated: ['AI-50'], failed: ['AI-51'] });
  existing[1].noEdit = false;
  assert.deepEqual(await updatePlanDates(ISSUE, RESULT), { updated: ['AI-51'], failed: [] });
  assert.deepEqual(await updatePlanDates(ISSUE, RESULT), { updated: [], failed: [] });
  const writes = calls.filter((call) => call.method === 'PUT');
  assert.deepEqual(writes.map(({ path }) => path), ['/rest/api/3/issue/AI-50', '/rest/api/3/issue/AI-51', '/rest/api/3/issue/AI-51']);
  assert.deepEqual(writes[0].body, { fields: { duedate: '2025-02-02' } });
  assert.ok(calls.every(({ method }) => method !== 'DELETE'));
});

test('an epic gets its plan as child work items: Jira supports sub-tasks only below a standard work item', async () => {
  types = [
    { id: '10000', name: 'Epic', hierarchyLevel: 1 },
    { id: '10001', name: 'Geschichte', hierarchyLevel: 0 },
    { id: '10002', name: 'Aufgabe', hierarchyLevel: 0 },
    { id: '10003', name: 'Unteraufgabe', hierarchyLevel: -1, subtask: true },
  ];
  const plan = await createPlan({ ...ISSUE, hierarchyLevel: 1 }, RESULT);
  const bulk = calls.find((c) => c.path === '/rest/api/3/issue/bulk').body.issueUpdates;
  assert.equal(plan.created.length, 2);
  assert.ok(bulk.every(({ fields }) => ['10001', '10002'].includes(fields.issuetype.id)), 'a standard type, whatever its name in this language');
  assert.ok(bulk.every(({ fields }) => fields.parent.key === 'AI-7'));
  assert.equal(plan.childItems, true, 'the panel must not call them sub-tasks');

  // An English site: Task before Story. A level above the epic plans one level down as well.
  calls.length = 0;
  types = [{ id: '1', name: 'Initiative', hierarchyLevel: 2 }, { id: '2', name: 'Epic', hierarchyLevel: 1 }, { id: '3', name: 'Story', hierarchyLevel: 0 }, { id: '4', name: 'Task', hierarchyLevel: 0 }];
  await createPlan({ ...ISSUE, hierarchyLevel: 1 }, RESULT);
  await createPlan({ ...ISSUE, hierarchyLevel: 2 }, RESULT);
  const used = calls.filter((c) => c.path === '/rest/api/3/issue/bulk').map((c) => c.body.issueUpdates[0].fields.issuetype.id);
  assert.deepEqual(used, ['4', '2']);
});

test('a story or task still gets sub-tasks', async () => {
  types = [{ id: '10002', name: 'Task', hierarchyLevel: 0 }, { id: '10003', name: 'Subtask', hierarchyLevel: -1, subtask: true }];
  const plan = await createPlan({ ...ISSUE, hierarchyLevel: 0 }, RESULT);
  assert.equal(calls.find((c) => c.path === '/rest/api/3/issue/bulk').body.issueUpdates[0].fields.issuetype.id, '10003');
  assert.equal(plan.childItems, false);
});
