// The Teamwork Graph strip of the issue panel, rendered with the UI Kit test doubles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { GraphContext } = await importBundled('src/frontend/components/GraphContext.jsx');

const textOf = (node) => {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  return textOf(node.children);
};

async function render(answers, props = {}) {
  const calls = [];
  const invoke = async (key, payload) => {
    calls.push({ key, payload });
    const a = answers[key];
    return typeof a === 'function' ? a(payload) : a;
  };
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(GraphContext, { invoke, ...props })); });
  const click = async (label) => {
    const button = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.props.children) === label)[0];
    assert.ok(button, `button "${label}"`);
    await act(async () => { await button.props.onClick(); });
  };
  return { renderer, calls, click, text: () => textOf(renderer.toJSON()) };
}

const CONTEXT = {
  status: 'ok',
  summary: 'Used 1 related work item and 1 comment from Teamwork Graph.',
  sources: [
    { id: 'relatedWorkItems', label: 'Related work items', status: 'ok' },
    { id: 'goals', label: 'Goals', status: 'empty' },
    { id: 'pullRequests', label: 'Linked pull requests', status: 'error' },
  ],
};

test('shows what context was used, source by source', async () => {
  const { text, calls } = await render({ graphContext: CONTEXT });
  assert.deepEqual(calls.map((c) => c.key), ['graphContext']);
  assert.match(text(), /Used 1 related work item and 1 comment from Teamwork Graph\./);
  assert.match(text(), /Related work items: used/);
  assert.match(text(), /Goals: nothing found/);
  assert.match(text(), /Linked pull requests: not available/);
});

test('says which source came from Jira instead of the graph', async () => {
  const { text } = await render({}, { initial: { ...CONTEXT, sources: [{ id: 'relatedWorkItems', label: 'Related work items', status: 'ok', via: 'jira' }, { id: 'goals', label: 'Goals', status: 'ok' }] } });
  assert.match(text(), /Related work items: used, read from Jira/);
  assert.match(text(), /Goals: used(?!, read from Jira)/);
});

test('reuses the context the main check already read, without a second graph read', async () => {
  const { text, calls } = await render({ graphContext: () => { throw new Error('must not read the graph again'); } }, { initial: CONTEXT });
  assert.deepEqual(calls, []);
  assert.match(text(), /Used 1 related work item and 1 comment from Teamwork Graph\./);
  assert.match(text(), /Goals: nothing found/);
});

test('says the check falls back to the work item text when the graph is unavailable', async () => {
  const { text } = await render({ graphContext: { status: 'error', error: 'Teamwork Graph returned HTTP 401.' } });
  assert.match(text(), /Context not read: Teamwork Graph returned HTTP 401\. The check uses the work item's own text\./);
});

test('publishes with the current answers, then can withdraw', async () => {
  const { click, text, calls } = await render({
    graphContext: CONTEXT,
    publishFinding: { status: 'ok', publication: { published: true, objectId: 'actpath-eu-ai-act-PLAT-11' } },
    withdrawFinding: { status: 'ok', withdrawn: true },
  }, { answers: { role: 'provider' } });
  await click('Publish to Teamwork Graph');
  assert.deepEqual(calls.find((c) => c.key === 'publishFinding').payload, { answers: { role: 'provider' } });
  assert.match(text(), /Published to Teamwork Graph/);
  await click('Withdraw');
  assert.match(text(), /removed from Teamwork Graph/);
});

test('explains a missing connector and other refusals', async () => {
  const notConnected = await render({ graphContext: CONTEXT, publishFinding: { status: 'ok', publication: { published: false, reason: 'not_connected' } } });
  await notConnected.click('Publish to Teamwork Graph');
  assert.match(notConnected.text(), /An org admin has not connected the ActPath findings connector/);

  const refused = await render({ graphContext: CONTEXT, publishFinding: { status: 'error', code: 'graph_project_admin_required', error: 'Only a project admin can publish or withdraw this work item\'s finding in Teamwork Graph.' } });
  await refused.click('Publish to Teamwork Graph');
  assert.match(refused.text(), /A project admin can publish/);
  assert.match(refused.text(), /You can still use the check/);
  const contextual = await render({ graphContext: CONTEXT, publishFinding: { status: 'ok', publication: { published: false, reason: 'not_connected' } } }, { inCheck: true });
  await contextual.click('Publish to Teamwork Graph');
  assert.match(contextual.text(), /The check above already used Teamwork Graph context/);
});

test('hides the publish button when the panel has no result to publish', async () => {
  const { renderer } = await render({ graphContext: CONTEXT }, { canPublish: false });
  assert.equal(renderer.root.findAll((n) => n.type === 'Button').length, 0);
});

test('checks again with the graph context and shows the new verdict', async () => {
  const withUsed = { ...CONTEXT, used: [{ label: 'Related work item', text: 'x' }] };
  const { click, text, calls } = await render({
    graphContext: withUsed,
    classifyWithGraph: { status: 'ok', label: 'HIGH-RISK', plainLabel: 'High-risk AI system', dutyCount: 8 },
  }, { answers: { role: 'provider' } });
  await click('Check again with this context');
  assert.deepEqual(calls.find((c) => c.key === 'classifyWithGraph').payload, { answers: { role: 'provider' } });
  assert.match(text(), /With this context:/);
  assert.match(text(), /High-risk AI system, 8 duties\./);
});

test('says when the context still leaves a question open, and hides the button when nothing was used', async () => {
  const open = await render({
    graphContext: { ...CONTEXT, used: [{ label: 'Comment', text: 'x' }] },
    classifyWithGraph: { status: 'needs_input', question: 'Did you build or provide the AI?' },
  });
  await open.click('Check again with this context');
  assert.match(open.text(), /Even with this context, ActPath needs an answer: Did you build or provide the AI\?/);

  const nothing = await render({ graphContext: { ...CONTEXT, used: [] } });
  assert.doesNotMatch(nothing.text(), /Check again with this context/);
});

test('when the main check already used the context, it says so and offers no second check', async () => {
  const { text } = await render({ graphContext: { ...CONTEXT, used: [{ label: 'Comment', text: 'x' }] } }, { inCheck: true });
  assert.match(text(), /already includes this context/);
  assert.doesNotMatch(text(), /Check again with this context/);
  assert.match(text(), /Publish to Teamwork Graph/);
});


test('partial graph shows the actual response count and offers a fresh main check', async () => {
  let rechecked = 0;
  const { click, text, calls } = await render({}, {
    initial: { status: 'ok', summary: 'Used 1 related work item from Teamwork Graph.', used: [{ id: 'relatedWorkItems' }],
      sources: [{ id: 'relatedWorkItems', label: 'Related work items', status: 'ok' }, { id: 'linkedConfluencePages', label: 'Linked Confluence pages', status: 'error' }] },
    canPublish: false, inCheck: true, onRecheck: () => { rechecked++; },
  });
  assert.match(text(), /1 of 2 sources answered fully/);
  assert.match(text(), /Linked Confluence pages: not available/);
  await click('Check again for context');
  assert.equal(rechecked, 1);
  assert.deepEqual(calls, []);
});
