import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const stored = new Map();
const store = {
  get: async (key) => stored.get(key),
  set: async (key, value) => { stored.set(key, value); },
};
mock.module('@forge/kvs', { namedExports: { kvs: store } });
class FakeResolver {
  constructor() { this.defs = {}; }
  define(name, fn) { this.defs[name] = fn; }
  getDefinitions() { return this.defs; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { tourState, dismissTour, restartTour, saveTourStep } = await import('../src/tour.js');
const { resolver } = await import('../src/index.js');
const { GuidedTour } = await importBundled('src/frontend/components/GuidedTour.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test('tour dismissal and progress are installation-local, account-specific and contain no raw account ID', async () => {
  stored.clear();
  assert.deepEqual(await tourState('first-user'), { ok: true, dismissed: false, step: 0 });
  assert.deepEqual(await saveTourStep('first-user', 2), { ok: true });
  assert.deepEqual(await tourState('first-user'), { ok: true, dismissed: false, step: 2 });
  assert.deepEqual(await dismissTour('first-user'), { ok: true });
  // A delayed progress write cannot overwrite dismissal.
  await saveTourStep('first-user', 4);
  assert.deepEqual(await tourState('first-user'), { ok: true, dismissed: true });
  assert.deepEqual(await tourState('second-user'), { ok: true, dismissed: false, step: 0 });
  assert.ok([...stored.keys()].every((key) => /^tour:v1:[0-9a-f]{64}(:step)?$/.test(key)));
  assert.deepEqual([...stored.values()], [4, true]);
});

test('missing identity and invalid step never write, and storage failure never forces a tour', async () => {
  stored.clear();
  for (const bad of [null, undefined, '', ' ']) {
    assert.deepEqual(await tourState(bad), { ok: false });
    assert.deepEqual(await dismissTour(bad), { ok: false });
    assert.deepEqual(await restartTour(bad), { ok: false });
    assert.deepEqual(await saveTourStep(bad, 2), { ok: false });
  }
  for (const bad of [-1, 5, 1.5, '2', null, {}]) {
    assert.deepEqual(await saveTourStep('first-user', bad), { ok: false });
  }
  assert.equal(stored.size, 0);
  const broken = { get: async () => { throw Error('unavailable'); }, set: async () => { throw Error('unavailable'); } };
  assert.deepEqual(await tourState('first-user', broken), { ok: false });
  assert.deepEqual(await dismissTour('first-user', broken), { ok: false });
  assert.deepEqual(await restartTour('first-user', broken), { ok: false });
  assert.deepEqual(await saveTourStep('first-user', 2, broken), { ok: false });
});

test('resolver uses authenticated context, not a forged account in the payload', async () => {
  stored.clear();
  const context = { accountId: 'actual' };
  const payload = { accountId: 'forged', step: 3 };
  assert.deepEqual(await resolver.saveTourStep({ context, payload }), { ok: true });
  assert.deepEqual(await resolver.tourState({ context, payload }), { ok: true, dismissed: false, step: 3 });
  assert.deepEqual(await resolver.dismissTour({ context, payload }), { ok: true });
  assert.deepEqual(await tourState('actual'), { ok: true, dismissed: true });
  assert.deepEqual(await tourState('forged'), { ok: true, dismissed: false, step: 0 });
  assert.deepEqual(await resolver.restartTour({ context, payload }), { ok: true });
  assert.deepEqual(await tourState('actual'), { ok: true, dismissed: false, step: 0 });
  assert.deepEqual(await tourState('forged'), { ok: true, dismissed: false, step: 0 });
});

const textOf = (n) => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children);
async function render(invoke) {
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(GuidedTour, { invoke })); });
  const button = (label) => tree.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  const click = async (label) => { await act(async () => { await button(label).props.onClick(); }); };
  return { tree, click, text: () => textOf(tree.toJSON()) };
}

test('five ordered steps, progress across issues, dismissal and manual reopening', async () => {
  stored.clear();
  const context = { accountId: 'judge' };
  const invoke = (key, payload) => resolver[key]({ context, payload });
  const first = await render(invoke);
  assert.match(first.text(), /Guided tour · 1 of 5.*Hiring assistant.*cited article/);
  await first.click('Next');
  assert.match(first.text(), /2 of 5.*Customer support chatbot.*role question/);
  await act(async () => first.tree.unmount());
  const second = await render(invoke);
  assert.match(second.text(), /2 of 5.*Customer support chatbot/);
  await second.click('Next');
  assert.match(second.text(), /3 of 5.*configured ActPath gate blocks Done/);
  await second.click('Back');
  assert.match(second.text(), /2 of 5/);
  await second.click('Next');
  await second.click('Next');
  assert.match(second.text(), /4 of 5.*Plan the duties as sub-tasks/);
  await second.click('Next');
  assert.match(second.text(), /5 of 5.*Confluence.*export evidence/);
  await second.click('Finish');
  assert.doesNotMatch(second.text(), /Guided tour ·/);
  await act(async () => second.tree.unmount());
  const third = await render(invoke);
  assert.doesNotMatch(third.text(), /Guided tour ·/);
  await third.click('Panel menu');
  await third.click('Show tour again');
  assert.match(third.text(), /Guided tour · 1 of 5/);
  await third.click('Next');
  assert.match(third.text(), /2 of 5.*Customer support chatbot/);
  // A different issue mounts a new panel after the explicit restart.
  await act(async () => third.tree.unmount());
  const fourth = await render(invoke);
  assert.match(fourth.text(), /2 of 5.*Customer support chatbot/);
  await fourth.click('Next');
  assert.match(fourth.text(), /3 of 5.*configured ActPath gate/);
  await fourth.click('Dismiss');
  assert.doesNotMatch(fourth.text(), /Guided tour ·/);
  await saveTourStep('judge', 4);
  assert.deepEqual(await tourState('judge'), { ok: true, dismissed: true });
  await act(async () => fourth.tree.unmount());
});

test('unavailable preferences leave panel controls usable, and failed dismissal remains local', async () => {
  const failed = await render(async () => { throw Error('storage unavailable'); });
  assert.doesNotMatch(failed.text(), /Guided tour ·/);
  await failed.click('Panel menu');
  await failed.click('Show tour again');
  assert.match(failed.text(), /Guided tour · 1 of 5/);
  assert.match(failed.text(), /Could not remember the restart/);
  await failed.click('Dismiss');
  assert.doesNotMatch(failed.text(), /Guided tour ·/);
  assert.match(failed.text(), /Could not remember the dismissal/);
  await act(async () => failed.tree.unmount());
});

test('a partial explicit restart cannot clear a previous dismissal', async () => {
  stored.clear();
  await dismissTour('judge');
  await saveTourStep('judge', 3);
  const partlyBroken = {
    ...store,
    set: async (key, value) => {
      if (!key.endsWith(':step')) throw Error('dismissal unavailable');
      await store.set(key, value);
    },
  };
  assert.deepEqual(await restartTour('judge', partlyBroken), { ok: false });
  assert.deepEqual(await tourState('judge'), { ok: true, dismissed: true });
  assert.deepEqual(await restartTour('judge'), { ok: true });
  assert.deepEqual(await tourState('judge'), { ok: true, dismissed: false, step: 0 });
});
