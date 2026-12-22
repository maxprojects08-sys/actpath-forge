// The Jira and Confluence readers/writers and the Rovo/MCP action handlers, against a fake Forge API.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
let jiraRoutes = {};
let confluenceRoutes = {};
let fetchReply = null;

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});

function dispatch(table, product) {
  return async (path, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ product, method, path, body: init.body ? JSON.parse(init.body) : undefined });
    const handler = table[`${method} ${path.split('?')[0]}`];
    if (!handler) return reply(404, { errorMessages: ['not found'] });
    return handler(init.body ? JSON.parse(init.body) : undefined);
  };
}

const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
const asUser = () => ({ requestJira: dispatch(jiraRoutes, 'jira'), requestConfluence: dispatch(confluenceRoutes, 'confluence') });

mock.module('@forge/api', {
  defaultExport: { asUser, asApp: asUser },
  namedExports: {
    route,
    fetch: async (url, init) => {
      calls.push({ product: 'actpath', method: init.method, path: url, body: init.body ? JSON.parse(init.body) : undefined });
      return fetchReply(url, init.body ? JSON.parse(init.body) : undefined);
    },
  },
});

// The real @forge/resolver is CommonJS; the Forge bundler unwraps its default export, Node does not.
class FakeResolver {
  constructor() { this.defs = {}; }
  define(name, fn) { this.defs[name] = fn; }
  getDefinitions() { return this.defs; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { readIssue, readSavedResult, saveResult, listClassified } = await import('../src/jira.js');
const { readPage } = await import('../src/confluence.js');
const handlers = await import('../src/index.js');

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const ISSUE = { key: 'AI-7', fields: { summary: 'CV ranker', description: adf('We use a vendor AI that ranks job applicants.'), labels: ['team-x', 'aiact-minimal'], project: { key: 'AI' } } };

const classified = (label = 'HIGH-RISK', role = 'deployer') => ({
  status: 'classified',
  system: { title: 'CV ranker', role, annex_iii_points: [{ point_code: '4(a)' }], understood: [] },
  verdict: { label, plain_label: 'p', why: 'w', legal_basis: [], verified: true },
  duties: [{ id: 'ai_literacy', title: 'Literacy', summary: 's', article: 'Article 4(1)', eurlex_url: 'https://eur-lex.europa.eu/a', applies_from: '2025-02-02', in_force: true, verified: true }],
  duty_count: 1,
  duty_ids: ['ai_literacy'],
  next_deadline: { date: '2027-12-02', days: 353, duty_count: 6 },
  candidate_uses: [],
  citations: [{ article: 'Article 4(1)', eurlex_url: 'https://eur-lex.europa.eu/a' }],
  provenance: { graph_version: 'g', as_of: '2026-12-14', verified_claims: 2, total_claims: 2 },
  disclaimer: 'Legal information, not legal advice.',
});

beforeEach(() => {
  calls.length = 0;
  jiraRoutes = { 'GET /rest/api/3/issue/AI-7': () => reply(200, ISSUE) };
  confluenceRoutes = {};
  fetchReply = () => reply(200, classified());
});

// ---- jira.js ------------------------------------------------------------------------------------------

test('readIssue returns summary, flattened description and labels', async () => {
  const issue = await readIssue(' ai-7 ');
  assert.equal(issue.key, 'AI-7');
  assert.equal(issue.text, 'CV ranker\n\nWe use a vendor AI that ranks job applicants.');
  assert.deepEqual(issue.labels, ['team-x', 'aiact-minimal']);
  assert.equal(issue.projectKey, 'AI');
  assert.equal(issue.hierarchyLevel, null, 'the level is unknown when Jira does not send it');
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, { ...ISSUE, fields: { ...ISSUE.fields, issuetype: { name: 'Epic', hierarchyLevel: 1, subtask: false } } });
  assert.equal((await readIssue('AI-7')).hierarchyLevel, 1, 'the plan needs it: an epic cannot have sub-tasks');
  jiraRoutes['GET /rest/api/3/issue/AI-7'] = () => reply(200, { ...ISSUE, fields: { ...ISSUE.fields, subtasks: [{ id: '8', key: 'AI-8', fields: { summary: 'AI Act: Keep logs (Article 26(6))' } }] } });
  assert.deepEqual((await readIssue('AI-7')).subtasks, [{ key: 'AI-8', summary: 'AI Act: Keep logs (Article 26(6))' }], 'the plan needs them: the search is a few seconds behind');
});

test('readIssue rejects bad keys before calling Jira and explains 404 and 403', async () => {
  await assert.rejects(readIssue('drop table'), /not a Jira work item key/);
  assert.equal(calls.length, 0);
  await assert.rejects(readIssue('AI-8'), /not found, or you do not have permission/);
  jiraRoutes['GET /rest/api/3/issue/AI-9'] = () => reply(403, {});
  await assert.rejects(readIssue('AI-9'), /do not have permission/);
});

test('readSavedResult returns null when nothing is saved', async () => {
  assert.equal(await readSavedResult('AI-7'), null);
  jiraRoutes['GET /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, { value: { riskLabel: 'HIGH-RISK' } });
  assert.deepEqual(await readSavedResult('AI-7'), { riskLabel: 'HIGH-RISK' });
});

test('saveResult writes the property, swaps the aiact label and comments', async () => {
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, {});
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(204);
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '10001' });
  const issue = await readIssue('AI-7');
  calls.length = 0;
  const saved = await saveResult(issue, classified(), { role: 'deployer' });
  assert.deepEqual(saved, { issueKey: 'AI-7', label: 'aiact-high-risk', property: saved.property, commentId: '10001', decision: null });
  const [review, property, labels, comment] = calls;
  assert.match(review.path, /properties\/actpath-review$/);
  assert.equal(property.body.riskLabel, 'HIGH-RISK');
  assert.equal(property.body.nextDeadline, '2027-12-02');
  assert.deepEqual(property.body.datedDuties, [
    { id: 'ai_literacy', title: classified().duties[0].title, article: 'Article 4(1)', date: '2025-02-02', source: 'https://eur-lex.europa.eu/a' },
  ]);
  assert.equal(property.body.dateDetailsComplete, true);
  assert.deepEqual(labels.body, { update: { labels: [{ remove: 'aiact-minimal' }, { add: 'aiact-high-risk' }] } });
  assert.equal(comment.body.body.type, 'doc');
});

