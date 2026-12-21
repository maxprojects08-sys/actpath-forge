// The guided tour: only on the app's own sample work items, one step per item, quiet everywhere else.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const stored = new Map();
const reads = [];
const store = {
  get: async (key) => { reads.push(key); return stored.get(key); },
  set: async (key, value) => { stored.set(key, value); },
};
mock.module('@forge/kvs', { namedExports: { kvs: store } });
class FakeResolver {
  constructor() { this.defs = {}; }
  define(name, fn) { this.defs[name] = fn; }
  getDefinitions() { return this.defs; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { tourState, dismissTour, restartTour } = await import('../src/tour.js');
const { SAMPLE } = await import('../src/sample.js');
const { SAMPLE_GUIDE, SAMPLE_PLAN, TOUR_STEPS, nextSample, sampleCounts, sampleRows, issueUrl } = await import('../src/frontend/components/sampleGuide.js');
const { resolver } = await import('../src/index.js');
const { GuidedTour } = await importBundled('src/frontend/components/GuidedTour.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const INDEX = 'judge-sample:v1:index';
const roles = Object.keys(SAMPLE);
const items = Object.fromEntries(roles.map((role, i) => [role, { id: String(10001 + i), key: `AI-${i + 1}` }]));
const keys = Object.fromEntries(roles.map((role) => [role, items[role].key]));
const seed = (fields = items) => { stored.clear(); reads.length = 0; stored.set(INDEX, { projects: { AI: { at: 1, items: fields } } }); };

test('only a sample work item has a tour, and an ordinary one costs a single storage read', async () => {
  seed();
  assert.deepEqual(await tourState('first-user', '99999'), { ok: true, sample: null });
  assert.deepEqual(reads, [INDEX]);
  // A work item whose key or ID only looks similar is not a sample either.
  for (const id of [undefined, null, '', 'AI-1', '1000', '100011']) assert.equal((await tourState('first-user', id)).sample, null);
  assert.deepEqual(await tourState('first-user', items.task.id, '/jira/apps/a/e'), {
    ok: true, dismissed: false, registerUrl: '/jira/apps/a/e', sample: { role: 'task', projectKey: 'AI', keys },
  });
  stored.clear();
  assert.deepEqual(await tourState('first-user', items.task.id), { ok: true, sample: null });
});

test('closing the tour is remembered per account and installation, without the raw account ID', async () => {
  seed();
  assert.deepEqual(await dismissTour('first-user'), { ok: true });
  assert.equal((await tourState('first-user', items.epic.id)).dismissed, true);
  assert.equal((await tourState('second-user', items.epic.id)).dismissed, false);
  assert.ok([...stored.keys()].filter((key) => key !== INDEX).every((key) => /^tour:v1:[0-9a-f]{64}$/.test(key)));
  assert.deepEqual(await restartTour('first-user'), { ok: true });
  assert.equal((await tourState('first-user', items.epic.id)).dismissed, false);
});

test('missing identity never writes, and a storage failure never forces a tour', async () => {
  seed();
  const before = stored.size;
  for (const bad of [null, undefined, '', ' ']) {
    assert.deepEqual(await tourState(bad, items.epic.id), { ok: false });
    assert.deepEqual(await dismissTour(bad), { ok: false });
    assert.deepEqual(await restartTour(bad), { ok: false });
  }
  assert.equal(stored.size, before);
  const broken = { get: async () => { throw Error('unavailable'); }, set: async () => { throw Error('unavailable'); } };
  assert.deepEqual(await tourState('first-user', items.epic.id, null, broken), { ok: false });
  assert.deepEqual(await dismissTour('first-user', broken), { ok: false });
  assert.deepEqual(await restartTour('first-user', broken), { ok: false });
});

const localId = 'ari:cloud:ecosystem::extension/fd6b7919-80d6-43ce-a303-01f0496311c2/084fcad1-aabb-47a7-b1b0-4ac60fc8bc50/static/actpath-issue-panel';
const contextOf = (accountId, role) => ({ accountId, localId, extension: { issue: { id: items[role]?.id ?? '99999', key: items[role]?.key ?? 'OPS-7' } } });

test('the resolver takes the account and the work item from the trusted context, not from the payload', async () => {
  seed();
  const payload = { accountId: 'forged', issueId: items.epic.id, extension: { issue: { id: items.epic.id } } };
  assert.deepEqual(await resolver.tourState({ context: contextOf('actual', 'ordinary'), payload }), { ok: true, sample: null });
  const state = await resolver.tourState({ context: contextOf('actual', 'task'), payload });
  assert.equal(state.sample.role, 'task');
  assert.equal(state.registerUrl, '/jira/apps/fd6b7919-80d6-43ce-a303-01f0496311c2/084fcad1-aabb-47a7-b1b0-4ac60fc8bc50');
  assert.deepEqual(await resolver.dismissTour({ context: contextOf('actual', 'task'), payload }), { ok: true });
  assert.equal((await tourState('actual', items.epic.id)).dismissed, true);
  assert.equal((await tourState('forged', items.epic.id)).dismissed, false);
  assert.deepEqual(await resolver.restartTour({ context: contextOf('actual', 'task'), payload }), { ok: true });
  assert.equal((await tourState('actual', items.epic.id)).dismissed, false);
});

test('the guide names every sample with its real title, and the tour stops only at samples and the register', () => {
  assert.deepEqual(new Set(SAMPLE_GUIDE.map(({ role }) => role)), new Set(roles));
  for (const { role, title, shows, waiting } of SAMPLE_GUIDE) {
    assert.equal(title, SAMPLE[role].summary);
    assert.ok(shows.length <= 65, `${role}: one line in the table`);
    // A sample without a saved verdict must say so before anyone opens it.
    assert.equal(Boolean(waiting), !SAMPLE[role].save, role);
  }
  assert.deepEqual(TOUR_STEPS.map(({ role }) => role), ['epic', 'workplaceEmotion', 'task', 'loanScoring', 'story', 'register']);
  for (const step of TOUR_STEPS) assert.ok(step.title && step.todo && step.why, `${step.role} says what to do and why`);
});

test('the next sample is the first one until the user checks one, then the one that still waits, then none', () => {
  const list = (saved) => roles.map((role) => ({ role, key: keys[role], verdict: saved.includes(role) ? 'HIGH-RISK' : null }));
  const seeded = ['epic', 'loanScoring', 'modelProvider', 'spamFilter'];
  assert.equal(nextSample(list(seeded)).role, 'epic');
  assert.equal(nextSample(list([...seeded, 'workplaceEmotion'])).role, 'task');
  assert.equal(nextSample(list([...seeded, 'task'])).role, 'workplaceEmotion');
  assert.equal(nextSample(list([...seeded, 'workplaceEmotion', 'task'])).role, 'story');
  assert.equal(nextSample(list([...seeded, 'workplaceEmotion', 'task', 'story'])), null, 'the sample without AI is never a next step');
  assert.equal(nextSample([]), null);
  assert.deepEqual(sampleCounts(list(seeded)), { total: 8, checked: 4, waiting: 3 });
  assert.deepEqual(SAMPLE_PLAN, { total: 8, checked: roles.filter((role) => SAMPLE[role].save).length, waiting: 3 });
  assert.equal(sampleRows(list(seeded).slice(3)).length, 5, 'a set with missing samples still lists the rest');
  assert.equal(issueUrl('AI-12'), '/browse/AI-12');
  for (const bad of [null, '', 'javascript:alert(1)', 'AI-1/../x']) assert.equal(issueUrl(bad), null);
});

const textOf = (n) => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children);
async function render(invoke) {
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(GuidedTour, { invoke })); });
  const button = (label) => tree.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  const click = async (label) => { await act(async () => { await button(label).props.onClick(); }); };
  const links = () => tree.root.findAll((n) => n.type === 'LinkButton').map((n) => [textOf(n.children), n.props.href]);
  return { tree, click, links, text: () => textOf(tree.toJSON()) };
}
const panel = (role, accountId = 'judge') => render((key, payload) => resolver[key]({ context: contextOf(accountId, role), payload }));

