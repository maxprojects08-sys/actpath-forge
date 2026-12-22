// The Teamwork Graph actions and panel resolvers end to end, against a fake Jira, a fake Teamwork Graph, a fake
// connector SDK and a fake ActPath API. Covers the fallback plan: whatever Teamwork Graph does (401, empty results,
// partial GraphQL errors, hanging), the work item is still classified, and publishing only happens when it should.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const CLOUD = '780ea2eb-1f8f-4ef9-85c7-17c399d97850';
const SITE = 'https://demo.atlassian.net';
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body ?? null) });
const edges = (...nodes) => ({ edges: nodes.map((node) => ({ node })), pageInfo: { hasNextPage: false, endCursor: null } });

let state;
beforeEach(() => {
  state = {
    calls: [],
    graph: {},                 // root field -> data | { http } | Error | 'hang'
    security: null,
    admin: true,
    kv: {},
    setObjects: (req) => ({ success: true, results: { accepted: req.objects.map(() => ({})) } }),
    classifyBodies: [],
    writes: [],
  };
});

const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');

async function requestJira(path, init = {}) {
  state.calls.push(`jira ${path.split('?')[0]}`);
  if (path.startsWith('/rest/api/3/search/jql')) return reply(200, { issues: [] });
  if (init.method && init.method !== 'GET') { state.writes.push({ path, method: init.method, body: JSON.parse(init.body) }); return reply(200, { id: '1' }); }
  if (state.demo && path.startsWith('/rest/api/3/issue/PLAT-33511?fields=summary')) {
    return reply(200, { key: demo.story.key, id: '33511', fields: { summary: demo.story.summary, description: adf(demo.story.description), labels: [], project: { key: 'PLAT' }, parent: { key: demo.epic.key } } });
  }
  if (state.demo && path.startsWith('/rest/api/3/issue/PLAT-33511?fields=security')) return reply(200, { id: '33511', key: demo.story.key, fields: { security: null } });
  if (path.startsWith('/rest/api/3/issue/PLAT-11?fields=summary')) {
    return reply(200, { key: 'PLAT-11', fields: { summary: 'Train the scoring model', description: adf('Train the scoring model for the ranking service.'), labels: [], project: { key: 'PLAT' } } });
  }
  if (path.startsWith('/rest/api/3/issue/PLAT-11?fields=security')) return reply(200, { id: '10011', key: 'PLAT-11', fields: { security: state.security } });
  if (path.startsWith('/rest/api/3/serverInfo')) return reply(200, { baseUrl: SITE });
  if (path.startsWith('/rest/api/3/mypermissions')) return reply(200, { permissions: { ADMINISTER_PROJECTS: { havePermission: state.admin } } });
  return reply(404, { errorMessages: ['not found'] });
}

async function requestTeamworkGraph(query, variables) {
  const field = Object.keys(state.graph).find((f) => query.includes(`${f}(`));
  state.calls.push(`twg ${field ?? 'unknown'}`);
  state.twgIds = [...(state.twgIds ?? []), variables?.id];
  const answer = field ? state.graph[field] : state.graph.__default;
  if (answer === 'hang') return new Promise(() => {});
  if (answer instanceof Error) throw answer;
  if (answer?.http) return reply(answer.http, { message: 'Unauthorized' });
  if (answer?.graphqlError) return reply(200, { data: { [field]: null }, errors: [{ message: answer.graphqlError }] });
  if (answer === undefined) return reply(200, { data: { [field ?? 'x']: edges() } });
  return reply(200, { data: { [field]: answer } });
}