test('Rovo gives an actionable answer if Jira denies access or the classifier fails', async () => {
  jiraRoutes['GET /rest/api/3/issue/AI-8'] = () => reply(403, {});
  const denied = await handlers.classifyJiraIssue({ issueKey: 'AI-8' });
  assert.equal(denied.status, 'error');
  assert.match(denied.error, /admin for access/);
  assert.doesNotMatch(denied.error, /HTTP|403/);
  fetchReply = () => reply(503, { error: { message: 'Unexpected\n    at internal' } });
  const unavailable = await handlers.classifyAiSystem({ description: 'We use AI to schedule deliveries for our warehouse.' });
  assert.equal(unavailable.status, 'error');
  assert.match(unavailable.error, /Try again/);
  assert.doesNotMatch(unavailable.error, /HTTP|503|at internal/);
});

test('a label or comment Jira refuses does not make a saved result look unsaved', async () => {
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, {});
  const context = { accountId: 'me', extension: { issue: { key: 'AI-7' } } };
  // A project whose edit screen has no Labels field answers 400, and somebody may edit but not comment.
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(400, { errors: { labels: "Field 'labels' cannot be set. It is not on the appropriate screen, or unknown." } });
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '10001' });
  const noLabel = await handlers.resolver.saveIssue({ payload: {}, context });
  assert.equal(noLabel.ok, true, noLabel.error);
  assert.equal(noLabel.saved.label, null, 'the panel names only what was written');
  assert.equal(noLabel.saved.commentId, '10001', 'the comment is still written');
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(204);
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(403, {});
  const noComment = await handlers.resolver.saveIssue({ payload: {}, context });
  assert.equal(noComment.ok, true, noComment.error);
  assert.deepEqual([noComment.saved.label, noComment.saved.commentId], ['aiact-high-risk', null]);
  // The result itself is what must not fail silently.
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(403, {});
  const refused = await handlers.resolver.saveIssue({ payload: {}, context });
  assert.deepEqual([refused.ok, refused.code], [false, 'forbidden']);
});

test('saveResult accepts the empty body Jira sends when an issue property is created', async () => {
  // Live Jira answers PUT .../properties/... with 201 and no body; parsing it as JSON failed every first save.
  const empty = (status) => ({ ok: true, status, text: async () => '', json: async () => { throw new SyntaxError('Unexpected end of JSON input'); } });
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => empty(201);
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => ({ ok: true, status: 201, text: async () => '{"id":"77"}' });
  const saved = await saveResult({ key: 'AI-7', labels: ['aiact-high-risk'] }, classified(), {});
  assert.equal(saved.commentId, '77');
});

