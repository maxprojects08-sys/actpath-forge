// "X-ray my backlog" on screen: how a run goes, stops, fails and goes on, and that a click never saves twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const { Xray } = await importBundled('src/frontend/features/Xray.jsx');
const fixture = JSON.parse(readFileSync(new URL('./fixtures/xray-run.json', import.meta.url)));
const byKey = Object.fromEntries(fixture.results.map((item) => [item.key, item]));
const quiet = fixture.results.filter(({ outcome }) => outcome === 'general').map(({ key }) => key);

const textOf = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(textOf).join('')).replaceAll('\u00a0', ' ');
const tick = () => new Promise((resolve) => { setTimeout(resolve, 0); });
const settle = () => act(async () => { for (let i = 0; i < 60; i += 1) await tick(); });
const deferred = () => { let release; const promise = new Promise((resolve) => { release = resolve; }); return { promise, release }; };

/** Mount the card with a fake bridge. `answers` holds one function per resolver; every call is remembered. */
async function open(answers = {}, props = {}) {
  const calls = [];
  const reloads = [];
  const start = (keys, more) => ({ ok: true, total: 48234, read: keys.length, matches: null, nextPageToken: null, candidates: keys.map((key) => ({ key, summary: `About ${key}`, updated: '2026-12-01' })), ...more });
  const check = ({ keys }) => ({ ok: true, results: keys.map((key) => byKey[key] ?? { key, outcome: 'general' }) });
  const handlers = { xrayStart: () => fixture.start, xrayCheck: check, xraySave: ({ items }) => ({ ok: true, results: items.map(({ key }) => ({ key, outcome: 'saved' })) }), ...answers };
  const invoke = async (key, payload) => { calls.push({ key, ...payload }); return handlers[key](payload, { calls, check, start }); };
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(Xray, { invoke, onReload: () => reloads.push(1), busyWaitMs: 0, ...props })); });
  const buttons = (label) => tree.root.findAll((node) => ['Button', 'SectionMessageAction'].includes(node.type) && (label instanceof RegExp ? label.test(textOf(node)) : textOf(node) === label));
  return {
    tree, calls, reloads, buttons,
    text: () => textOf(tree.root),
    checked: () => calls.filter(({ key }) => key === 'xrayCheck').flatMap(({ keys }) => keys),
    row: (key) => tree.root.findAll((node) => node.type === 'Box' && node.props.testId === 'xray-finding').find((node) => textOf(node).includes(`${key} `)),
    /** Press without waiting for what it starts. */
    press: (label) => act(async () => { const [button] = buttons(label); assert.ok(button, `no button ${label}`); button.props.onClick(); await tick(); }),
  };
}
const starting = (keys, more) => (_, { start }) => start(keys, more);

test('one click searches once, checks in small calls, each work item once, and ends with the headline', async () => {
  const card = await open();
  assert.match(card.text(), /X-ray my backlog.*Nothing is written until you add a result/);
  assert.equal(card.calls.length, 0);
  await card.press('X-ray my backlog');
  await settle();
  const keys = fixture.start.candidates.map(({ key }) => key);
  assert.equal(card.calls.filter(({ key }) => key === 'xrayStart').length, 1);
  assert.ok(card.calls.filter(({ key }) => key === 'xrayCheck').every(({ keys: batch }) => batch.length <= 4));
  assert.deepEqual(card.checked().sort(), [...keys].sort());
  assert.match(card.text(), /9 AI systems nobody has checked\. 1 should not ship as described\./);
  assert.match(card.text(), /3 of them never say “AI”/);
  assert.match(card.text(), /See 48 work items with only general duties/);
  assert.equal(card.calls.some(({ key }) => key === 'xraySave'), false);
  // Eight rows, most serious first, and the rest behind one click.
  const rows = () => card.tree.root.findAll((node) => node.type === 'Box' && node.props.testId === 'xray-finding').map(textOf);
  assert.equal(rows().length, 8);
  assert.match(rows()[0], /Possibly prohibited.*HR-214.*Never says AI.*bored.*Article 5\(1\)\(f\)/i);
  await card.press('Show all 9');
  assert.equal(rows().length, 9);
});

