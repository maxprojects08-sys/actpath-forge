// "What the Teamwork Graph changed" end to end: the real panel resolvers (classifyIssue, then graphImpact) on real
// texts against the real engine. Only Jira, Teamwork Graph and storage are doubles. Skipped unless ACTPATH_LIVE_URL is set:
//   uvicorn api.index:app --port 8765 &  ACTPATH_LIVE_URL=http://127.0.0.1:8765 node --test --experimental-test-module-mocks test/graph-impact.live.test.js
// The previews and component tests use the replies saved here (fixtures/graph-impact-replies.json). After a change in the
// engine or the resolver, write them again with ACTPATH_WRITE_FIXTURES=1 and look at the previews.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { route } from './support/forge-api-mock.js';

const live = process.env.ACTPATH_LIVE_URL;
const file = new URL('./fixtures/graph-impact-replies.json', import.meta.url);

let scenario;
let seen;
const store = new Map();
// The doubles come before any import from ../src: a module that loads earlier keeps the real @forge/api, and would
// send these texts to the deployed service instead of the engine under test.
mock.module('@forge/api', {
  defaultExport: { asUser: () => user, asApp: () => user },
  namedExports: {
    route,
    fetch: async (url, init) => {
      const at = Date.now();
      seen.running += 1;
      seen.peak = Math.max(seen.peak, seen.running);
      try { return await fetch(String(url).replace('https://actpath-forge-api.vercel.app', live), init); } finally {
        seen.running -= 1;
        seen.engine.push(Date.now() - at);
      }
    },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async (key) => store.get(key), set: async (key, value) => { store.set(key, value); } } } });
mock.module('@forge/resolver', { defaultExport: class { defs = {}; define(name, fn) { this.defs[name] = fn; } getDefinitions() { return this.defs; } } });
const { SAMPLE } = await import('../src/sample.js');
const { resolver } = await import('../src/index.js');

const story = { key: 'PLAT-33511', summary: SAMPLE.story.summary, description: SAMPLE.story.description, parent: 'PLAT-33510' };
// The same story as many teams write it: nobody says who builds the AI, so on its own the check has to ask.
const quiet = { ...story, description: 'Train the scoring model for the new ranking service. Expose it behind the ranking service API.' };
const epic = { key: 'PLAT-33510', type: 'Epic', summary: SAMPLE.epic.summary, description: SAMPLE.epic.description };
const comment = (id, content) => ({ id: `ari:cloud:jira:174ba076-a05a-4bf3-bb75-e06f0ad07dde:issue-comment/33511/${id}`, content });