test('saveResult skips the label update when the label is already right', async () => {
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, {});
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '1' });
  await saveResult({ key: 'AI-7', labels: ['aiact-high-risk'] }, classified(), {});
  // GET: the review record, so the searchable review state (aiActReview) is right after a re-save.
  assert.deepEqual(calls.map((c) => c.method), ['GET', 'PUT', 'POST']);
  assert.equal(calls[1].body.reviewState, 'needed');
});

test('saveResult refuses an unanswered classification', async () => {
  await assert.rejects(saveResult({ key: 'AI-7', labels: [] }, { status: 'needs_input' }, {}), /Answer the open question/);
  assert.equal(calls.length, 0);
});

test('listClassified builds safe JQL and counts by risk', async () => {
  jiraRoutes['POST /rest/api/3/search/jql'] = () => reply(200, { issues: [
    { key: 'AI-1', fields: { summary: 'a', status: { name: 'To Do' } }, properties: { 'actpath-classification': { riskLabel: 'HIGH-RISK', nextDeadline: '2027-12-02' } } },
    { key: 'AI-2', fields: { summary: 'b', status: { name: 'Done' } }, properties: { 'actpath-classification': { riskLabel: 'HIGH-RISK' } } },
    { key: 'AI-3', fields: { summary: 'c' }, properties: {} },
  ] });
  const out = await listClassified({ projectKey: 'ai', riskLabel: 'high-risk' });
  assert.equal(out.jql, 'aiActRisk IS NOT EMPTY AND project = "AI" AND aiActRisk = "HIGH-RISK" ORDER BY aiActNextDeadline ASC, updated DESC');
  assert.deepEqual(out.counts, { 'HIGH-RISK': 2, unknown: 1 });
  assert.equal(out.issues[0].nextDeadline, '2027-12-02');
  assert.deepEqual(calls[0].body.properties, ['actpath-classification', 'actpath-review']);
  await assert.rejects(listClassified({ projectKey: 'AI" OR 1=1' }), /not a Jira project key/);
  await assert.rejects(listClassified({ riskLabel: 'SCARY' }), /riskLabel must be one of/);
});

// ---- confluence.js ------------------------------------------------------------------------------------

test('readPage returns title and storage body as text', async () => {
  confluenceRoutes['GET /wiki/api/v2/pages/42'] = () => reply(200, { title: 'Chatbot', spaceId: '9', body: { storage: { value: '<p>Answers customers</p>' } } });
  const page = await readPage('42');
  assert.equal(page.text, 'Chatbot\n\nAnswers customers');
  assert.equal(calls[0].path, '/wiki/api/v2/pages/42?body-format=storage');
  await assert.rejects(readPage('../admin'), /not a Confluence page ID/);
  await assert.rejects(readPage('43'), /not found/);
});

// ---- index.js action handlers ---------------------------------------------------------------------------

test('classifyJiraIssue uses the work item in context and returns the agent shape', async () => {
  const out = await handlers.classifyJiraIssue({ context: { jira: { issueKey: 'AI-7' } } });
  assert.equal(out.status, 'classified');
  assert.equal(out.source.issueKey, 'AI-7');
  assert.equal(out.verdict.label, 'HIGH-RISK');
  const post = calls.find((c) => c.product === 'actpath');
  assert.equal(post.path, 'https://actpath-forge-api.vercel.app/api/forge/classify');
  assert.match(post.body.description, /ranks job applicants/);
});

test('handlers return an error object instead of throwing', async () => {
  assert.deepEqual(await handlers.classifyJiraIssue({}), { status: 'error', error: 'Which work item? Give a key such as AI-12, or open the work item first.' });
  fetchReply = () => reply(422, { error: { message: 'description too long' } });
  const out = await handlers.classifyAiSystem({ description: 'x' });
  assert.equal(out.status, 'error');
  assert.match(out.error, /description too long/);
});

test('classifyConfluencePage reads the page in context', async () => {
  confluenceRoutes['GET /wiki/api/v2/pages/42'] = () => reply(200, { title: 'Chatbot', body: { storage: { value: '<p>Answers customers</p>' } } });
  const out = await handlers.classifyConfluencePage({ context: { confluence: { contentId: '42' } } });
  assert.equal(out.source.pageId, '42');
});

