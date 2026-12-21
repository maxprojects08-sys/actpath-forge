import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx');
const textOf = (n) => (n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children));

test('the Jira panel answers the question, saves with the same answers and confirms label, comment and JQL', async () => {
  const result = fixture('classified-high-risk');
  const calls = [];
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'warmUp') return { ok: true };
    if (key === 'issueState') return { ok: true, issueKey: 'AI-1', saved: { riskLabel: 'MINIMAL', role: 'deployer', classifiedOn: '2026-12-01' } };
    if (key === 'graphContext') return { status: 'ok', summary: 'x', used: [{ id: 'comments', label: 'Comments', count: 1, refs: ['10001'] }, { id: 'linkedConfluencePages', label: 'Linked Confluence pages', count: 1, refs: ['Candidate ranking model spec'] }], sources: [] };
    if (key === 'publishFinding') return { status: 'ok', summary: 'x', publication: { published: false, reason: 'not_connected', connections: 0 } };
    if (key === 'saveIssue') return { ok: true, saved: { issueKey: 'AI-1', label: 'aiact-high-risk', commentId: '10', property: { riskLabel: 'HIGH-RISK' } }, result };
    return { ok: true, issueKey: 'AI-1', graph: { snapshot: 'demo-snapshot', used: 1, context: { status: 'ok', sources: [], used: [] } }, result: payload.role ? result : fixture('needs-input-role') };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel)); });
  const text = () => textOf(r.toJSON());
  assert.match(text(), /Saved on this work item: Minimal risk Deployer \(you use it\) · saved 1 Dec 2026/);
  const deployer = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'We use an AI built by someone else')[0];
  await act(async () => { await deployer.props.onClick(); });
  const save = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Save to work item')[0];
  await act(async () => { await save.props.onClick(); });
  assert.deepEqual(calls.filter((c) => c.key === 'classifyIssue').at(-1).payload, { role: 'deployer', graphSnapshot: 'demo-snapshot' });
  assert.deepEqual(calls.find((c) => c.key === 'saveIssue').payload, { role: 'deployer', graphSnapshot: 'demo-snapshot' });
  assert.ok(calls.every((c) => c.key !== 'graphContext'), 'no independent graph read');
  assert.match(text(), /Saved on this work item/);
  assert.match(text(), /aiact-high-risk, and a comment lists the duties and articles/);
  assert.match(text(), /aiActRisk = "HIGH-RISK"/);
  assert.match(text(), /Saved on this work item: High-risk/);
});

test('the Jira panel shows Teamwork Graph context and explains how to connect before publishing', async () => {
  const result = fixture('classified-high-risk');
  const calls = [];
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'warmUp' || key === 'issueState') return { ok: true, saved: null };
    if (key === 'graphContext') return { status: 'ok', summary: 'Used 2 comments and 1 linked Confluence page from Teamwork Graph.', used: [], sources: [{ id: 'comments', label: 'Comments', status: 'ok' }, { id: 'goals', label: 'Goals', status: 'empty' }] };
    if (key === 'publishFinding') return { status: 'ok', publication: { published: false, reason: 'not_connected', connections: 0 } };
    return { ok: true, result };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'graph' })); });
  const text = () => textOf(r.toJSON());
  assert.match(text(), /Used 2 comments and 1 linked Confluence page from Teamwork Graph\./);
  const publish = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Publish to Teamwork Graph')[0];
  await act(async () => { await publish.props.onClick(); });
  assert.deepEqual(calls.find((c) => c.key === 'publishFinding').payload, { answers: {} });
  assert.match(text(), /has not connected the ActPath findings connector/);
  assert.match(text(), /Goals: nothing found/);
});

test('when Teamwork Graph is unavailable the panel says so quietly and the check still shows', async () => {
  globalThis.__invoke = async (key) => {
    if (key === 'graphContext') return { status: 'error', error: 'scopes not granted' };
    if (key === 'warmUp' || key === 'issueState') return { ok: true };
    return { ok: true, result: fixture('classified-minimal') };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel)); });
  const text = textOf(r.toJSON());
  assert.match(text, /Minimal risk/);
  assert.match(text, /Context not read: scopes not granted/);
});

