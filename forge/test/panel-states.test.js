import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx');
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx');
const { Register } = await importBundled('src/frontend/register.jsx');
const { Settings } = await importBundled('src/frontend/settings.jsx');

const cases = [
  { name: 'Jira panel', component: IssuePanel, key: 'classifyIssue', empty: { ok: false, code: 'empty_input' }, emptyCopy: /work item has nothing to check yet/ },
  { name: 'Confluence panel', component: PagePanel, key: 'classifyPage', empty: { ok: false, code: 'empty_input' }, emptyCopy: /page has nothing to check yet/ },
  {
    name: 'AI Act register', component: Register, key: 'registerList',
    empty: { ok: true, home: 'jira', jira: { ok: true, issues: [] }, confluence: { ok: true, pages: [] } },
    emptyCopy: /No AI systems checked yet/,
  },
  {
    name: 'ActPath settings', component: Settings, key: 'getSettings',
    empty: { ok: true, configured: false, settings: { gateEnabled: true, requireIndependentReviewer: true } },
    emptyCopy: /Default settings are active/,
  },
];

function text(value) {
  if (Array.isArray(value)) return value.map(text).join(' ');
  if (typeof value === 'string') return value;
  if (!value) return '';
  return [value.props?.testId, value.props?.title, value.props?.header, value.props?.description, text(value.children)]
    .filter((child) => typeof child === 'string').join(' ');
}
const error = { ok: false, code: 'api_server', retryable: true, error: 'HTTP 503\n    at internal' };
const denied = { ok: false, code: 'forbidden', retryable: false, error: 'HTTP 403\n    at internal' };

for (const { name, component, key, empty, emptyCopy } of cases) {
  test(`${name} has a loading state and recovers from an error to an empty state`, async () => {
    let respond;
    globalThis.__invoke = async (resolver) => resolver === key
      ? new Promise((resolve) => { respond = resolve; })
      : { ok: true };
    let tree;
    await act(async () => { tree = TestRenderer.create(React.createElement(component)); });
    assert.match(text(tree.toJSON()), /actpath-loading/);
    await act(async () => { respond(error); });
    assert.match(text(tree.toJSON()), /actpath-error/);
    assert.doesNotMatch(text(tree.toJSON()), /HTTP 503|at internal/);
    const message = tree.root.find((node) => node.type === 'Box' && node.props.testId === 'actpath-error');
    const buttons = message.findAll((node) => node.type === 'Button');
    assert.deepEqual(buttons.map((node) => node.props.children), ['Try again']);
    const [retry] = buttons;
    await act(async () => { void retry.props.onClick(); });
    assert.match(text(tree.toJSON()), /actpath-loading/);
    await act(async () => { respond(empty); });
    assert.match(text(tree.toJSON()), emptyCopy);
    await act(async () => { tree.unmount(); });
  });

  test(`${name} explains permission denial without exposing protocol details`, async () => {
    globalThis.__invoke = async (resolver) => resolver === key ? denied : { ok: true };
    let tree;
    await act(async () => { tree = TestRenderer.create(React.createElement(component)); });
    assert.match(text(tree.toJSON()), /actpath-permission/);
    assert.match(text(tree.toJSON()), /admin for access/);
    assert.doesNotMatch(text(tree.toJSON()), /HTTP 403|at internal/);
    await act(async () => { tree.unmount(); });
  });
}
