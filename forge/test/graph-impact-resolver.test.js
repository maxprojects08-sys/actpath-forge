// The graphImpact resolver: which text it compares, with which answers, how many calls it makes, and what it does when
// Jira, the kept text or the engine fail. The real engine is in graph-impact.live.test.js.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { route } from './support/forge-api-mock.js';

let jira;
const user = { requestJira: async (path, init) => jira(String(path), init) };
mock.module('@forge/api', { defaultExport: { asUser: () => user, asApp: () => user }, namedExports: { route, fetch: async () => { throw new Error('no network in this test'); } } });
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined, set: async () => {} } } });

const { ActPathError, buildRequest, userInputs } = await import('../src/actpath.js');
const { refusePlanItem } = await import('../src/plan.js');
const { defineGraphImpactResolvers } = await import('../src/graphimpact/resolvers.js');
const { workItemTypes } = await import('../src/graphimpact/nodes.js');
const { describeWithContext } = await import('../src/twg/context.js');

const answer = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const context = { accountId: 'user-1', cloudId: 'cloud-1', extension: { issue: { key: 'PLAT-2' } } };
const issue = { key: 'PLAT-2', id: '10002', summary: 'Train the model', text: 'Train the model', labels: [], parentKey: 'PLAT-1' };
const linked = { sources: [
  { id: 'relatedWorkItems', label: 'Related work items', status: 'ok', items: [
    { ref: 'PLAT-1', url: null, text: 'Hiring assistant — We build an AI that ranks job applicants.' }, { ref: 'PLAT-3', url: null, text: 'Feature store' }] },
  { id: 'comments', label: 'Comments', status: 'ok', items: [{ ref: 'ari:cloud:jira:x:issue-comment/10002/77', url: null, text: 'HR decides.' }] },
] };
const ROLE = { id: 'role', question: 'Who builds it?', options: [
  { value: 'provider', label: 'We build it', facts: { role: 'provider' } }, { value: 'gpai', label: 'We provide the model', facts: { role: 'provider', provides_gpai_model: true } },
  { value: 'deployer', label: 'We use it', facts: { role: 'deployer' } }] };
/** A pretend engine: hiring is high-risk, and the role must be known. */
const engine = ({ description, role }) => {
  const hiring = /hiring/i.test(description);
  const known = role ?? (/we build/i.test(description) ? 'provider' : null);
  if (!known) return { status: 'needs_input', verdict: null, duty_count: 0, system: { role: null, annex_iii_points: [], understood: [] }, question: ROLE };
  return { status: 'classified', verdict: { label: hiring ? 'HIGH-RISK' : 'MINIMAL', plain_label: hiring ? 'High-risk' : 'Minimal', triggers: hiring ? [{ phrase: 'hiring', provision: 'Annex III point 4(a)' }] : [] },
    duty_count: hiring ? 20 : 1, duty_ids: hiring ? ['a', 'b'] : ['a'], question: null,
    system: { role: known, annex_iii_points: hiring ? [{ point_code: '4(a)' }] : [], understood: [{ phrase: 'we build', fact: 'You build the AI, or have it built, under your name' }] } };
};

function setup({ read = issue, classify = async (request) => engine(request), text, types } = {}) {
  const seen = { classified: [], jira: [], gathered: [] };
  jira = async (path, init) => {
    seen.jira.push({ path, body: init?.body ? JSON.parse(init.body) : null });
    return types ? types() : answer({ issues: [{ key: 'PLAT-1', fields: { issuetype: { name: 'Epic' } } }, { key: 'PLAT-3', fields: { issuetype: { name: 'Story' }, parent: { key: 'PLAT-2' } } }] });
  };
  let handler;
  defineGraphImpactResolvers({ define: (key, fn) => { assert.equal(key, 'graphImpact'); handler = fn; } }, {
    buildRequest, userInputs, refusePlanItem,
    classify: async (request) => { seen.classified.push(request); return classify(request); },
    readIssue: async (key) => { seen.read = key; if (read instanceof Error) throw read; return read; },
    panelIssueText: async (item, who, payload) => {
      seen.gathered.push(payload.graphSnapshot);
      if (text instanceof Error) throw text;
      const { description, used } = describeWithContext(item.text, linked);
      return { description, graphContext: { used } };
    },
    panelFailure: (error) => ({ ok: false, code: error.code ?? 'unknown', error: error.message }),
  });
  return { seen, run: (payload = { graphSnapshot: 'token' }, where = context) => handler({ payload, context: where }) };
}