test('saveClassificationToIssue returns the label and JQL after saving', async () => {
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, {});
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(204);
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '5' });
  const out = await handlers.saveClassificationToIssue({ issueKey: 'AI-7' });
  assert.equal(out.status, 'saved');
  assert.equal(out.label, 'aiact-high-risk');
  assert.equal(out.searchWithJql, 'aiActRisk = "HIGH-RISK"');
});

test('an agent save records who asked for it, so that person cannot also be the independent reviewer', async () => {
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => reply(200, {});
  jiraRoutes['PUT /rest/api/3/issue/AI-7'] = () => reply(204);
  jiraRoutes['POST /rest/api/3/issue/AI-7/comment'] = () => reply(201, { id: '5' });
  await handlers.saveClassificationToIssue({ issueKey: 'AI-7', savedBy: 'someone-else' }, { principal: { accountId: 'rovo-user' } });
  const property = () => calls.filter((c) => c.method === 'PUT' && /actpath-classification$/.test(c.path));
  assert.equal(property().at(-1).body.savedBy, 'rovo-user', 'from the platform, never from the model');
  const dated = await handlers.saveClassificationToIssue({ issueKey: 'AI-7', asOf: '2030-01-01' });
  assert.match(dated.error, /what-if date check cannot be saved/);
  assert.equal(property().length, 1);
});

test('no agent action treats a sub-task of the compliance plan as an AI system', async () => {
  jiraRoutes['GET /rest/api/3/issue/AI-8'] = () => reply(200, { key: 'AI-8', id: '10008', fields: { summary: 'Keep logs of the AI system', description: adf('Article 26(6).'), labels: ['actpath-plan'], parent: { key: 'AI-7' }, issuetype: { subtask: true } } });
  jiraRoutes['GET /rest/api/3/mypermissions'] = () => reply(200, { permissions: { ADMINISTER_PROJECTS: { havePermission: true } } });
  const issueKey = 'AI-8';
  for (const [name, payload] of [['classifyJiraIssue', {}], ['classifyJiraIssueWithContext', {}], ['saveClassificationToIssue', {}], ['publishFindingToGraph', {}],
    ['createCompliancePlan', {}], ['exportObligationsChecklist', {}], ['compareWhatIf', { change: '{"role":"provider"}' }]]) {
    const out = await handlers[name]({ issueKey, ...payload });
    assert.equal(out.status, 'error', name);
    assert.match(out.error, /part of the ActPath compliance plan for AI-7/, name);
  }
  assert.equal(calls.filter((c) => c.method !== 'GET').length, 0, 'nothing was classified or written');
});

test('the plan action says when Jira set no due dates or refused a duty, so the agent does not promise them', async () => {
  const second = { ...classified().duties[0], id: 'human_oversight', title: 'Oversight', article: 'Article 26(2)', applies_from: '2027-12-02' };
  fetchReply = () => reply(200, { ...classified(), duties: [...classified().duties, second], duty_count: 2 });
  jiraRoutes['POST /rest/api/3/search/jql'] = () => reply(200, { issues: [] });
  jiraRoutes['GET /rest/api/3/issue/createmeta/AI/issuetypes'] = () => reply(200, { issueTypes: [{ id: '3', name: 'Sub-task', subtask: true }] });
  const refusal = (field, failedElementNumber) => ({ status: 400, elementErrors: { errors: { [field]: 'No.' } }, failedElementNumber });
  const replies = [() => reply(400, { issues: [], errors: [refusal('duedate', 0), refusal('duedate', 1)] }), () => reply(201, { issues: [{ key: 'AI-9' }], errors: [refusal('summary', 0)] })];
  jiraRoutes['POST /rest/api/3/issue/bulk'] = (body) => (replies.shift() ?? (() => reply(201, { issues: body.issueUpdates.map((_, i) => ({ key: `AI-${20 + i}` })), errors: [] })))();
  const out = await handlers.createCompliancePlan({ issueKey: 'AI-7', confirm: true });
  assert.equal(out.status, 'plan_created');
  assert.deepEqual(out.created.map(({ key, dutyId }) => [key, dutyId]), [['AI-9', 'human_oversight']], 'the key belongs to the duty Jira accepted');
  assert.match(out.dueDateNote, /without due dates/);
  assert.match(out.refusedNote, /1 of 2/);
  const fine = await handlers.createCompliancePlan({ issueKey: 'AI-7', confirm: true });
  assert.equal(fine.status, 'plan_created');
  assert.ok(!('dueDateNote' in fine) && !('refusedNote' in fine));
});