const classified = {
  status: 'classified',
  system: { role: 'provider', annex_iii_points: [{ point_code: '4(a)' }], understood: [] },
  verdict: { label: 'HIGH-RISK', plain_label: 'High-risk AI system', why: 'Annex III 4(a).', legal_basis: [], verified: true },
  duties: [{ id: 'x', title: 'Risk management', summary: 's', article: 'Article 9', applies_from: '2027-12-02', in_force: false, verified: true }],
  duty_count: 1, next_deadline: null, candidate_uses: [], citations: [],
  provenance: { graph_version: 'v', as_of: '2026-12-14', verified_claims: 2, total_claims: 2 },
  disclaimer: 'Legal information, not legal advice.',
};

mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira, requestTeamworkGraph }), asApp: () => ({ requestJira }) },
  namedExports: {
    route,
    fetch: async (url, init) => {
      state.calls.push(`actpath ${new URL(url).pathname}`);
      const body = init?.body ? JSON.parse(init.body) : undefined;
      if (url.endsWith('/api/forge/classify')) {
        state.classifyBodies.push(body);
        if (state.realBackend) return fetch(String(url).replace('https://actpath-forge-api.vercel.app', process.env.ACTPATH_LIVE_URL), init);
        if (state.roleQuestion && !body.role) return reply(200, { ...classified, status: 'needs_input', verdict: null, duties: [], question: { id: 'role', question: 'Do you build it?', options: [] } });
        const hasContext = /Context from Teamwork Graph/.test(body.description);
        return reply(200, hasContext ? classified : { ...classified, status: 'needs_input', verdict: null, duties: [], question: { id: 'role', question: 'Do you build it?', options: [] } });
      }
      return reply(200, { ok: true });
    },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async (k) => state.kv[k], set: async (k, v) => { state.kv[k] = v; } } } });
mock.module('@forge/teamwork-graph', {
  namedExports: {
    graph: {
      setObjects: async (req) => { state.calls.push(`connector setObjects ${req.connectionId}`); state.lastObjects = req.objects; return state.setObjects(req); },
      deleteObjectsByExternalId: async (req) => { state.calls.push(`connector delete ${req.externalIds[0]}`); return { success: true }; },
    },
  },
});