test('it compares the kept text, names every linked item and says what the epic did', async () => {
  const { seen, run } = setup();
  const reply = await run();
  assert.equal(reply.ok, true, reply.error);
  assert.deepEqual([seen.read, seen.gathered], ['PLAT-2', ['token']]);
  assert.deepEqual([reply.issueKey, reply.linked, reply.change, reply.story], ['PLAT-2', 3, 'verdict', 'one']);
  assert.deepEqual([reply.alone.question.id, reply.all.verdict.label, reply.all.basis], ['role', 'HIGH-RISK', ['Annex III point 4(a)']]);
  assert.deepEqual([reply.answered.verdict.label, reply.answered.same, reply.answered.option], ['MINIMAL', false, 'We build it'],
    'the option is the one that says only this, not the one that also provides a general-purpose model');
  assert.equal(reply.rest.effect, null, 'the two items without matched words were tested as one group');
  assert.deepEqual([...reply.items, ...reply.rest.items].map(({ kind, key, type, relation, title, url }) => [kind, key, type, relation, title, url]), [
    ['workItem', 'PLAT-1', 'Epic', 'parent', 'Hiring assistant', '/browse/PLAT-1'],
    ['workItem', 'PLAT-3', 'Story', 'child', 'Feature store', '/browse/PLAT-3'],
    ['comment', undefined, undefined, undefined, 'HR decides.', '/browse/PLAT-2?focusedCommentId=77'],
  ]);
  const [epic] = reply.items;
  const [story] = reply.rest.items;
  assert.deepEqual(epic.words, [{ phrase: 'hiring', provision: 'Annex III point 4(a)' }, { phrase: 'we build', fact: 'You build the AI, or have it built, under your name' }]);
  assert.equal(epic.without.status, 'needs_input');
  assert.deepEqual([story.words, story.quote, story.without], [[], null, undefined]);
  // The text of an item without effect never leaves the server beyond its title.
  assert.doesNotMatch(JSON.stringify(reply), /line|Related work items/);
  assert.deepEqual([seen.classified.length, reply.checks], [5, 5]);
});

test('every check carries the answers the person gave in the panel', async () => {
  const { seen, run } = setup();
  const reply = await run({ graphSnapshot: 'token', role: 'provider', answers: { human_final_decision: true }, title: 'ignored', description: 'ignored' });
  assert.equal(reply.ok, true, reply.error);
  assert.ok(seen.classified.every((request) => request.role === 'provider' && request.answers.human_final_decision === true && !request.title));
  assert.ok(seen.classified.every(({ description }) => description.startsWith('Train the model')));
  assert.equal(reply.alone.verdict.label, 'MINIMAL');
  assert.equal(reply.answered, null, 'with the role known there is no open question to answer');
});

test('each text gets the answer the panel would give it: a text without AI is not sent to the engine', async () => {
  const quiet = { ...issue, summary: 'Sort the list', text: 'Sort the list' };
  const { seen, run } = setup({ read: quiet });
  const reply = await run();
  assert.deepEqual([reply.alone.status, reply.all.verdict.label, reply.change, reply.story], ['no_ai', 'HIGH-RISK', 'verdict', 'one']);
  assert.equal(reply.answered, null);
  assert.deepEqual(reply.items[0].without.status, 'no_ai', 'neither of the other two items mentions AI');
  assert.deepEqual(reply.items[0].words.map(({ phrase }) => phrase), ['hiring', 'we build']);
  assert.ok(seen.classified.length === 2 && seen.classified.every(({ description }) => /Hiring assistant/.test(description)), 'with all of them, and with only the epic');

  // "Check anyway" in the panel: the full text says that no AI is used, and there is a verdict on it all the same.
  const forced = setup({ read: { ...quiet, text: 'Sort the list. No AI is used.' } });
  const other = await forced.run();
  assert.equal(other.alone.status, 'needs_input');
  assert.ok(forced.seen.classified.some(({ description }) => description === 'Sort the list. No AI is used.'));
});

