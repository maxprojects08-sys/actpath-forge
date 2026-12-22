// "Start here": every screen of the block, the honest progress, and what happens when a step fails half way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { SAMPLE } from '../src/sample.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { SampleData } = await importBundled('src/frontend/components/SampleData.jsx');
const textOf = (n) => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children);
const ROLES = Object.keys(SAMPLE);
const keyOf = (role) => `AI-${ROLES.indexOf(role) + 1}`;
const item = (role, verdict = null) => ({ role, key: keyOf(role), summary: SAMPLE[role].summary, verdict, check: SAMPLE[role].save && !verdict, created: true, owned: true });
const made = (roles = ROLES, failed = []) => ({ ok: true, projectKey: 'AI', items: roles.map((role) => item(role)), failed });
const projects = [{ key: 'AI', name: 'AI systems' }, { key: 'LAB', name: 'Lab' }];
const defer = () => { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; };

async function open(answers) {
  const calls = [];
  let reloads = 0;
  let tree;
  await act(async () => {
    tree = TestRenderer.create(React.createElement(SampleData, {
      onCreated: () => { reloads += 1; },
      invoke: async (key, payload) => { calls.push(payload?.role ? `${key} ${payload.role}` : key); return answers[key](payload); },
    }));
  });
  const buttons = (label) => tree.root.findAll((n) => ['Button', 'LoadingButton'].includes(n.type) && textOf(n.props.children) === label);
  return {
    tree, calls, reloads: () => reloads, text: () => textOf(tree.toJSON()).replace(/\s+/g, ' '), buttons,
    press: (label) => act(async () => { buttons(label)[0].props.onClick(); }),
    cells: () => tree.root.findAll((n) => n.type === 'DynamicTable').flatMap((n) => n.props.rows).length,
    ids: () => tree.root.findAll((n) => typeof n.type === 'string' && /^actpath-sample/.test(n.props.testId ?? '')).map((n) => n.props.testId),
  };
}
const empty = { sampleProjects: () => ({ ok: true, projects, samples: null }) };

test('one click creates and checks; every row is there from the start and each verdict appears when it is real', async () => {
  const creating = defer();
  const checks = Object.fromEntries(ROLES.filter((role) => SAMPLE[role].save).map((role) => [role, defer()]));
  const page = await open({ ...empty, createSampleData: ({ role }) => (role ? checks[role].promise : creating.promise) });
  assert.match(page.text(), /ActPath adds 8 work items to a project you choose.*4 get a verdict while you watch, 3 wait for you to check them, and one uses no AI/);
  assert.match(page.text(), /You can remove them here at any time/);
  // Two clicks in the same moment start one creation.
  const [button] = page.buttons('Create sample work items');
  await act(async () => { button.props.onClick(); button.props.onClick(); });
  assert.deepEqual(page.calls, ['sampleProjects', 'createSampleData']);
  const bar = () => page.tree.root.findByType('ProgressBar').props;
  assert.equal(bar().isIndeterminate, true, 'no percentage is made up for a single call');
  assert.equal(page.cells(), 8);
  assert.equal((page.text().match(/Creating…/g) ?? []).length, 8);
  await act(async () => { creating.resolve(made()); });
  assert.match(page.text(), /8 work items ready in AI systems \(AI\)\. 0 of 4 checks done\./);
  assert.equal(page.cells(), 8);
  assert.deepEqual(page.calls.slice(2), ['createSampleData epic', 'createSampleData loanScoring', 'createSampleData modelProvider', 'createSampleData spamFilter']);
  await act(async () => { checks.spamFilter.resolve({ ok: true, verdict: 'MINIMAL' }); });
  assert.match(page.text(), /1 of 4 checks done/);
  assert.equal(bar().value, 0.25);
  assert.match(page.text(), /AI-7 Internal email spam filter Minimal risk/);
  assert.equal((page.text().match(/Checking…/g) ?? []).length, 3);
  for (const role of ['epic', 'loanScoring', 'modelProvider']) await act(async () => { checks[role].resolve({ ok: true, verdict: role === 'modelProvider' ? 'GPAI' : 'HIGH-RISK' }); });
  assert.match(page.text(), /Your sample work items are in AI systems \(AI\) 4 checked, 3 waiting for you/);
  assert.match(page.text(), /Next: Hiring assistant.*scroll down to EU AI Act check\. It is already open\. A short guided tour starts there\. If you do not see it, choose the apps icon under the title\. ?Open AI-1/);
  assert.match(page.text(), /AI-4 Help team leads look after support agents Waiting for your check/);
  assert.match(page.text(), /AI-3 Customer support chatbot Needs your answer/);
  assert.match(page.text(), /AI-8 Rules-only payroll export No AI to check/);
  assert.equal(page.reloads(), 1);
});