test('saveClassificationToIssue asks the open question instead of saving', async () => {
  fetchReply = () => reply(200, { status: 'needs_input', system: {}, question: { id: 'role', question: 'Who built it?', options: [] }, candidate_uses: [], disclaimer: 'd' });
  const out = await handlers.saveClassificationToIssue({ issueKey: 'AI-7' });
  assert.equal(out.status, 'needs_input');
  assert.equal(calls.filter((c) => c.method === 'PUT').length, 0);
});

test('compareWhatIf runs both scenarios through the classify endpoint', async () => {
  fetchReply = (_, body) => reply(200, body.role === 'provider' ? { ...classified('HIGH-RISK', 'provider'), duty_count: 3, duty_ids: ['ai_literacy', 'risk_management', 'technical_documentation'] } : classified());
  const out = await handlers.compareWhatIf({ issueKey: 'AI-7', change: '{"role":"provider"}' });
  assert.equal(out.status, 'compared');
  assert.deepEqual(out.dutiesAdded.map((d) => d.id), ['risk_management', 'technical_documentation']);
  assert.equal(calls.filter((c) => c.product === 'actpath').length, 2);
  assert.deepEqual(await handlers.compareWhatIf({ issueKey: 'AI-7' }), { status: 'error', error: 'Say what should change, for example {"profiles_natural_persons": true} or role=provider.' });
});

// ---- UI resolver ------------------------------------------------------------------------------------

test('Rovo gets every duty with its article, date and link: the service sends twelve unless it is asked for all', async () => {
  const duty = (n) => ({ ...classified().duties[0], id: `duty_${n}`, title: `Duty ${n}`, applies_from: '2027-12-02' });
  const count = { deployer: 9, provider: 20 };
  fetchReply = (url, body) => {
    const duties = Array.from({ length: count[body.role ?? 'provider'] }, (_, n) => duty(n));
    return reply(200, { ...classified('HIGH-RISK', body.role ?? 'provider'), duties: body.all_duties ? duties : duties.slice(0, 12), duty_ids: duties.map(({ id }) => id), duty_count: duties.length });
  };
  confluenceRoutes['GET /wiki/api/v2/pages/77'] = () => reply(200, { id: '77', title: 'Shortlisting', spaceId: '1', body: { storage: { value: '<p>We build an AI that ranks job applicants.</p>' } } });
  for (const answer of [
    await handlers.classifyAiSystem({ description: 'We build an AI that ranks job applicants.' }),
    await handlers.classifyJiraIssue({ issueKey: 'AI-7' }),
    await handlers.classifyConfluencePage({ pageId: '77' }),
  ]) assert.equal(answer.duties?.length, answer.dutyCount, JSON.stringify(answer).slice(0, 200));
  const compared = await handlers.compareWhatIf({ description: 'We use a vendor AI that ranks job applicants.', role: 'deployer', change: 'role=provider' });
  assert.equal(compared.dutiesAdded.length, 11);
  for (const { title, article, url, appliesFrom } of compared.dutiesAdded) assert.ok(article && url && appliesFrom, title);
});

test('resolver classifies the issue in the panel context and rejects other contexts', async () => {
  const defs = handlers.resolver;
  const ok = await defs.classifyIssue({ payload: { role: 'deployer' }, context: { extension: { issue: { key: 'AI-7' } } } });
  assert.equal(ok.ok, true);
  assert.equal(ok.request.role, 'deployer');
  const bad = await defs.classifyIssue({ payload: {}, context: { extension: {} } });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /Open a work item/);
});

// ---- Error codes: the panel tells a missing backend, a slow one, a broken one and a refused one apart ----------