test('each sample opens its own step, with what to do, why, and a link to the next one', async () => {
  seed();
  const expected = [
    ['epic', 1, 'Read the verdict', ['Next: Workplace emotion recognition', '/browse/AI-4']],
    ['workplaceEmotion', 2, 'Check a system nobody has checked', ['Next: Customer support chatbot', '/browse/AI-3']],
    ['task', 3, 'Answer one question', ['Next: Loan approval scoring', '/browse/AI-5']],
    ['loanScoring', 4, 'Turn the duties into work', ['Next: Train the scoring model for the new ranking service', '/browse/AI-2']],
  ];
  for (const [role, number, title, link] of expected) {
    const view = await panel(role);
    assert.match(view.text(), new RegExp(`Guided tour, step ${number} of 6.*${title}`));
    assert.deepEqual(view.links(), [link]);
    await act(async () => view.tree.unmount());
  }
  const last = await panel('story');
  assert.match(last.text(), /step 5 of 6.*See what linked work adds.*Teamwork Graph.*says so when it could not read it/);
  await last.click('Next: the AI Act register');
  assert.match(last.text(), /step 6 of 6.*See every system in one place.*Export evidence \(CSV\)/);
  assert.deepEqual(last.links(), [['Open the AI Act register', '/jira/apps/fd6b7919-80d6-43ce-a303-01f0496311c2/084fcad1-aabb-47a7-b1b0-4ac60fc8bc50']]);
  await last.click('Finish');
  assert.doesNotMatch(last.text(), /Guided tour, step/);
  await act(async () => last.tree.unmount());
  // Closed on one sample means closed on all of them, until the user asks for it again.
  const closed = await panel('epic');
  assert.equal(closed.text(), 'Show the guided tour');
  await closed.click('Show the guided tour');
  assert.match(closed.text(), /step 1 of 6/);
  await act(async () => closed.tree.unmount());
  const again = await panel('task');
  assert.match(again.text(), /step 3 of 6/);
  await again.click('End tour');
  assert.equal(again.text(), 'Show the guided tour');
  assert.equal((await tourState('judge', items.epic.id)).dismissed, true);
});