class FakeResolver {
  constructor() { this.defs = {}; }
  define(name, fn) { this.defs[name] = fn; }
  getDefinitions() { return this.defs; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const twg = await import('../src/twg/index.js');
const core = await import('../src/index.js');
const payload = { issueKey: 'PLAT-11', context: { cloudId: CLOUD, siteUrl: SITE } };

const richGraph = () => ({
  jiraWorkItemHierarchy: edges({ __typename: 'JiraWorkItem', key: 'PLAT-10', summary: 'Hiring assistant', description: 'We build an AI that ranks job applicants.' }),
  jiraWorkItemComments: edges({ __typename: 'JiraWorkItemComment', id: 'c1', content: 'HR makes the final decision on every candidate.' }),
  jiraWorkItemGoals: edges(),
  jiraWorkItemDevelopmentArtifacts: edges(),
});

test('graph context reaches ActPath and the agent is told what was used', async () => {
  state.graph = richGraph();
  const out = await twg.classifyJiraIssueWithContext(payload);
  assert.equal(out.status, 'classified');
  assert.equal(out.teamworkGraph.summary, 'Used 1 related work item and 1 comment from Teamwork Graph.');
  const sent = state.classifyBodies[0].description;
  assert.match(sent, /^Train the scoring model/);
  assert.match(sent, /Related work items: Hiring assistant — We build an AI that ranks job applicants\./);
  assert.match(sent, /Comments: HR makes the final decision/);
  assert.deepEqual(out.teamworkGraph.sources.map((s) => [s.id, s.status]), [['relatedWorkItems', 'ok'], ['comments', 'ok'], ['goals', 'empty'], ['pullRequests', 'empty']]);
});

test('the check with context asks for every duty, so the agent can count them by date', async () => {
  state.graph = richGraph();
  await twg.classifyJiraIssueWithContext(payload);
  assert.ok(state.classifyBodies.length);
  assert.ok(state.classifyBodies.every((body) => body.all_duties === true));
});

test('the site URL comes from the Forge context, so no serverInfo call is needed', async () => {
  state.graph = richGraph();
  await twg.classifyJiraIssueWithContext(payload);
  assert.ok(!state.calls.includes('jira /rest/api/3/serverInfo'));
  assert.deepEqual([...new Set(state.twgIds)], [`ari:cloud:jira:${CLOUD}:issue/10011`]);
});

test('fallback: Teamwork Graph answers 401 everywhere, the work item is still classified on its own text', async () => {
  state.graph = { jiraWorkItemHierarchy: { http: 401 }, jiraWorkItemComments: { http: 401 }, jiraWorkItemGoals: { http: 401 }, jiraWorkItemDevelopmentArtifacts: { http: 401 } };
  const out = await twg.classifyJiraIssueWithContext(payload);
  assert.equal(out.status, 'needs_input', 'no context, so ActPath asks its question instead of guessing');
  assert.doesNotMatch(state.classifyBodies[0].description, /Context from Teamwork Graph/);
  assert.equal(out.teamworkGraph.summary, 'Teamwork Graph could not be read, so only the work item itself was screened.');
  assert.ok(out.teamworkGraph.sources.every((s) => s.status === 'error' && /HTTP 401/.test(s.error)));
});

test('fallback: empty results (a scope not granted) are reported as empty, not as errors', async () => {
  state.graph = { jiraWorkItemHierarchy: edges(), jiraWorkItemComments: edges(), jiraWorkItemGoals: edges(), jiraWorkItemDevelopmentArtifacts: edges() };
  const out = await twg.classifyJiraIssueWithContext(payload);
  assert.ok(out.teamworkGraph.sources.every((s) => s.status === 'empty'));
  assert.match(out.teamworkGraph.summary, /No extra context/);
});

test('fallback: one GraphQL error and one thrown error do not stop the other sources', async () => {
  state.graph = richGraph();
  state.graph.jiraWorkItemGoals = { graphqlError: 'Field "jiraWorkItemGoals" changed in Preview' };
  state.graph.jiraWorkItemDevelopmentArtifacts = new Error('socket hang up');
  const out = await twg.classifyJiraIssueWithContext(payload);
  assert.equal(out.status, 'classified');
  const byId = Object.fromEntries(out.teamworkGraph.sources.map((s) => [s.id, s]));
  assert.equal(byId.goals.status, 'error');
  assert.match(byId.goals.error, /changed in Preview/);
  assert.equal(byId.pullRequests.status, 'error');
  assert.equal(byId.comments.status, 'ok');
  assert.equal(out.teamworkGraph.summary, 'Used 1 related work item and 1 comment from Teamwork Graph. Could not be read: goals, linked pull requests.');
});

test('fallback: a hanging Teamwork Graph query is cut off and the classification still answers', { timeout: 15000 }, async () => {
  state.graph = richGraph();
  state.graph.jiraWorkItemGoals = 'hang';
  const started = Date.now();
  const out = await twg.classifyJiraIssueWithContext(payload);
  assert.ok(Date.now() - started < 10000, 'answered within the context deadline (one retry included)');
  assert.equal(out.status, 'classified');
  const goals = out.teamworkGraph.sources.find((s) => s.id === 'goals');
  assert.equal(goals.status, 'error');
  assert.match(goals.error, /did not answer/);
});

test('fallback: without a cloud id the graph is skipped and the work item is classified anyway', async () => {
  state.graph = richGraph();
  const out = await twg.classifyJiraIssueWithContext({ issueKey: 'PLAT-11', context: { siteUrl: SITE } });
  assert.equal(out.status, 'needs_input');
  assert.match(out.teamworkGraph.summary, /could not be read/);
  assert.ok(!state.calls.some((c) => c.startsWith('twg ')));
});

test('an MCP client or full-page chat sends no payload.context: the site comes from the Forge invocation context', async () => {
  for (const context of [
    { installContext: `ari:cloud:jira::site/${CLOUD}`, principal: { accountId: 'someone' } },
    { installContext: 'ari:cloud:confluence::site/other', installation: { ari: {}, contexts: [{ cloudId: CLOUD }] } },
  ]) {
    state.graph = richGraph();
    state.twgIds = [];
    const out = await twg.classifyJiraIssueWithContext({ issueKey: 'PLAT-11' }, context);
    assert.equal(out.status, 'classified');
    assert.equal(out.teamworkGraph.summary, 'Used 1 related work item and 1 comment from Teamwork Graph.');
    assert.deepEqual([...new Set(state.twgIds)], [`ari:cloud:jira:${CLOUD}:issue/10011`]);
  }
});

test('save, plan, what-if and checklist screen the same text as the check the user just saw', async () => {
  state.graph = richGraph();
  const seen = await twg.classifyJiraIssueWithContext(payload);
  assert.equal(seen.verdict.label, 'HIGH-RISK');
  const screened = state.classifyBodies.at(-1).description;
  // On the bare story this backend asks a question instead, so each of these fails if the context is left out.
  for (const [name, input, status] of [
    ['createCompliancePlan', {}, 'plan_preview'], ['compareWhatIf', { change: '{"role":"deployer"}' }, 'compared'],
    ['exportObligationsChecklist', {}, 'exported'], ['saveClassificationToIssue', {}, 'saved'],
  ]) {
    state.classifyBodies = [];
    const out = await core[name]({ ...payload, ...input });
    assert.equal(out.status, status, name);
    assert.ok(state.classifyBodies.every((body) => body.description === screened), name);
    assert.equal(out.teamworkGraph.summary, seen.teamworkGraph.summary, name);
    assert.doesNotMatch(JSON.stringify(out), /HR makes the final decision/, `${name} does not repeat the linked text`);
  }
  const saved = state.writes.find((w) => /actpath-classification$/.test(w.path)).body;
  assert.equal(saved.riskLabel, 'HIGH-RISK', 'the verdict the user saw is the one on the work item');

  // An explicit description wins: no work item and no graph is read.
  state.calls = [];
  await core.compareWhatIf({ ...payload, description: 'A chatbot that answers parking questions.', change: '{"role":"deployer"}' });
  assert.ok(!state.calls.some((c) => c.startsWith('jira') || c.startsWith('twg')));
});

test('follow-ups still work on the work item alone when Teamwork Graph is down', async () => {
  state.graph = { __default: { http: 401 } };
  const out = await core.saveClassificationToIssue(payload);
  assert.equal(out.status, 'needs_input');
  assert.deepEqual(state.writes, []);
});

test('publishing: classified with context and written to every connection, as a project admin', async () => {
  state.graph = richGraph();
  state.kv['twg-connections'] = ['conn-1'];
  const out = await twg.publishFindingToGraph(payload);
  assert.equal(out.teamworkGraph.publication.published, true);
  assert.ok(state.calls.includes('connector setObjects conn-1'));
  const doc = state.lastObjects[0];
  assert.equal(doc.url, `${SITE}/browse/PLAT-11`);
  assert.deepEqual(doc.associations.set[0].values, ['PLAT-11']);
  assert.doesNotMatch(JSON.stringify(doc), /Train the scoring model/, 'the work item text never goes into the site-wide finding');
});

test('publishing: refused for someone who is not a project admin, before anything is classified', async () => {
  state.graph = richGraph();
  state.admin = false;
  state.kv['twg-connections'] = ['conn-1'];
  const out = await twg.publishFindingToGraph(payload);
  assert.equal(out.status, 'error');
  assert.match(out.error, /project admin/);
  assert.ok(!state.calls.some((c) => c.startsWith('connector') || c.startsWith('actpath')));
});

test('publishing: refused for a work item under an issue security level', async () => {
  state.graph = richGraph();
  state.security = { id: '10000', name: 'Board only' };
  state.kv['twg-connections'] = ['conn-1'];
  const out = await twg.publishFindingToGraph(payload);
  assert.equal(out.status, 'error');
  assert.match(out.error, /issue security level/);
  assert.ok(!state.calls.some((c) => c.startsWith('connector')));
});

test('publishing: no connector connected yet is a clear, non-fatal answer', async () => {
  state.graph = richGraph();
  const out = await twg.publishFindingToGraph(payload);
  assert.equal(out.status, 'classified');
  assert.equal(out.teamworkGraph.publication.reason, 'not_connected');
});

test('publishing: an open question means nothing is published', async () => {
  state.graph = { jiraWorkItemHierarchy: { http: 401 } };
  state.kv['twg-connections'] = ['conn-1'];
  const out = await twg.publishFindingToGraph(payload);
  assert.equal(out.status, 'needs_input');
  assert.equal(out.teamworkGraph.publication, null);
  assert.ok(!state.calls.some((c) => c.startsWith('connector')));
});

test('panel resolvers take the work item from the panel context, and withdraw needs admin rights', async () => {
  state.graph = richGraph();
  state.kv['twg-connections'] = ['conn-1'];
  const context = { cloudId: CLOUD, siteUrl: SITE, extension: { issue: { key: 'PLAT-11' } } };
  const ctx = await twg.panelGraphContext({ context });
  assert.equal(ctx.status, 'ok');
  assert.match(ctx.summary, /1 related work item and 1 comment/);
  const pub = await twg.panelPublishFinding({ context, answers: {} });
  assert.equal(pub.status, 'ok');
  assert.equal(pub.publication.published, true);
  const gone = await twg.panelWithdrawFinding({ context });
  assert.equal(gone.withdrawn, true);
  assert.ok(state.calls.includes('connector delete actpath-eu-ai-act-PLAT-11'));
  state.admin = false;
  const refused = await twg.panelWithdrawFinding({ context });
  assert.equal(refused.status, 'error');
});

test('panel check with context: verdict from the graph-enriched text, never the context itself', async () => {
  state.graph = richGraph();
  const context = { cloudId: CLOUD, siteUrl: SITE, extension: { issue: { key: 'PLAT-11' } } };
  const out = await twg.panelClassifyWithGraph({ context, answers: { role: 'provider' } });
  assert.equal(out.status, 'ok');
  assert.equal(out.label, 'HIGH-RISK');
  assert.equal(out.dutyCount, 1);
  assert.match(out.summary, /1 related work item and 1 comment/);
  assert.ok(!JSON.stringify(out).includes('HR makes the final decision'), 'context text is not sent back to the panel');

  state.graph = { jiraWorkItemHierarchy: edges(), jiraWorkItemComments: edges(), jiraWorkItemGoals: edges(), jiraWorkItemDevelopmentArtifacts: edges() };
  const open = await twg.panelClassifyWithGraph({ context });
  assert.equal(open.status, 'needs_input');
  assert.equal(open.question, 'Do you build it?');

  const none = await twg.panelClassifyWithGraph({ context: { cloudId: CLOUD } });
  assert.equal(none.status, 'error');
});

test('connector connection events are stored for later publishing', async () => {
  await twg.onConnectionChange({ action: 'CREATED', connectionId: 'conn-9' });
  assert.deepEqual(state.kv['twg-connections'], ['conn-9']);
  await twg.onConnectionChange({ action: 'DELETED', connectionId: 'conn-9' });
  assert.deepEqual(state.kv['twg-connections'], []);
});

test('the main panel check and its save use the Teamwork Graph context, so the headline verdict has it', async () => {
  state.graph = richGraph();
  const context = { cloudId: CLOUD, siteUrl: SITE, extension: { issue: { key: 'PLAT-11' } } };
  const out = await core.resolver.classifyIssue({ payload: { role: 'provider' }, context });
  assert.equal(out.ok, true);
  assert.equal(out.result.verdict.label, 'HIGH-RISK');
  assert.equal(out.graph.summary, 'Used 1 related work item and 1 comment from Teamwork Graph.');
  assert.equal(out.graph.used, 2);
  // The panel's graph strip reuses what this check read: summary, sources by status, and refs, never the text.
  assert.equal(out.graph.context.status, 'ok');
  assert.equal(out.graph.context.summary, out.graph.summary);
  assert.deepEqual(out.graph.context.used.map((u) => u.id), ['relatedWorkItems', 'comments']);
  assert.ok(out.graph.context.sources.every((s) => Object.keys(s).sort().join() === 'id,label,status'));
  assert.match(state.classifyBodies.at(-1).description, /Context from Teamwork Graph/);

  // Graph down: the work item's own text is still checked, and the panel is told nothing was used.
  state.graph = { __default: { http: 401 } };
  const alone = await core.resolver.classifyIssue({ payload: {}, context });
  assert.equal(alone.ok, true);
  assert.equal(alone.graph.used, 0);
  assert.doesNotMatch(state.classifyBodies.at(-1).description, /Context from Teamwork Graph/);
});

const demo = JSON.parse((await import('node:fs')).readFileSync(new URL('./fixtures/twg-demo-context.json', import.meta.url), 'utf8'));
const { panelIssueText } = await import('../src/twg/panel-context.js');

test('snapshot rejects cross-user/site/issue, edited or expired context without another graph read', async () => {
  const who = { accountId: 'account-a', cloudId: CLOUD, siteUrl: SITE };
  const issue = { key: demo.story.key, text: demo.story.description, parentKey: demo.epic.key, id: '33511' };
  const enriched = { description: 'Exact linked text', graphContext: { sources: [], used: [], summary: 'none' } };
  let reads = 0;
  let clock = 0;
  let ttl;
  const options = {
    gather: async () => { reads++; return enriched; },
    now: () => clock,
    store: { get: async (k) => state.kv[k], set: async (k, v, opts) => { state.kv[k] = v; ttl = opts.ttl; } },
  };
  const first = await panelIssueText(issue, who, {}, options);
  assert.equal(ttl.value, 10);
  assert.equal(ttl.unit, 'MINUTES');
  const payload = { graphSnapshot: first.graphSnapshot };
  assert.deepEqual(await panelIssueText(issue, who, payload, options), first);
  for (const [changedIssue, changedOwner] of [
    [issue, { ...who, accountId: 'account-b' }],
    [issue, { ...who, cloudId: 'another-site' }],
    [{ ...issue, key: 'PLAT-33512' }, who],
    [{ ...issue, text: 'edited' }, who],
    [{ ...issue, parentKey: 'PLAT-33509' }, who],
  ]) {
    await assert.rejects(panelIssueText(changedIssue, changedOwner, payload, options), { code: 'context_expired' });
  }
  await assert.rejects(panelIssueText(issue, who, { graphSnapshot: 'forged' }, options), { code: 'context_expired' });
  clock = 10 * 60_000;
  await assert.rejects(panelIssueText(issue, who, payload, options), { code: 'context_expired' });
  assert.equal(reads, 1);
});

test('a fresh check keeps retrieved linked text if snapshot storage fails; an existing unavailable token requires recheck', async () => {
  const who = { accountId: 'account-a', cloudId: CLOUD, siteUrl: SITE };
  const issue = { key: demo.story.key, text: demo.story.description, parentKey: demo.epic.key, id: '33511' };
  const enriched = { description: 'Exact linked text despite storage failure', graphContext: { sources: [], used: [], summary: 'none' } };
  let reads = 0;
  let writes = 0;
  const options = {
    gather: async () => { reads++; return enriched; },
    store: {
      get: async () => { throw new Error('Storage unavailable'); },
      set: async () => { writes++; throw new Error('Storage unavailable'); },
    },
  };
  const fresh = await panelIssueText(issue, who, {}, options);
  assert.deepEqual(fresh, enriched);
  assert.equal(fresh.graphSnapshot, undefined);
  assert.equal(reads, 1);
  assert.equal(writes, 1);
  await assert.rejects(panelIssueText(issue, who, { graphSnapshot: '00000000-0000-0000-0000-000000000000' }, options),
    { code: 'context_expired', status: 409 });
  assert.equal(reads, 1, 'never silently replace existing context');
  assert.equal(writes, 1);
});

test('demo role answer reuses exact graph text when the epic and page drop on the next read', async () => {
  const original = process.env.TWG_QUERY_KEY_LINKED_PAGES;
  process.env.TWG_QUERY_KEY_LINKED_PAGES = 'fixture-query-key';
  try {
    state.demo = true;
    state.realBackend = Boolean(process.env.ACTPATH_LIVE_URL);
    state.roleQuestion = true;
    state.graph = {
      jiraWorkItemHierarchy: edges({ __typename: 'JiraWorkItem', key: demo.epic.key, summary: demo.epic.summary, description: demo.epic.roleUnspecifiedDescription }),
      jiraWorkItemComments: edges({ __typename: 'JiraWorkItemComment', id: 'c1', content: demo.comment }),
      jiraWorkItemGoals: edges(),
      jiraWorkItemDevelopmentArtifacts: edges(),
      customQuery: { edges: [{ node: { columns: [{ value: { __typename: 'CypherQueryResultNode', data: { __typename: 'ConfluencePage', id: demo.page.id, title: demo.page.title } } }] } }] },
    };
    const context = { cloudId: CLOUD, siteUrl: SITE, accountId: 'fixture-user', extension: { issue: { key: demo.story.key } } };
    const first = await core.resolver.classifyIssue({ payload: {}, context });
    assert.equal(first.ok, true);
    assert.equal(first.result.status, 'needs_input');
    assert.equal(first.result.question.id, 'role');
    assert.ok(first.graph.snapshot);
    const initialRequest = state.classifyBodies.at(-1);
    assert.match(initialRequest.description, /Hiring assistant.*ranks job applicants/);
    assert.match(initialRequest.description, /Candidate ranking model spec/);
    const graphReads = state.calls.filter((c) => c.startsWith('twg')).length;

    state.graph.jiraWorkItemHierarchy = { http: 503 };
    state.graph.customQuery = { http: 503 };
    const answer = await core.resolver.classifyIssue({ payload: { role: 'provider', graphSnapshot: first.graph.snapshot }, context });
    assert.equal(answer.ok, true);
    assert.equal(answer.result.verdict.label, 'HIGH-RISK');
    assert.equal(answer.result.system.role, 'provider');
    assert.deepEqual(answer.graph, first.graph);
    assert.deepEqual(state.classifyBodies.at(-1), { ...initialRequest, role: 'provider' });
    assert.equal(state.calls.filter((c) => c.startsWith('twg')).length, graphReads, 'role answer makes no graph requests');

    // Explicit recheck does read the graph; show the two failed sources instead of silently claiming full context.
    const recheck = await core.resolver.classifyIssue({ payload: { role: 'provider', fresh: true }, context });
    assert.equal(recheck.ok, true);
    assert.notEqual(recheck.graph.snapshot, first.graph.snapshot);
    assert.deepEqual(recheck.graph.context.sources.filter((s) => s.status === 'error').map((s) => s.id), ['relatedWorkItems', 'linkedConfluencePages']);
    assert.ok(state.calls.filter((c) => c.startsWith('twg')).length > graphReads);
  } finally {
    if (original === undefined) delete process.env.TWG_QUERY_KEY_LINKED_PAGES;
    else process.env.TWG_QUERY_KEY_LINKED_PAGES = original;
  }
});