test('ActPath API failures carry a code the panel can explain, and only transient ones are retried', async () => {
  const cases = [
    [() => reply(404, undefined), 'api_not_found', true, /service is unavailable/, 1],
    [() => reply(500, { error: { message: 'boom' } }), 'api_server', true, /could not finish/, 2],
    [() => reply(401, undefined), 'api_auth', false, /Ask your admin/, 1],
    [() => reply(429, undefined), 'api_server', true, /Try again/, 1],
    [() => reply(422, { error: { message: 'Describe the system in more words.' } }), 'api_rejected', false, /more words/, 1],
    [() => { throw new TypeError('fetch failed'); }, 'api_network', true, /could not reach/, 2],
    [() => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }, 'api_timeout', true, /took too long/, 2],
  ];
  for (const [answer, code, retryable, message, attempts] of cases) {
    calls.length = 0;
    fetchReply = answer;
    const out = await handlers.resolver.classifyIssue({ payload: {}, context: { extension: { issue: { key: 'AI-7' } } } });
    assert.equal(out.ok, false, code);
    assert.equal(out.code, code);
    assert.equal(out.retryable, retryable, code);
    assert.match(out.error, message);
    assert.doesNotMatch(out.error, /\bHTTP\b/);
    assert.equal(calls.filter((c) => c.product === 'actpath').length, attempts, `${code} attempts`);
  }
});

test('Jira and Confluence failures keep their own codes, separate from the ActPath API', async () => {
  const missing = await handlers.resolver.classifyIssue({ payload: {}, context: { extension: { issue: { key: 'AI-404' } } } });
  assert.deepEqual([missing.code, missing.retryable], ['not_found', false]);
  const noContext = await handlers.resolver.classifyIssue({ payload: {}, context: { extension: {} } });
  assert.equal(noContext.code, 'invalid_input');
  // The agent actions keep their plain { status, error } shape.
  assert.deepEqual(Object.keys(await handlers.classifyJiraIssue({})), ['status', 'error']);
});

test('an unexpected failure while saving says saving, not checking', async () => {
  jiraRoutes['PUT /rest/api/3/issue/AI-7/properties/actpath-classification'] = () => { throw new Error('boom'); };
  fetchReply = () => reply(200, classified());
  const out = await handlers.resolver.saveIssue({ payload: { role: 'deployer' }, context: { extension: { issue: { key: 'AI-7' } } } });
  assert.equal(out.ok, false);
  assert.match(out.error, /while saving/);
  assert.equal(out.code, 'unknown');
});

// ---- Screening: no verdict for an empty description or a ticket that is not about AI --------------------------

test('panel checks refuse an empty description and text that does not describe AI, unless the user forces it', async () => {
  fetchReply = () => reply(200, classified('MINIMAL'));
  const ctx = (key) => ({ extension: { issue: { key } } });
  jiraRoutes['GET /rest/api/3/issue/AI-20'] = () => reply(200, { key: 'AI-20', fields: { summary: 'New hiring tool', description: null, labels: [] } });
  const empty = await handlers.resolver.classifyIssue({ payload: {}, context: ctx('AI-20') });
  assert.deepEqual([empty.ok, empty.code, empty.retryable], [false, 'empty_input', false]);
  assert.match(empty.error, /no description/);

  jiraRoutes['GET /rest/api/3/issue/AI-21'] = () => reply(200, { key: 'AI-21', fields: { summary: 'Fix the login button colour', description: adf('The button on the settings page is the wrong shade of blue.'), labels: [] } });
  calls.length = 0;
  const notAi = await handlers.resolver.classifyIssue({ payload: {}, context: ctx('AI-21') });
  assert.deepEqual([notAi.ok, notAi.code], [false, 'no_ai_described']);
  assert.equal(calls.filter((c) => c.product === 'actpath').length, 0, 'nothing sent to ActPath');
  const forced = await handlers.resolver.classifyIssue({ payload: { force: true }, context: ctx('AI-21') });
  assert.equal(forced.ok, true);
  assert.deepEqual(forced.notices, []);
  jiraRoutes['GET /rest/api/3/issue/AI-23'] = () => reply(200, { key: 'AI-23', fields: { summary: 'CV sorter', description: adf('We build a tool that sorts incoming CVs by arrival date. No AI model is used; recruiters read every CV themselves.'), labels: [] } });
  calls.length = 0;
  const saysNoAi = await handlers.resolver.classifyIssue({ payload: {}, context: ctx('AI-23') });
  assert.deepEqual([saysNoAi.ok, saysNoAi.code], [false, 'no_ai_described']);
  assert.match(saysNoAi.error, /says "No AI model is used"/);
  assert.equal(calls.filter((c) => c.product === 'actpath').length, 0, 'nothing sent to ActPath');
  assert.equal((await handlers.resolver.classifyIssue({ payload: { force: true }, context: ctx('AI-23') })).ok, true);
});