/** Work items with their linked work, as Teamwork Graph would return it. */
const SCENARIOS = {
  // What a judge gets from "Start here": the sample story and its epic, nothing else.
  sample: { issue: story, linked: { workItems: [epic] } },
  // The story does not even mention AI, so the panel would have stopped there without its linked work.
  unseen: { issue: { key: 'PLAT-33525', summary: 'Sort the list on the team page', description: 'Show the highest first, with a link to each entry.', parent: 'PLAT-33510' }, linked: { workItems: [epic] } },
  // The epic does not say who builds the AI, so the panel asks first. This is the comparison after the answer.
  asked: { issue: quiet, answers: { role: 'provider' }, linked: { workItems: [{ ...epic, description: 'An AI ranks job applicants so recruiters see the strongest CVs first.' }] } },
  epic: {
    issue: quiet,
    linked: {
      workItems: [epic],
      comments: [comment(10231, 'The first training run finished last night, the numbers look stable.')],
      goals: [{ name: 'Launch the ranking service', description: 'Live for all teams before the summer.', url: 'https://home.atlassian.com/goal/PLAT-4' }],
      pages: [{ title: 'Ranking service runbook', webUrl: 'https://example.atlassian.net/wiki/spaces/PLAT/pages/3899393' }],
    },
  },
  // The use is in the work item itself. Only who builds the AI is not, and the epic says it.
  answers: {
    issue: { key: 'HR-30', summary: 'Rank job applicants', description: 'An AI ranks job applicants so recruiters see the strongest CVs first.', parent: 'HR-1' },
    linked: {
      workItems: [{ key: 'HR-1', type: 'Epic', summary: 'Recruiting suite', description: 'We build the ranking model in our own data team.' }],
      comments: [comment(10231, 'The first training run finished last night, the numbers look stable.')],
    },
  },
  comment: {
    issue: { key: 'SUP-41', summary: 'Call quality dashboard', description: 'We buy an AI tool that gives every customer call a quality score, so team leads can plan coaching.', parent: 'SUP-40' },
    linked: {
      workItems: [{ key: 'SUP-40', type: 'Epic', summary: 'Contact centre renewal', description: 'Move the contact centre to a new phone provider this year.' }],
      comments: [
        comment(10231, 'The vendor confirmed it also detects the emotions of our agents from their voice, to show who is stressed.'),
        comment(10240, 'Procurement needs the quote by Friday.'),
      ],
    },
  },
  together: {
    issue: quiet,
    linked: {
      workItems: [{ ...epic, description: 'An AI ranks job applicants so recruiters see the strongest CVs first.' }],
      comments: [comment(10231, 'We buy the ranking model from a vendor.')],
      goals: [{ name: 'Launch the ranking service', description: 'Live for all teams before the summer.', url: 'https://home.atlassian.com/goal/PLAT-4' }],
    },
  },
  any: {
    issue: { ...story, description: 'We build and train the scoring model for the new ranking service.' },
    linked: {
      workItems: [{ ...epic, description: 'An AI ranks job applicants so recruiters see the strongest CVs first.' }],
      comments: [comment(10231, 'The first training run finished last night, the numbers look stable.')],
      goals: [{ name: 'Hire faster in 2027', description: 'Recruiters see the best job applicants on the first day.', url: 'https://home.atlassian.com/goal/HR-2' }],
    },
  },
  same: {
    issue: { key: 'HR-13', summary: 'CV ranking for recruiters', description: 'We buy a tool from a vendor that reads CVs and ranks job applicants so recruiters see the best candidates first.', parent: 'HR-12' },
    linked: {
      workItems: [{ key: 'HR-12', type: 'Epic', summary: 'Recruiting tools 2027', description: 'Replace the spreadsheet recruiters use today.' }],
      comments: [comment(10231, 'The pilot starts in March.')],
    },
  },
  // Who builds the AI is said twice, so neither of the two is needed and the epic is not enough alone.
  shared: {
    issue: quiet,
    linked: {
      workItems: [{ ...epic, description: 'An AI ranks job applicants so recruiters see the strongest CVs first.' }],
      comments: [comment(10231, 'We build the model in our own team.'), comment(10232, 'Can we move the demo to Thursday?')],
      goals: [{ name: 'Launch the ranking service', description: 'We build and run it ourselves.', url: 'https://home.atlassian.com/goal/PLAT-4' }],
    },
  },
  many: {
    issue: quiet,
    linked: {
      workItems: [
        epic,
        { key: 'PLAT-33498', type: 'Story', summary: 'Set up the feature store', description: 'One place for the inputs of all models.' },
        { key: 'PLAT-33502', type: 'Task', summary: 'Rotate the service credentials', description: 'Every ninety days.' },
        { key: 'PLAT-33520', type: 'Bug', summary: 'Ranking service times out under load', description: 'Requests over two seconds are dropped.' },
      ],
      comments: [
        comment(10231, 'The first training run finished last night, the numbers look stable.'),
        comment(10232, 'Can we move the demo to Thursday?'),
        comment(10233, 'The load test needs a bigger machine.'),
      ],
      goals: [{ name: 'Launch the ranking service', description: 'Live for all teams before the summer.', url: 'https://home.atlassian.com/goal/PLAT-4' }],
      pages: [{ title: 'Ranking service runbook', webUrl: 'https://example.atlassian.net/wiki/spaces/PLAT/pages/3899393' }],
    },
  },
};

const edges = (nodes) => ({ edges: nodes.map((node) => ({ node })) });
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const answer = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