test('a sample that failed and a check that failed each say why, and each has its own way to finish', async () => {
  let failing = true;
  const page = await open({ ...empty, createSampleData: ({ role }) => {
    if (role === 'epic' && failing) return { ok: false, code: 'api_server', retryable: true, error: 'HTTP 503\n at internal' };
    if (role) return { ok: true, verdict: 'HIGH-RISK' };
    return failing ? made(ROLES.filter((name) => name !== 'task'), [{ role: 'task', summary: SAMPLE.task.summary, reason: 'Jira is busy. Wait a moment, then try again.' }]) : { ...made(), items: ROLES.map((name) => item(name, SAMPLE[name].save && name !== 'epic' ? 'HIGH-RISK' : null)) };
  } });
  await page.press('Create sample work items');
  assert.match(page.text(), /1 sample not created.*Customer support chatbot: Jira is busy\./);
  assert.match(page.text(), /1 check did not finish.*could not finish this request/);
  assert.match(page.text(), /AI-1 Hiring assistant Check did not finish/);
  assert.doesNotMatch(page.text(), /HTTP 503|at internal/);
  failing = false;
  page.calls.length = 0;
  await page.press('Check again');
  assert.deepEqual(page.calls, ['createSampleData epic']);
  assert.doesNotMatch(page.text(), /check did not finish/);
  page.calls.length = 0;
  await page.press('Create what is missing');
  assert.deepEqual(page.calls, ['createSampleData', 'createSampleData epic'], 'only what has no verdict yet is checked');
  assert.doesNotMatch(page.text(), /not created|did not finish/);
});

test('a sample that is there but could not be linked is not called missing', async () => {
  const reason = 'It is there, but Jira did not link it to Hiring assistant.';
  const page = await open({ ...empty, createSampleData: ({ role }) => (role ? { ok: true, verdict: 'HIGH-RISK' } : made(ROLES, [{ role: 'story', summary: SAMPLE.story.summary, reason }])) });
  await page.press('Create sample work items');
  assert.match(page.text(), /1 sample not ready.*Train the scoring model for the new ranking service: It is there, but/);
  assert.equal(page.buttons('Create what is missing').length, 0);
});

test('a sample from an earlier version is listed under the title it has in Jira', async () => {
  const old = { ...item('workplaceEmotion', 'PROHIBITED'), summary: 'Workplace emotion recognition' };
  const page = await open({ sampleProjects: () => ({ ok: true, projects, samples: { projectKey: 'AI', items: [item('epic', 'HIGH-RISK'), old] } }) });
  await page.press('Show all 2 samples');
  assert.match(page.text(), /Workplace emotion recognition/);
  assert.doesNotMatch(page.text(), /Help team leads look after support agents/);
});

test('when nothing could be created the reason stays next to the project picker', async () => {
  const page = await open({ ...empty, createSampleData: () => ({ ok: false, code: 'invalid_input', retryable: false, error: 'You do not have permission to create work items in this project. Choose another project.' }) });
  await page.press('Create sample work items');
  assert.match(page.text(), /The sample work items were not created.*do not have permission.*Choose another project/);
  assert.equal(page.buttons('Try again').length, 0, 'the same project would refuse again');
  assert.equal(page.reloads(), 0);
  await act(async () => page.tree.root.findByType('Select').props.onChange({ value: 'LAB' }));
  assert.doesNotMatch(page.text(), /not created/);
  const stopped = await open({ ...empty, createSampleData: () => { throw new Error('Function timed out'); } });
  await stopped.press('Create sample work items');
  assert.match(stopped.text(), /Some work items may be there already\. Try again: ActPath finds them first/);
  assert.equal(stopped.buttons('Try again').length, 1);
});

test('samples that are already there are recognised, and the next step follows what the user has checked', async () => {
  const later = (saved) => ({ sampleProjects: () => ({ ok: true, projects, samples: { projectKey: 'AI', items: ROLES.map((role) => item(role, SAMPLE[role].save || saved.includes(role) ? 'HIGH-RISK' : null)) } }) });
  const first = await open(later([]));
  assert.match(first.text(), /Next: Hiring assistant/);
  assert.equal(first.cells(), 0, 'the list is folded on a later visit');
  await first.press('Show all 8 samples');
  assert.equal(first.cells(), 8);
  assert.match((await open(later(['workplaceEmotion']))).text(), /5 checked, 2 waiting for you.*Next: Customer support chatbot/);
  assert.match((await open(later(['workplaceEmotion', 'task']))).text(), /Next: Train the scoring model.*Teamwork Graph/);
  assert.match((await open(later(['workplaceEmotion', 'task', 'story']))).text(), /7 checked You have checked every sample that waited for you.*work item of your own/);
  // Another project is one click away, and so is the way back.
  await first.press('Use another project');
  assert.match(first.text(), /Start here/);
  await first.press('Cancel');
  assert.match(first.text(), /Your sample work items are in/);
});

test('a site without a project, and a list that did not load, each say what to do', async () => {
  const none = await open({ sampleProjects: () => ({ ok: true, projects: [], samples: null }) });
  assert.match(none.text(), /You need a project first/);
  assert.equal(none.buttons('Create sample work items').length, 0);
  let works = false;
  const failed = await open({ sampleProjects: () => (works ? empty.sampleProjects() : { ok: false, code: 'site_error', retryable: true }) });
  assert.match(failed.text(), /could not list your projects/);
  assert.equal(failed.buttons('Create sample work items')[0].props.isDisabled, true);
  works = true;
  await failed.press('Try again');
  assert.equal(failed.buttons('Create sample work items')[0].props.isDisabled, false);
});

test('a long wait says so, without a made-up reason', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = await open({ ...empty, createSampleData: ({ role }) => (role ? new Promise(() => {}) : made()) });
  await page.press('Create sample work items');
  assert.doesNotMatch(page.text(), /Still working/);
  await act(async () => { t.mock.timers.tick(8_000); });
  assert.match(page.text(), /Still working\. The ActPath service may be starting up/);
});
