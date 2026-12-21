import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { openPanel, openTab, tabLabels } from './support/tabs.js';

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
  assert.match(text(), /Saved on this work item: Minimal risk on 1 Dec 2026/);
  const deployer = r.root.findAll((n) => n.type === 'Pressable' && textOf(n.children).trim().startsWith('We use an AI built by someone else'))[0];
  await act(async () => { await deployer.props.onClick(); });
  // The new answer differs from the saved one, and the header says so before anything is overwritten.
  const saved = () => textOf(r.root.findAll((n) => typeof n.type === 'string' && n.props.testId === 'actpath-saved-line')[0].children);
  assert.match(saved(), /Saved on this work item: Minimal risk, 1 Dec 2026\. Save again to update it\./);
  const save = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Save to work item')[0];
  await act(async () => { await save.props.onClick(); });
  assert.deepEqual(calls.filter((c) => c.key === 'classifyIssue').at(-1).payload, { role: 'deployer', graphSnapshot: 'demo-snapshot' });
  assert.deepEqual(calls.find((c) => c.key === 'saveIssue').payload, { role: 'deployer', graphSnapshot: 'demo-snapshot' });
  assert.ok(calls.every((c) => c.key !== 'graphContext'), 'no independent graph read');
  assert.match(text(), /Saved on this work item/);
  assert.match(text(), /aiact-high-risk, and a comment lists the duties and articles/);
  assert.match(text(), /aiActRisk = "HIGH-RISK"/);
  assert.equal(saved().trim(), 'Saved on this work item');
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
  assert.deepEqual(tabLabels(r.root), ['To do', 'Why', 'Review', 'Linked work']);
  assert.ok(calls.every((c) => c.key !== 'graphContext'), 'a closed tab reads nothing');
  await openTab(r.root, 'Linked work');
  assert.match(openPanel(r.root), /Used 2 comments and 1 linked Confluence page from Teamwork Graph\./);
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
  assert.match(textOf(r.toJSON()), /Minimal risk/);
  assert.doesNotMatch(textOf(r.toJSON()), /scopes not granted/);
  assert.match(await openTab(r.root, 'Linked work'), /Context not read: scopes not granted/);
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
  assert.match(text(), /created AI-51/);
  assert.ok(r.root.findAll((n) => n.type === 'Link' && n.props.href === '/browse/AI-51').length, 'the new sub-task is one click away');
});

test('the first-visit tour never hides the real classification or its actions', async () => {
  globalThis.__invoke = async (key) => {
    if (key === 'tourState') return { ok: true, dismissed: false, sample: { role: 'epic', projectKey: 'AI', keys: { epic: 'AI-1', workplaceEmotion: 'AI-4' } } };
    if (key === 'dismissTour' || key === 'warmUp' || key === 'issueState') return { ok: true };
    if (key === 'graphContext') return { status: 'ok', used: [], sources: [] };
    return { ok: true, result: fixture('classified-high-risk') };
  };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IssuePanel)); });
  const text = () => textOf(r.toJSON());
  assert.match(text(), /Guided tour, step 1 of 6/);
  assert.match(text(), /High-risk/);
  const buttons = () => r.root.findAll((n) => n.type === 'Button').map((n) => textOf(n.children));
  assert.ok(buttons().includes('Save to work item'));
  assert.ok(buttons().includes('Plan the duties as sub-tasks'));
  const dismiss = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'End tour')[0];
  await act(async () => { await dismiss.props.onClick(); });
  assert.doesNotMatch(text(), /Guided tour, step/);
  assert.match(text(), /High-risk/);
  assert.ok(buttons().includes('Save to work item'));
  await act(async () => r.unmount());
});