test('the Jira panel previews the compliance plan and creates only the missing sub-tasks', async () => {
  const result = fixture('classified-high-risk');
  const calls = [];
  const items = [
    { dutyId: 'ai_literacy', summary: 'AI Act: Help your staff understand the AI they use (Article 4(1))', appliesFrom: '2025-02-02', alreadyApplies: true, existingKey: 'AI-50' },
    { dutyId: 'deployer_obligations', summary: 'AI Act: Use it as instructed (Article 26(1))', appliesFrom: '2027-12-02', alreadyApplies: false, existingKey: null },
  ];
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'warmUp' || key === 'issueState') return { ok: true, saved: null };
    if (key === 'graphContext') return { status: 'ok', used: [], sources: [] };
    if (key === 'planPreview') return { ok: true, plan: { items, toCreate: 1, alreadyPlanned: 1 } };
    if (key === 'planCreate') return { ok: true, plan: { items, toCreate: 1, alreadyPlanned: 1, created: [{ key: 'AI-51', dutyId: 'deployer_obligations' }] } };
    return { ok: true, result };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'plan' })); });
  const text = () => textOf(r.toJSON());
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  await act(async () => { await button('Plan the duties as sub-tasks').props.onClick(); });
  assert.match(text(), /Add 1 sub-task to this work item\?/);
  assert.match(text(), /planned in AI-50/);
  assert.match(text(), /due 2 Dec 2027/);
  assert.ok(!calls.some((c) => c.key === 'planCreate'), 'the preview creates nothing');
  await act(async () => { await button('Create 1 sub-task').props.onClick(); });
  assert.match(text(), /1 sub-task created/);
  assert.match(text(), /AI-51\. Each one is due on the date its duty starts/);
});

test('the plan of an epic is announced as child work items, which is what Jira creates there', async () => {
  const items = [{ dutyId: 'ai_literacy', summary: 'AI Act: Literacy (Article 4(1))', appliesFrom: '2025-02-02', alreadyApplies: true, existingKey: null }];
  const plan = { items, childItems: true, toCreate: 1, alreadyPlanned: 0 };
  globalThis.__invoke = async (key, payload) => {
    if (key === 'planPreview') return { ok: true, plan: payload?.onlyExisting ? null : plan };
    if (key === 'planCreate') return { ok: true, plan: { ...plan, created: [{ key: 'AI-51', dutyId: 'ai_literacy' }] } };
    if (key === 'graphContext') return { status: 'ok', used: [], sources: [] };
    if (key === 'warmUp' || key === 'issueState') return { ok: true, saved: null };
    return { ok: true, result: fixture('classified-high-risk') };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'epic-plan' })); });
  const text = () => textOf(r.toJSON());
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  await act(async () => { await button('Plan the duties as sub-tasks').props.onClick(); });
  assert.match(text(), /Add 1 child work item to this work item\?/);
  await act(async () => { await button('Create 1 child work item').props.onClick(); });
  assert.match(text(), /1 child work item created/);
});

test('while Jira creates the sub-tasks the panel keeps the plan on screen and cannot create it twice', async () => {
  const items = [{ dutyId: 'deployer_obligations', summary: 'AI Act: Use it as instructed (Article 26(1))', appliesFrom: '2027-12-02', alreadyApplies: false, existingKey: null }];
  let finish;
  globalThis.__invoke = async (key) => {
    if (key === 'planPreview') return { ok: true, plan: { items, toCreate: 1, alreadyPlanned: 0 } };
    if (key === 'planCreate') return new Promise((resolve) => { finish = () => resolve({ ok: true, plan: { items, toCreate: 1, alreadyPlanned: 0, created: [{ key: 'AI-52', dutyId: 'deployer_obligations' }] } }); });
    if (key === 'warmUp' || key === 'issueState' || key === 'graphContext') return { ok: true };
    return { ok: true, result: fixture('classified-high-risk') };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'plan-busy' })); });
  const text = () => textOf(r.toJSON());
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  await act(async () => { await button('Plan the duties as sub-tasks').props.onClick(); });
  await act(async () => { button('Create 1 sub-task').props.onClick(); });
  const title = () => r.root.findAll((n) => n.type === 'SectionMessage' && n.props.testId === 'actpath-plan-preview')[0].props.title;
  assert.equal(title(), 'Add 1 sub-task to this work item?');
  assert.match(text(), /Use it as instructed/);
  assert.equal(button('Creating…').props.isDisabled, true);
  await act(async () => { finish(); });
  assert.match(text(), /AI-52\. Each one is due/);
  await act(async () => r.unmount());
});

test('when the linked context has expired, saving, planning and date checks offer a fresh check, not a retry that cannot work', async () => {
  // Same code and message as src/twg/panel-context.js, 10 minutes after the check.
  const expired = { ok: false, code: 'context_expired', retryable: true, error: 'The linked context has expired or the work item changed. Check again to read the current context.' };
  let snapshot = 0;
  const calls = [];
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'classifyIssue' && !payload.asOf) return { ok: true, graph: { snapshot: `snapshot-${++snapshot}`, used: 0 }, result: fixture('classified-high-risk') };
    if (payload?.graphSnapshot === 'snapshot-1') return expired;
    if (key === 'saveIssue') return { ok: true, saved: { label: 'aiact-high-risk', property: { riskLabel: 'HIGH-RISK' } } };
    return { ok: false };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'expired' })); });
  const text = () => textOf(r.toJSON());
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  const actionsOf = (testId) => r.root.findAll((n) => n.type === 'SectionMessage' && n.props.testId === testId)[0].props.actions;

  await act(async () => { await button('Plan the duties as sub-tasks').props.onClick(); });
  assert.deepEqual(actionsOf('actpath-plan-error').map((action) => action.props.children), ['Check again']);

  await act(async () => { button('Check on another date').props.onClick(); });
  await act(async () => { r.root.findAll((n) => n.type === 'DatePicker')[0].props.onChange('2028-01-01'); });
  await act(async () => { await button('Compare date').props.onClick(); });
  const inDateBox = r.root.findAll((n) => n.type === 'SectionMessage' && n.props.testId === 'actpath-date-what-if')[0];
  assert.ok(inDateBox.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Check again').length);

  await act(async () => { await button('Save to work item').props.onClick(); });
  const [checkAgain, ...others] = actionsOf('actpath-save-error');
  assert.equal(checkAgain.props.children, 'Check again');
  assert.equal(others.length, 0);

  // The fresh check reads new context, and the same button now saves.
  await act(async () => { await checkAgain.props.onClick(); });
  assert.deepEqual(calls.filter((c) => c.key === 'classifyIssue').at(-1).payload, { fresh: true });
  await act(async () => { await button('Save to work item').props.onClick(); });
  assert.equal(calls.filter((c) => c.key === 'saveIssue').at(-1).payload.graphSnapshot, 'snapshot-2');
  assert.match(text(), /High-risk result saved with the label aiact-high-risk/);
  await act(async () => r.unmount());
});