test('an ordinary work item shows nothing at all, and a sample outside the tour says what it is for', async () => {
  seed();
  const ordinary = await panel('ordinary');
  assert.equal(ordinary.tree.toJSON(), null);
  const spam = await panel('spamFilter');
  assert.match(spam.text(), /Sample work item.*A low-risk result, and what is still left to do/);
  assert.deepEqual(spam.links(), [['Start the guided tour', '/browse/AI-1']]);
});

test('a missing next sample is named instead of linked', async () => {
  seed({ epic: items.epic });
  const view = await panel('epic');
  assert.deepEqual(view.links(), []);
  assert.match(view.text(), /Next: open the sample work item "Workplace emotion recognition"/);
});

test('a failing backend never opens a tour, and closing it works even when it cannot be stored', async () => {
  const failed = await render(async () => { throw Error('storage unavailable'); });
  assert.equal(failed.tree.toJSON(), null);
  const flaky = await render(async (key) => {
    if (key !== 'tourState') throw Error('storage unavailable');
    return { ok: true, dismissed: false, sample: { role: 'epic', projectKey: 'AI', keys } };
  });
  await flaky.click('End tour');
  assert.doesNotMatch(flaky.text(), /Guided tour, step/);
  assert.match(flaky.text(), /could not remember this, so the tour may open again/);
  await flaky.click('Show the guided tour');
  assert.match(flaky.text(), /step 1 of 6/);
});