test('while it runs the counter tells the progress in words, and rows carry no buttons that could move', async () => {
  const gate = deferred();
  const card = await open({
    xrayStart: starting(['HR-214', ...quiet.slice(0, 7), 'HR-209']),
    xrayCheck: async (payload, { check }) => { if (!payload.keys.includes('HR-214')) await gate.promise; return check(payload); },
  });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(card.text(), /Searched 48,234 work items\. Checking 9 that could involve AI: 4 done, 1 found\./);
  assert.equal(card.row('HR-214').findAll((node) => node.type === 'Button').length, 0);
  assert.equal(card.tree.root.findByType('ProgressBar').props.value, 4 / 9);
  gate.release();
  await settle();
  assert.match(card.text(), /2 AI systems nobody has checked/);
  assert.equal(card.row('HR-214').findAll((node) => node.type === 'Button').length, 1);
});

test('after "Stop" a late answer changes nothing, and going on checks only what is left', async () => {
  const gate = deferred();
  const keys = ['HR-214', ...quiet.slice(0, 3), 'HR-209', ...quiet.slice(3, 10)];
  let slow = true;
  const card = await open({
    xrayStart: starting(keys),
    xrayCheck: async (payload, { check }) => { if (slow && payload.keys.includes('HR-209')) await gate.promise; return check(payload); },
  });
  await card.press('X-ray my backlog');
  await settle();
  const before = card.checked().length;
  await card.press('Stop');
  const stopped = card.text();
  assert.match(stopped, /1 AI system nobody has checked/);
  assert.match(stopped, /in 1 second and ran the AI Act on 8 of the 12 that could involve AI/);
  assert.match(stopped, /4 more work items could involve AI and are not checked yet\./);
  slow = false;
  gate.release();
  await settle();
  assert.equal(card.text(), stopped);
  assert.equal(card.checked().length, before);
  await card.press('Check the next 4');
  await settle();
  assert.deepEqual(card.checked().slice(before).sort(), ['HR-209', ...quiet.slice(3, 6)].sort());
  assert.equal(card.calls.filter(({ key }) => key === 'xrayStart').length, 1);
  assert.match(card.text(), /2 AI systems nobody has checked/);
  assert.equal(card.buttons(/^Check/).length, 0);
});

test('stopped before the first answer, the card goes back to its start', async () => {
  const gate = deferred();
  const card = await open({ xrayStart: async (_, { start }) => { await gate.promise; return start(['HR-214']); } });
  await card.press('X-ray my backlog');
  assert.match(card.text(), /Searching every work item you can see/);
  await card.press('Stop');
  gate.release();
  await settle();
  assert.match(card.text(), /Takes seconds/);
  assert.equal(card.checked().length, 0);
});

test('a busy service is asked again a moment later; what stays busy is said and can be checked again', async () => {
  const asked = {};
  const card = await open({
    xrayStart: starting(['HR-214', 'HR-209', ...quiet.slice(0, 2)]),
    xrayCheck: ({ keys }) => ({ ok: true, results: keys.map((key) => {
      asked[key] = (asked[key] ?? 0) + 1;
      const busy = key === 'HR-214' ? asked[key] === 1 : key === 'HR-209' && asked[key] <= 4;
      return busy ? { key, outcome: 'busy' } : byKey[key];
    }) }),
  });
  await card.press('X-ray my backlog');
  await settle();
  assert.deepEqual([asked['HR-214'], asked['HR-209'], asked[quiet[0]]], [2, 4, 1]);
  assert.match(card.text(), /1 AI system nobody has checked/);
  assert.match(card.text(), /Not counted above: 1 could not be checked\./);
  await card.press('Check 1 again');
  await settle();
  assert.match(card.text(), /2 AI systems nobody has checked/);
  assert.doesNotMatch(card.text(), /could not be checked/);
});

