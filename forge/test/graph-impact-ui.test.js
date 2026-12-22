// "What the Teamwork Graph changed" on screen: the real component with replies of the real engine
// (fixtures/graph-impact-replies.json), and everything that can go wrong around it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const { GraphImpact, START_AFTER_MS } = await importBundled('src/frontend/features/GraphImpact.jsx');
const replies = JSON.parse(readFileSync(new URL('./fixtures/graph-impact-replies.json', import.meta.url)));

const text = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(text).join('')).replaceAll('\u2060', '').replaceAll('\u00a0', ' ');
const button = (panel, name) => panel.root.findAllByType('Button').find((node) => text(node).startsWith(name));
/** What the panel passes for a check with linked work: `about` is the saved reply whose verdict is on screen. */
const propsFor = (about) => ({
  state: { response: { graph: { used: 2 } } }, result: about.all, answers: { role: 'provider', human_final_decision: true }, graphSnapshot: 'snapshot-1',
});

/** Mount the block, let its short start delay pass, and give back the panel with the calls it made. */
async function show(t, about, invoke = async () => about, more = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  let panel;
  await act(async () => {
    panel = TestRenderer.create(React.createElement(GraphImpact, { ...propsFor(about), ...more, invoke: (key, payload) => { calls.push([key, payload]); return invoke(calls.length); } }));
  });
  const before = calls.length;
  await act(async () => { t.mock.timers.tick(START_AFTER_MS); });
  return { panel, calls, before };
}

test('it starts after the verdict is on screen, with the same answers and the text behind that verdict', async (t) => {
  const { panel, calls, before } = await show(t, replies.epic);
  assert.equal(before, 0, 'nothing is asked while the verdict is being drawn');
  assert.deepEqual(calls, [['graphImpact', { role: 'provider', answers: { human_final_decision: true }, graphSnapshot: 'snapshot-1' }]]);
  const seen = text(panel.root);
  assert.match(seen, /^What the Teamwork Graph changed/);
  assert.match(seen, /On its own, this work item never mentions “hiring”\. Its epic PLAT-33510 does\./);
  assert.match(seen, /This work item aloneNot enough to decideIt has to ask: Did you build or provide the AI/);
  assert.match(seen, /With its linked workHigh-riskCan ship once 20 duties are metAnnex III 4\(a\)/);
  assert.match(seen, /Changed the verdict“We build an AI that ranks job applicants for our HR team/);
  assert.match(seen, /No effect on the verdictComment “The first training run finished last night…”Goal Launch the ranking serviceConfluence page Ranking service runbook/);
  assert.match(seen, /How we know: the same check ran 5 times, with and without these linked items\.$/);
});

test('the sample a judge opens first: one epic, one sentence, one line on how it was found', async (t) => {
  const { panel } = await show(t, replies.sample);
  const seen = text(panel.root);
  assert.match(seen, /this work item alone comes out as Minimal risk, with 1 duty instead of 20\./);
  assert.doesNotMatch(seen, /No effect|Not checked|Not decisive/);
  assert.match(seen, /How we know: the same check ran 3 times, with and without this linked item\.$/);
});

test('linked work that was read from Jira is not credited to the graph', async (t) => {
  const { panel } = await show(t, replies.unseen, undefined, { fromJira: true });
  const seen = text(panel.root);
  assert.match(seen, /^What its linked work changed/);
  assert.match(seen, /Without its linked work, this check would have said No AI system described\./);
  assert.doesNotMatch(seen, /Teamwork Graph/);
});

test('a story that does not mention AI: alone the panel would have stopped, with its epic it is high-risk', async (t) => {
  const { panel } = await show(t, replies.unseen);
  const seen = text(panel.root);
  assert.match(seen, /On its own, this work item does not seem to describe an AI system\. Its epic PLAT-33510 does\./);
  assert.match(seen, /This work item aloneNo AI system describedThe check would stop hereWith its linked workHigh-risk/);
  assert.match(seen, /“hiring” → Annex III 4\(a\).*“we build” → you build the AI/);
});

test('once the panel has asked who builds the AI, both sides are verdicts', async (t) => {
  const { panel } = await show(t, replies.asked);
  const seen = text(panel.root);
  assert.match(seen, /This work item aloneMinimal riskCan ship, only general duties applyWith its linked workHigh-riskCan ship once 20 duties are met/);
  assert.match(seen, /Without the Teamwork Graph, this check would have said Minimal risk\./);
  assert.match(seen, /How we know: the same check ran twice, with and without this linked item\.$/);
});