const user = {
  async requestJira(path) {
    seen.jira.push(path);
    const { issue, linked } = scenario;
    if (path.includes('/search/jql')) {
      return answer({ issues: linked.workItems.map(({ key, type }) => ({ key, fields: { issuetype: { name: type } } })) });
    }
    if (path.startsWith(`/rest/api/3/issue/${issue.key}?fields=summary`)) {
      return answer({ key: issue.key, id: '33511', fields: { summary: issue.summary, description: adf(issue.description), labels: [], parent: { key: issue.parent } } });
    }
    return answer({}, 404);
  },
  async requestTeamworkGraph(query) {
    seen.graph += 1;
    const { workItems = [], comments = [], goals = [], pages = [] } = scenario.linked;
    const data = {
      jiraWorkItemHierarchy: edges(workItems.map((item) => ({ __typename: 'JiraWorkItem', ...item }))),
      jiraWorkItemComments: edges(comments.map((item) => ({ __typename: 'JiraWorkItemComment', ...item }))),
      jiraWorkItemGoals: edges(goals.map((item) => ({ __typename: 'AtlassianGoal', ...item }))),
      jiraWorkItemDevelopmentArtifacts: edges([]),
      customQuery: edges(pages.map((page) => ({ columns: [{ value: { __typename: 'CypherQueryResultNode', data: { __typename: 'ConfluencePage', ...page } } }] }))),
    };
    const field = Object.keys(data).find((name) => query.includes(`${name}(`));
    return answer({ data: { [field]: data[field] } });
  },
};
async function runScenario(name, t) {
  scenario = SCENARIOS[name];
  store.clear();
  seen = { jira: [], graph: 0, engine: [], running: 0, peak: 0 };
  const context = { cloudId: '174ba076-a05a-4bf3-bb75-e06f0ad07dde', accountId: 'graph-impact', siteUrl: 'https://example.atlassian.net', extension: { issue: { key: scenario.issue.key } } };
  const checked = await resolver.classifyIssue({ payload: { ...scenario.answers }, context });
  assert.equal(checked.ok, true, JSON.stringify(checked).slice(0, 300));
  const graphReads = seen.graph;
  const started = Date.now();
  seen.engine = [];
  const reply = await resolver.graphImpact({ payload: { ...scenario.answers, graphSnapshot: checked.graph.snapshot }, context });
  t.diagnostic(`${name}: ${reply.checks} checks, ${seen.engine.length} engine calls, ${seen.peak} at once, ${Date.now() - started} ms`);
  assert.equal(reply.ok, true, JSON.stringify(reply).slice(0, 300));
  assert.equal(seen.graph, graphReads, 'the comparison reads no graph again');
  assert.ok(seen.engine.length <= 15 && seen.peak <= 6, `${seen.engine.length} engine calls, ${seen.peak} at once`);
  // The side "with its linked work" is the verdict that is on screen.
  assert.deepEqual([reply.all.verdict.label, reply.all.duty_count], [checked.result.verdict.label, checked.result.duty_count]);
  return reply;
}

const outcome = (side) => side && [side.status, side.verdict?.label ?? side.question?.id, side.system.annex_iii_points.map((point) => point.point_code).join(), side.system.role, side.duty_count];
const essence = (reply) => ({
  alone: outcome(reply.alone), all: outcome(reply.all), answered: outcome(reply.answered), change: reply.change, story: reply.story,
  complete: reply.complete, checks: reply.checks, rest: reply.rest && { effect: reply.rest.effect, titles: reply.rest.items.map((item) => item.title) },
  items: reply.items.map((item) => ({ kind: item.kind, key: item.key, effect: item.effect, words: item.words })),
});

const replies = {};
for (const name of Object.keys(SCENARIOS)) {
  test(`live: ${name}, the saved reply is what the engine answers`, { skip: !live }, async (t) => {
    process.env.TWG_QUERY_KEY_LINKED_PAGES = 'fixture-query-key';
    t.after(() => { delete process.env.TWG_QUERY_KEY_LINKED_PAGES; });
    replies[name] = await runScenario(name, t);
    if (process.env.ACTPATH_WRITE_FIXTURES) return;
    assert.deepEqual(essence(replies[name]), essence(JSON.parse(readFileSync(file))[name]));
  });
}

test('write the saved replies', { skip: !live || !process.env.ACTPATH_WRITE_FIXTURES }, () => {
  writeFileSync(file, `${JSON.stringify(replies, null, 1)}\n`);
});