test('when the service is down the run ends early with the reason, keeps what it has, and goes on from there', async () => {
  let healthyCalls = 4;
  const keys = ['HR-214', ...quiet.slice(0, 40)];
  const card = await open({
    xrayStart: starting(keys),
    xrayCheck: (payload, { check }) => {
      healthyCalls -= 1;
      return healthyCalls < 0 ? { ok: true, results: payload.keys.map((key) => ({ key, outcome: 'failed', code: 'api_server', reason: 'The ActPath service could not finish this request. Try again in a moment.' })) } : check(payload);
    },
  });
  await card.press('X-ray my backlog');
  await settle();
  assert.ok(card.checked().length < keys.length, `${card.checked().length} of ${keys.length}`);
  assert.match(card.text(), /The X-ray stopped before the end.*What was checked so far is below\./);
  assert.match(card.text(), /1 AI system nobody has checked/);
  healthyCalls = Infinity;
  await card.press('Go on');
  await settle();
  assert.match(card.text(), /ran the AI Act on the 41 that could involve AI/);
  assert.doesNotMatch(card.text(), /stopped before the end|could not be checked/);
});

test('nothing found is never claimed when nothing could be checked', async () => {
  const card = await open({ xrayStart: starting(quiet.slice(0, 3)), xrayCheck: ({ keys }) => ({ ok: true, results: keys.map((key) => ({ key, outcome: 'failed', code: 'api_network', reason: 'no' })) }) });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(card.text(), /Forge could not reach the ActPath service/);
  assert.doesNotMatch(card.text(), /Nothing found|No unchecked/);
});

test('a refused search says so and can be tried again', async () => {
  let allowed = false;
  const card = await open({ xrayStart: (_, { start }) => (allowed ? start(['HR-214']) : { ok: false, code: 'forbidden', retryable: true, error: 'no' }) });
  await card.press('X-ray my backlog');
  assert.match(card.text(), /You do not have permission/);
  allowed = true;
  await card.press('Try again');
  await settle();
  assert.match(card.text(), /1 AI system nobody has checked/);
});

test('without a register to add to, no button offers it and the questions can still be answered', async () => {
  const card = await open({}, { canSave: false });
  assert.match(card.text(), /Takes seconds\. Nothing is written\.$/);
  await card.press('X-ray my backlog');
  await settle();
  assert.match(card.text(), /9 AI systems nobody has checked/);
  assert.equal(card.buttons(/register/i).length, 0);
  assert.ok(card.buttons('We build it').length > 0);
});

test('the two answers about the builder stand behind their question', async () => {
  const card = await open({ xrayStart: starting(['SALES-28', 'CX-10']) });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(textOf(card.row('SALES-28')), /Who builds it\?We build itSomeone else does/);
  assert.doesNotMatch(textOf(card.row('CX-10')), /Who builds it/);
});

test('an X-ray without a finding stays honest and points to "Start here", if the page has it', async () => {
  for (const [keys, words] of [[quiet.slice(0, 5), /Nothing found beyond the general duties\..*ran the AI Act on the 5/], [[], /No unchecked AI system found\..*None that you can see describes AI/]]) {
    for (const startHere of [true, false]) {
      const card = await open({ xrayStart: starting(keys) }, { startHere });
      await card.press('X-ray my backlog');
      await settle();
      assert.match(card.text(), words);
      assert.equal(/“Start here” below on this page adds sample work items/.test(card.text()), startHere);
      assert.match(card.text(), /Its linked work, which can change a verdict, is read when you open it or add it to the register\. AI that nobody wrote down stays invisible/);
    }
  }
});

test('a filter hides the card but not a run, and never while results are being written', async () => {
  const gate = deferred();
  const card = await open({ xrayStart: starting(['HR-214', 'HR-209']), xraySave: async ({ items }) => { await gate.promise; return { ok: true, results: items.map(({ key }) => ({ key, outcome: 'saved' })) }; } });
  const filter = (hidden) => act(async () => { card.tree.update(React.createElement(Xray, { ...card.tree.root.props, hidden })); });
  await card.press('X-ray my backlog');
  await settle();
  await filter(true);
  assert.equal(card.text(), '');
  await filter(false);
  assert.match(card.text(), /2 AI systems nobody has checked/);
  await card.press('Add all 2 to the register');
  await card.press('Add 2 now');
  await filter(true);
  assert.match(card.text(), /Adding to the register: 0 of 2/);
  gate.release();
  await settle();
  assert.match(card.text(), /Added all 2 to the register/);
  await filter(false);
  await filter(true);
  assert.equal(card.text(), '');
  assert.equal(card.calls.filter(({ key }) => key === 'xrayStart').length, 1);
});