test('the save message uses the same words for the verdict as the badge', async () => {
  const hedged = fixture('classified-high-risk');
  hedged.verdict = { ...hedged.verdict, label: 'PROHIBITED', plain_label: 'Potentially prohibited practice — Article 5' };
  globalThis.__invoke = async (key) => {
    if (key === 'classifyIssue') return { ok: true, result: hedged };
    if (key === 'saveIssue') return { ok: true, saved: { label: 'aiact-prohibited', property: { riskLabel: 'PROHIBITED', plainLabel: hedged.verdict.plain_label } } };
    return { ok: false };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'hedged' })); });
  const save = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Save to work item')[0];
  await act(async () => { await save.props.onClick(); });
  assert.match(textOf(r.toJSON()), /Possibly prohibited result saved with the label aiact-prohibited/);
  await act(async () => r.unmount());
});

test('the first-visit tour never hides the real classification or its actions', async () => {
  globalThis.__invoke = async (key) => {
    if (key === 'tourState') return { ok: true, dismissed: false, step: 0 };
    if (key === 'dismissTour' || key === 'warmUp' || key === 'issueState') return { ok: true };
    if (key === 'graphContext') return { status: 'ok', used: [], sources: [] };
    return { ok: true, result: fixture('classified-high-risk') };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel)); });
  const text = () => textOf(r.toJSON());
  assert.match(text(), /Guided tour · 1 of 5/);
  // The verdict and its actions come first, then the tour, then the duties it points at.
  const page = JSON.stringify(r.toJSON());
  const order = ['actpath-risk-badge', 'Save to work item', 'Guided tour · 1 of 5', 'In force now'].map((part) => page.indexOf(part));
  assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), String(order));
  assert.doesNotMatch(text(), /Panel menu/, 'the menu only reopens the tour, so it waits until the tour is closed');
  assert.match(text(), /High-risk/);
  const buttons = () => r.root.findAll((n) => n.type === 'Button').map((n) => textOf(n.children));
  assert.ok(buttons().includes('Save to work item'));
  assert.ok(buttons().includes('Plan the duties as sub-tasks'));
  const dismiss = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Dismiss')[0];
  await act(async () => { await dismiss.props.onClick(); });
  assert.doesNotMatch(text(), /Guided tour ·/);
  assert.match(text(), /High-risk/);
  assert.ok(buttons().includes('Save to work item'));
  assert.ok(buttons().indexOf('Panel menu') > buttons().indexOf('Save to work item'));
  await act(async () => r.unmount());
});

test('the tour waits for the check, keeps its step through a question and comes after the question', async () => {
  let finish;
  globalThis.__invoke = async (key, payload) => {
    if (key === 'tourState') return { ok: true, dismissed: false, step: 1 };
    if (key === 'classifyIssue' && !payload.role) return new Promise((resolve) => { finish = () => resolve({ ok: true, result: fixture('needs-input-role') }); });
    if (key === 'classifyIssue') return { ok: true, result: fixture('classified-high-risk') };
    return { ok: key === 'saveTourStep' };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel, { key: 'tour-question' })); });
  const text = () => textOf(r.toJSON());
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  assert.doesNotMatch(JSON.stringify(r.toJSON()), /Guided tour/);
  await act(async () => { finish(); });
  const page = JSON.stringify(r.toJSON());
  assert.ok(page.indexOf('One question before the verdict') >= 0 && page.indexOf('One question before the verdict') < page.indexOf('Guided tour · 2 of 5'));
  await act(async () => { await button('Next').props.onClick(); });
  await act(async () => { await button('We use an AI built by someone else').props.onClick(); });
  assert.match(text(), /High-risk/);
  assert.match(JSON.stringify(r.toJSON()), /Guided tour · 3 of 5/);
  await act(async () => r.unmount());
});