test('non-English text is still checked, with a notice for the panel', async () => {
  fetchReply = () => reply(200, classified('PROHIBITED'));
  jiraRoutes['GET /rest/api/3/issue/AI-22'] = () => reply(200, { key: 'AI-22', fields: { summary: 'Monitor d\'emocions', description: adf('Volem una IA que reconeix les emocions dels treballadors amb la càmera durant la jornada per detectar estrès i avisar els caps d\'equip cada setmana.'), labels: [] } });
  const out = await handlers.resolver.classifyIssue({ payload: {}, context: { extension: { issue: { key: 'AI-22' } } } });
  assert.equal(out.ok, true);
  assert.deepEqual(out.notices, ['non_english']);
});

test('registerLinks reads the app and environment from the module localId', () => {
  const app = 'fd6b7919-80d6-43ce-a303-01f0496311c2';
  const env = '20d03d6a-b29e-4a2c-b486-6f3c2369ca39';
  assert.deepEqual(handlers.registerLinks(`ari:cloud:ecosystem::extension/${app}/${env}/static/actpath-register`), {
    jira: `/jira/apps/${app}/${env}`,
    confluence: `/wiki/apps/${app}/${env}/ai-act-register`,
  });
  assert.deepEqual(handlers.registerLinks(undefined), { jira: null, confluence: null });
});

test('a missing user consent is thrown on, so Atlassian can show its "Allow access" prompt', async () => {
  jiraRoutes['GET /rest/api/3/issue/AI-30'] = () => { const e = new Error('Authentication Required'); e.name = 'NEEDS_AUTHENTICATION_ERR'; e.status = 401; throw e; };
  await assert.rejects(handlers.resolver.classifyIssue({ payload: {}, context: { extension: { issue: { key: 'AI-30' } } } }), { name: 'NEEDS_AUTHENTICATION_ERR' });
});

test('every panel, register and settings call that reads Jira or Confluence lets the "Allow access" prompt through', async () => {
  const denied = () => { throw Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR', status: 401 }); };
  jiraRoutes = new Proxy({}, { get: () => denied });
  confluenceRoutes = new Proxy({}, { get: () => denied });
  const jira = { accountId: 'me', extension: { type: 'jira:issuePanel', issue: { key: 'AI-30', id: '30' } } };
  const page = { accountId: 'me', extension: { type: 'confluence:contentBylineItem', content: { id: '30' } } };
  const calls = [
    ...['issueState', 'classifyIssue', 'saveIssue', 'reviewState', 'markReviewed', 'planPreview', 'planCreate', 'planUpdateDates', 'verifyDecisions', 'incidentState', 'incidentSubmit',
      'graphContext', 'registerList', 'exportEvidence', 'sampleProjects', 'setupCheck'].map((key) => [key, jira]),
    ...['pageState', 'classifyPage', 'savePage', 'createDossier', 'createFria', 'verifyDecisions', 'registerList', 'exportEvidence'].map((key) => [key, page]),
  ];
  for (const [key, context] of calls) await assert.rejects(handlers.resolver[key]({ payload: {}, context }), { name: 'NEEDS_AUTHENTICATION_ERR' }, key);
});

test('every Rovo and MCP action throws a missing consent on too: a first-time user gets the prompt, not "try again"', async () => {
  const denied = () => { const e = new Error('Authentication Required'); e.name = 'NEEDS_AUTHENTICATION_ERR'; e.status = 401; throw e; };
  jiraRoutes['GET /rest/api/3/issue/AI-30'] = denied;
  jiraRoutes['GET /rest/api/3/mypermissions'] = denied;
  jiraRoutes['POST /rest/api/3/search/jql'] = denied;
  confluenceRoutes['GET /wiki/api/v2/pages/30'] = denied;
  const issueKey = 'AI-30';
  for (const [name, payload] of [
    ['classifyJiraIssue', { issueKey }], ['classifyConfluencePage', { pageId: '30' }], ['saveClassificationToIssue', { issueKey }],
    ['createCompliancePlan', { issueKey }], ['listClassifiedIssues', {}], ['exportObligationsChecklist', { issueKey }],
    ['compareWhatIf', { issueKey, change: '{"role":"provider"}' }], ['classifyJiraIssueWithContext', { issueKey }], ['publishFindingToGraph', { issueKey }],
  ]) await assert.rejects(handlers[name](payload), { name: 'NEEDS_AUTHENTICATION_ERR' }, name);
});