test('a large backlog: how many are left, and the next page is read from where Jira stopped', async () => {
  const card = await open({
    xrayStart: ({ nextPageToken } = {}, { start }) => (nextPageToken ? { ...start(['HR-209', quiet[0]]), total: null } : start(['HR-214', ...quiet], { nextPageToken: 'two', read: 100, matches: 340 })),
  });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(card.text(), /About 240 more work items could involve AI and are not checked yet\./);
  await card.press('Check the next 60');
  await settle();
  assert.deepEqual(card.calls.filter(({ key }) => key === 'xrayStart').map(({ nextPageToken }) => nextPageToken), [undefined, 'two']);
  assert.equal(card.checked().filter((key) => key === quiet[0]).length, 1);
  assert.match(card.text(), /Searched 48,234 work items.*2 AI systems|2 AI systems.*Searched 48,234 work items/);
});

test('"Add to the register" sends the verdict the person saw, once, even on a double click', async () => {
  const gate = deferred();
  const card = await open({
    xrayStart: starting(['HR-214', 'HR-209']),
    xraySave: async ({ items }) => { await gate.promise; return { ok: true, results: items.map(({ key }) => ({ key, outcome: 'saved' })) }; },
  });
  await card.press('X-ray my backlog');
  await settle();
  const [button] = card.row('HR-214').findAll((node) => node.type === 'Button');
  await act(async () => { button.props.onClick(); button.props.onClick(); await tick(); });
  assert.deepEqual(card.calls.filter(({ key }) => key === 'xraySave').map(({ items }) => items), [[{ key: 'HR-214', facts: {}, expected: 'PROHIBITED' }]]);
  gate.release();
  await settle();
  assert.match(card.text(), /Added HR-214 to the register/);
  assert.match(textOf(card.row('HR-214')), /In the register/);
  assert.match(card.text(), /1 of 2 AI systems found are now in the register/);
  assert.equal(card.reloads.length, 1);
});

test('"Add all" asks first, saves only settled verdicts, and names the one that failed', async () => {
  const card = await open({ xraySave: ({ items }) => ({ ok: true, results: items.map(({ key }) => (key === 'HR-187' ? { key, outcome: 'failed', reason: 'You do not have permission.' } : { key, outcome: 'saved' })) }) });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(card.text(), /4 more need one answer from you first\./);
  await card.press('Add all 5 to the register');
  assert.match(card.text(), /Add 5 work items to the register\?.*writes to it as you: the result, a label such as aiact-high-risk, and a comment/);
  await card.press('Cancel');
  assert.equal(card.calls.some(({ key }) => key === 'xraySave'), false);
  await card.press('Add all 5 to the register');
  await card.press('Add 5 now');
  await settle();
  const saved = card.calls.filter(({ key }) => key === 'xraySave').flatMap(({ items }) => items.map(({ key }) => key));
  assert.deepEqual(saved.sort(), ['HR-187', 'HR-209', 'HR-214', 'SHOP-402', 'SHOP-431']);
  assert.match(card.text(), /Added 4 of 5 to the register.*HR-187 was not added: You do not have permission\./);
  assert.match(card.text(), /4 of 9 AI systems found are now in the register/);
  assert.equal(card.reloads.length, 1);
  assert.equal(card.row('HR-187').findAll((node) => node.type === 'Button' && textOf(node) === 'Add to the register').length, 1);
});

test('a save without an answer is not called added or lost: the register is read again and the button stays', async () => {
  const card = await open({ xrayStart: starting(['HR-214']), xraySave: () => { throw new Error('bridge gone'); } });
  await card.press('X-ray my backlog');
  await settle();
  await card.press('Add to the register');
  await settle();
  assert.match(card.text(), /Added 0 of 1 to the register.*HR-214 may be in the register: no answer came back/);
  assert.doesNotMatch(card.text(), /bridge gone|now carries the verdict/);
  assert.equal(card.reloads.length, 1);
  assert.equal(card.buttons('Add to the register').length, 1);
});

