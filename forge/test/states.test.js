// The shared states of the panels and pages: what happened, one next thing to do, and never a risk colour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { ErrorState, EmptyPageState, LanguageUnsureState, LoadingState, NoVerdictState, NotAiState, Notices } = await importBundled('src/frontend/components/States.jsx');

const textOf = (n) => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children);
function render(element) {
  let tree;
  act(() => { tree = TestRenderer.create(element); });
  const buttons = () => tree.root.findAll((n) => n.type === 'Button');
  return { tree, buttons, text: () => textOf(tree.toJSON()), box: () => tree.root.findAll((n) => n.type === 'Box')[0], labels: () => buttons().map((n) => textOf(n.children)) };
}
const noop = () => {};
const h = React.createElement;

test('loading says what ActPath does, and after six seconds that the service may be starting, in the same place', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { tree, text } = render(h(LoadingState, { detail: 'Reading this page.' }));
  assert.match(text(), /Checking against the EU AI Act….*Reading this page\./);
  assert.equal(tree.root.findByType('Spinner').props.label, 'Checking against the EU AI Act…');
  const lines = () => tree.root.findAll((n) => n.type === 'Text').length;
  const blocks = () => tree.root.findAll((n) => n.type === 'Box').length;
  const before = [lines(), blocks()];
  act(() => t.mock.timers.tick(5_999));
  assert.doesNotMatch(text(), /starting up/);
  act(() => t.mock.timers.tick(1));
  assert.match(text(), /Still working\. The ActPath service may be starting up, which can take up to 20 seconds/);
  assert.doesNotMatch(text(), /Reading this page/);
  assert.deepEqual([lines(), blocks()], before, 'the note replaces the detail, so nothing below it moves');
  const quiet = render(h(LoadingState, { label: 'Loading the register…', slowAfterMs: 0 }));
  act(() => t.mock.timers.tick(60_000));
  assert.doesNotMatch(quiet.text(), /starting up/);
});

test('a failed check looks nothing like a prohibited system, and offers a retry only when it can help', () => {
  let tried = 0;
  const failed = render(h(ErrorState, { message: 'The ActPath service took too long to answer. Try again.', onRetry: () => { tried += 1; } }));
  assert.match(failed.text(), /ActPath could not check this.*took too long/);
  assert.deepEqual(failed.labels(), ['Try again']);
  failed.buttons()[0].props.onClick();
  assert.equal(tried, 1);
  assert.equal(failed.box().props.xcss.backgroundColor, 'elevation.surface.sunken');
  assert.equal(failed.tree.root.findByType('Icon').props.label, 'Problem');
  assert.deepEqual(render(h(ErrorState, { message: 'No.', onRetry: noop, retryable: false })).labels(), []);
  const denied = render(h(ErrorState, { message: 'Ask your admin.', kind: 'permission', retryable: false, onRetry: noop }));
  assert.equal(denied.box().props.testId, 'actpath-permission');
  assert.equal(denied.tree.root.findByType('Icon').props.label, 'No access');
});

test('every state names the thing it talks about, has one heading with a level, and at most one main button', () => {
  const states = {
    empty: h(EmptyPageState, { kind: 'issue', onRetry: noop }),
    notAi: h(NotAiState, { kind: 'issue', onCheckAnyway: noop }),
    unsure: h(LanguageUnsureState, { kind: 'issue', onShowAnyway: noop, onRetry: noop }),
    noVerdict: h(NoVerdictState, { onRetry: noop }),
    error: h(ErrorState, { message: 'x', onRetry: noop }),
  };
  for (const [name, element] of Object.entries(states)) {
    const { tree, text, buttons, box } = render(element);
    const headings = tree.root.findAll((n) => n.type === 'Heading');
    assert.equal(headings.length, 1, name);
    assert.ok(headings[0].props.as, name);
    assert.ok(buttons().length >= 1 && buttons().filter((n) => n.props.appearance === 'primary').length <= 1, name);
    assert.equal(box().props.role, 'status', name);
    assert.equal(box().props.xcss.backgroundColor, 'elevation.surface.sunken', name);
    if (!['noVerdict', 'error'].includes(name)) assert.match(text(), /work item/, name);
  }
  assert.match(render(h(EmptyPageState, {})).text(), /This page has nothing to check yet.*For example/);
  assert.deepEqual(render(h(EmptyPageState, {})).labels(), []);
  // The server's own sentence wins: it can name the words that say there is no AI.
  assert.match(render(h(NotAiState, { message: 'This page says "We do not use AI".' })).text(), /says "We do not use AI"/);
});

test('text in another language is never presented as low risk, and both notices can stand together', () => {
  const unsure = render(h(LanguageUnsureState, { onShowAnyway: noop, onRetry: noop }));
  assert.match(unsure.text(), /does not mean the system is low risk/);
  assert.deepEqual(unsure.labels(), ['Check again', 'Show the low-risk result anyway']);
  assert.deepEqual(render(h(LanguageUnsureState, { onShowAnyway: noop })).labels(), ['Show the low-risk result anyway']);
  assert.equal(render(h(Notices, { notices: [] })).tree.toJSON(), null);
  assert.equal(render(h(Notices, {})).tree.toJSON(), null);
  const both = render(h(Notices, { notices: ['non_english', 'not_real_use'] }));
  assert.match(both.text(), /may not be in English.*may be incomplete.*really does.*may be stricter than the facts/);
});