test('linked work that only answers the open question is said to do that, not to change the verdict', async (t) => {
  const { panel } = await show(t, replies.answers);
  const seen = text(panel.root);
  assert.match(seen, /The linked work answers that question, so nobody has to\./);
  assert.match(seen, /Epic HR-1 Recruiting suiteAnswered the question“We build the ranking model in our own data team\.”/);
  assert.doesNotMatch(seen, /Changed the verdict/);
});

test('every linked item opens where it lives, and the law opens on EUR-Lex', async (t) => {
  const { panel } = await show(t, replies.epic);
  const links = Object.fromEntries(panel.root.findAllByType('Link').map((node) => [text(node), node.props.href]));
  assert.equal(links['PLAT-33510'], '/browse/PLAT-33510');
  assert.equal(links['“The first training run finished last night…”'], '/browse/PLAT-33511?focusedCommentId=10231');
  assert.equal(links['Launch the ranking service'], 'https://home.atlassian.com/goal/PLAT-4');
  assert.equal(links['Ranking service runbook'], 'https://example.atlassian.net/wiki/spaces/PLAT/pages/3899393');
  assert.match(links['Annex III 4(a)'], /^https:\/\/eur-lex\.europa\.eu\//);
});

test('leaving an item out shows the verdict that was measured without it, and putting it back restores the first one', async (t) => {
  const { panel, calls } = await show(t, replies.comment);
  assert.match(text(panel.root), /With its linked workPossibly prohibited/);
  await act(async () => { button(panel, 'Leave out this comment').props.onClick(); });
  assert.match(text(panel.root), /Without this commentMinimal risk/);
  assert.match(text(panel.root), /Left out/);
  assert.doesNotMatch(text(panel.root), /Possibly prohibited|Changed the verdict/);
  await act(async () => { button(panel, 'Put this comment back').props.onClick(); });
  assert.match(text(panel.root), /With its linked workPossibly prohibited/);
  assert.equal(calls.length, 1, 'no further check is needed');
});

test('two items that each lead to the verdict: leaving one out changes nothing', async (t) => {
  const { panel } = await show(t, replies.any);
  assert.equal(text(panel.root).match(/AI systems intended to be used for the recruitment/g).length, 1, 'the same provision is quoted once');
  assert.match(text(panel.root), /“job applicants” → Annex III 4\(a\)Leave out this goal/);
  await act(async () => { button(panel, 'Leave out PLAT-33510').props.onClick(); });
  assert.match(text(panel.root), /Without PLAT-33510High-risk/);
  await act(async () => { button(panel, 'Leave out this goal').props.onClick(); });
  assert.match(text(panel.root), /Without this goalHigh-risk/, 'one item is left out at a time');
});

test('the same outcome stays one line, without cards or a picture', async (t) => {
  const { panel } = await show(t, replies.same);
  assert.equal(text(panel.root), 'What the Teamwork Graph changedThe verdict is High-risk with or without its 2 linked items. This work item says enough on its own.');
});

test('many linked items: the one that matters first, then one label over the quiet ones, the last ones folded', async (t) => {
  const { panel } = await show(t, replies.many);
  const seen = text(panel.root.findByProps({ testId: 'actpath-graph-picture' }));
  assert.match(seen, /^This work item, PLAT-33511Epic PLAT-33510 Hiring assistant/);
  // Nine linked items: the epic, three quiet ones by name and five in one node.
  assert.match(seen, /No effect on the verdictStory PLAT-33498 .*Task PLAT-33502 .*Bug PLAT-33520 .*5 more linked items$/);
  assert.equal(seen.match(/No effect on the verdict/g).length, 1);
});

test('items that say the same thing twice are not called without effect, and show what they say', async (t) => {
  const { panel } = await show(t, replies.shared);
  const seen = text(panel.root.findByProps({ testId: 'actpath-graph-picture' }));
  assert.match(seen, /Not decisive on their ownComment “We build the model in our own team\.”“we build” → you build the AIComment “Can we move the demo to Thursday\?”Goal Launch the ranking service“we build” → you build the AI$/);
  assert.doesNotMatch(seen, /No effect/);
});

test('items the check did not reach say so, and offer no verdict without them', async (t) => {
  const [epic] = replies.epic.items;
  const { panel } = await show(t, replies.epic, async () => ({ ...replies.epic, items: [{ ...epic, without: null }], rest: { items: replies.epic.rest.items } }));
  assert.match(text(panel.root), /Not checkedComment “The first/);
  assert.doesNotMatch(text(panel.root), /No effect/);
  assert.equal(panel.root.findAllByType('Button').length, 0);
});

test('a group that was tested as one is drawn as one, with the names of its items', async (t) => {
  const effect = { level: 'verdict', needed: true, enough: false };
  const [epic] = replies.epic.items;
  const { panel } = await show(t, replies.epic, async () => ({ ...replies.epic, story: 'together', items: [{ ...epic, effect }], rest: { ...replies.epic.rest, effect } }));
  const seen = text(panel.root);
  assert.match(seen, /It takes its epic PLAT-33510 and 3 other linked items together to reach this verdict\./);
  assert.match(seen, /3 other linked itemsChanged the verdictChecked together, not one by one\.Comment “The first training run finished last night…”Goal Launch/);
  assert.equal(panel.root.findAllByType('Button').length, 1, 'only an item that was tested by itself can be left out');
});

test('a failure is one quiet line with a retry that works', async (t) => {
  const { panel, calls } = await show(t, replies.comment, async (call) => {
    if (call === 1) throw new Error('Request timed out');
    return replies.comment;
  });
  assert.match(text(panel.root), /The comparison did not finish\. The verdict still stands\./);
  await act(async () => { button(panel, 'Try again').props.onClick(); });
  assert.equal(calls.length, 2);
  assert.match(text(panel.root), /A comment on it does\./);
});

test('text that is no longer kept needs a new check, not a retry', async (t) => {
  const { panel } = await show(t, replies.epic, async () => ({ ok: false, code: 'context_expired', error: 'expired' }));
  assert.match(text(panel.root), /This comparison needs a new check\. Choose “Check again” below\./);
  assert.equal(panel.root.findAllByType('Button').length, 0);
});

test('a comparison that reached another verdict than the one on screen is not shown', async (t) => {
  const { panel } = await show(t, replies.epic, async () => replies.comment);
  assert.match(text(panel.root), /This comparison needs a new check/);
  assert.doesNotMatch(text(panel.root), /Possibly prohibited/);
});

test('an answer that is not a comparison counts as a failure and never breaks the panel', async (t) => {
  for (const reply of [undefined, {}, { ok: true, result: {} }]) {
    const { panel } = await show(t, replies.epic, async () => reply);
    assert.match(text(panel.root), /The comparison did not finish/);
    t.mock.timers.reset();
  }
});

test('a slow first answer never replaces the answer of a later try', async (t) => {
  const waiting = [];
  const { panel } = await show(t, replies.comment, () => new Promise((resolve) => { waiting.push(resolve); }));
  assert.match(text(panel.root), /Checking this work item without its linked work…/);
  await act(async () => { waiting[0]({ ok: false }); });
  const retry = button(panel, 'Try again');
  // A double click asks twice; only the last question may answer.
  await act(async () => { retry.props.onClick(); retry.props.onClick(); });
  await act(async () => { waiting[2](replies.comment); });
  await act(async () => { waiting[1](replies.same); });
  assert.match(text(panel.root), /A comment on it does\./);
});

test('leaving the panel before the start asks nothing, and a late answer is dropped', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  let answer;
  const invoke = () => { calls += 1; return new Promise((resolve) => { answer = resolve; }); };
  const mount = async () => { let panel; await act(async () => { panel = TestRenderer.create(React.createElement(GraphImpact, { ...propsFor(replies.epic), invoke })); }); return panel; };
  const early = await mount();
  await act(async () => { early.unmount(); });
  await act(async () => { t.mock.timers.tick(START_AFTER_MS * 2); });
  assert.equal(calls, 0);
  const late = await mount();
  await act(async () => { t.mock.timers.tick(START_AFTER_MS); });
  await act(async () => { late.unmount(); });
  await act(async () => { answer(replies.epic); });
  assert.equal(calls, 1);
  assert.equal(late.toJSON(), null);
});

test('nothing is drawn or asked without linked context, without the kept text, or without a verdict', async (t) => {
  const question = { status: 'needs_input', question: { id: 'role', question: '?' } };
  for (const more of [{ state: { response: { graph: { used: 0 } } } }, { state: {} }, { graphSnapshot: undefined }, { result: question }]) {
    const { panel, calls } = await show(t, replies.epic, undefined, more);
    assert.equal(panel.toJSON(), null, JSON.stringify(more));
    assert.equal(calls.length, 0);
    t.mock.timers.reset();
  }
});