test('a refused save leaves everything open and does not reload the register', async () => {
  const card = await open({ xrayStart: starting(['HR-214']), xraySave: () => ({ ok: false, code: 'forbidden', error: 'No.' }) });
  await card.press('X-ray my backlog');
  await settle();
  await card.press('Add to the register');
  await settle();
  assert.match(card.text(), /Added 0 of 1 to the register.*HR-214 was not added/);
  assert.doesNotMatch(card.text(), /now carries the verdict/);
  assert.equal(card.reloads.length, 0);
  assert.equal(card.buttons('Add to the register').length, 1);
});

test('a result somebody else saved in the meantime is in the register, but not added by this click', async () => {
  const card = await open({ xrayStart: starting(['HR-214']), xraySave: () => ({ ok: true, results: [{ key: 'HR-214', outcome: 'already' }] }) });
  await card.press('X-ray my backlog');
  await settle();
  await card.press('Add to the register');
  await settle();
  assert.match(card.text(), /Added 0 of 1 to the register.*HR-214 was not added, because it got a result in the meantime\./);
  assert.doesNotMatch(card.text(), /now carries the verdict/);
  assert.match(textOf(card.row('HR-214')), /In the register/);
});

test('a verdict from a title alone says so', async () => {
  const card = await open({ xrayStart: starting(['HR-214', 'HR-209']), xrayCheck: ({ keys }) => ({ ok: true, results: keys.map((key) => ({ ...byKey[key], ...(key === 'HR-214' ? { titleOnly: true } : {}) })) }) });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(textOf(card.row('HR-214')), /Only a title to go on\./);
  assert.doesNotMatch(textOf(card.row('HR-209')), /Only a title/);
});

test('answers settle a finding in place, step by step, until it can be added', async () => {
  const card = await open({
    xrayStart: starting(['CX-10', 'HR-214']),
    xrayCheck: (payload, { check }) => (!payload.facts ? check(payload)
      : { ok: true, results: [fixture.followUps[`CX-10 ${JSON.stringify(payload.facts)}`] ?? { key: 'CX-10', outcome: 'general', label: 'MINIMAL', role: 'provider', dutyCount: 1 }] }),
  });
  await card.press('X-ray my backlog');
  await settle();
  assert.match(textOf(card.row('CX-10')), /Needs your answer.*Does it only confirm that people are who they claim to be.*Could be high-risk/);
  await card.press('Yes, only that');
  await settle();
  assert.match(textOf(card.row('CX-10')), /Only general duties apply, whoever builds it\..*This shall not include/);
  await card.press('We build it');
  await settle();
  assert.deepEqual(card.calls.at(-1), { key: 'xrayCheck', keys: ['CX-10'], facts: { annex_iii_points: [], role: 'provider' } });
  const [add] = card.row('CX-10').findAll((node) => node.type === 'Button');
  assert.equal(textOf(add), 'Add to the register');
  await act(async () => { add.props.onClick(); await tick(); });
  assert.deepEqual(card.calls.at(-1).items, [{ key: 'CX-10', facts: { role: 'provider', annex_iii_points: [] }, expected: 'MINIMAL' }]);
});

test('an answer that cannot be checked keeps the question and says so', async () => {
  const card = await open({ xrayStart: starting(['CX-10']), xrayCheck: (payload, { check }) => (payload.facts ? { ok: false, code: 'api_network' } : check(payload)) });
  await card.press('X-ray my backlog');
  await settle();
  await card.press('Yes, only that');
  await settle();
  assert.match(card.text(), /The answer could not be checked\. Try again in a moment\./);
  assert.equal(card.buttons('Yes, only that').length, 1);
});

test('leaving the page ends the run', async () => {
  const gate = deferred();
  const card = await open({ xrayCheck: async (payload, { check }) => { await gate.promise; return check(payload); } });
  await card.press('X-ray my backlog');
  const asked = card.checked().length;
  await act(async () => { card.tree.unmount(); });
  gate.release();
  await settle();
  assert.equal(card.checked().length, asked);
});