test('the same outcome ends after two checks, without asking Jira for anything', async () => {
  const { seen, run } = setup({ classify: async () => engine({ description: 'hiring', role: 'provider' }) });
  const reply = await run();
  assert.deepEqual([reply.ok, reply.change, reply.story, reply.linked, reply.items, reply.checks], [true, null, 'same', 3, [], 2]);
  assert.equal(seen.classified.length, 2);
  assert.equal(seen.jira.length, 0);
});

test('without the kept text nothing is read, so the graph is never asked again', async () => {
  const { seen, run } = setup();
  assert.equal((await run({})).code, 'context_expired');
  assert.equal((await run(undefined, { ...context, extension: {} })).ok, false);
  assert.deepEqual([seen.read, seen.gathered, seen.classified], [undefined, [], []]);
});

test('an expired text, a sub-task of the plan and an unreadable work item are refused before any check', async () => {
  for (const [options, code] of [
    [{ text: new ActPathError('expired', 409, 'context_expired') }, 'context_expired'],
    [{ read: { ...issue, labels: ['actpath-plan'] } }, 'plan_item'],
    [{ read: new ActPathError('no access', 404) }, 'not_found'],
  ]) {
    const { seen, run } = setup(options);
    assert.equal((await run()).code, code);
    assert.equal(seen.classified.length, 0);
  }
});

test('the engine failing on one side ends the comparison; failing on one item does not', async () => {
  const down = setup({ classify: async () => { throw new ActPathError('busy', 429); } });
  assert.equal((await down.run()).ok, false);
  const one = setup({ classify: async (request) => {
    if (/Feature store/.test(request.description) && !/Hiring/.test(request.description)) throw new ActPathError('busy', 429);
    return engine(request);
  } });
  const reply = await one.run();
  assert.equal(reply.ok, true);
  // The epic with nothing else reached the verdict, so it is the cause. What the others do is not known.
  assert.deepEqual([reply.story, reply.items[0].effect, reply.items[0].without], ['one', { level: 'verdict', needed: false, enough: true }, null]);
  assert.equal(reply.rest.effect, undefined);
});

test('when Jira does not say what a linked work item is, the parent is called a parent', async () => {
  for (const types of [() => answer({}, 400), () => { throw new Error('offline'); }, () => answer({ issues: [] })]) {
    const reply = await setup({ types }).run();
    assert.equal(reply.ok, true);
    assert.deepEqual([reply.items[0], reply.rest.items[0]].map(({ type, relation }) => [type, relation]), [[null, 'parent'], [null, 'linked']]);
  }
});

test('types are asked once for real keys only, and a slow Jira does not hold the comparison', async () => {
  const calls = [];
  const request = async (path, init) => { calls.push([String(path), JSON.parse(init.body)]); return answer({ issues: [] }); };
  await workItemTypes(['PLAT-1', 'x) OR project = SECRET', 'PLAT-3'], { request });
  assert.deepEqual(calls.map(([path, body]) => [path, body.jql, body.fields]), [['/rest/api/3/search/jql', 'key in (PLAT-1, PLAT-3)', ['issuetype', 'parent']]]);
  assert.deepEqual(await workItemTypes([], { request }), {});
  assert.equal(calls.length, 1);
  assert.deepEqual(await workItemTypes(['PLAT-1'], { request: () => new Promise(() => {}), timeoutMs: 5 }), {});
});

test('a link that is not a web address is not offered', async () => {
  const { nodeOf } = await import('../src/graphimpact/nodes.js');
  const node = (url) => nodeOf({ id: 'goals-0', source: 'goals', ref: 'Hire faster', url, text: 'Hire faster — Soon.', effect: null }, { issue, types: {}, all: engine({ description: 'hiring', role: 'provider' }) });
  assert.equal(node('https://home.atlassian.com/goal/1').url, 'https://home.atlassian.com/goal/1');
  assert.equal(node('javascript:alert(1)').url, null);
  assert.equal(node(null).url, null);
});
