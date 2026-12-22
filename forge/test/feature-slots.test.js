// The slot the panels' extra features are drawn in (src/frontend/features): under the verdict and its actions, above the tabs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const text = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(text).join(''));

test('what to do comes right after the verdict, then the extra features, which get the result and the text it was read from', async () => {
  const { ClassificationView } = await importBundled('src/frontend/components/ResultView.jsx');
  const result = fixture('classified-high-risk');
  const seen = [];
  const noop = () => {};
  const state = { view: { kind: 'result', result }, answers: {}, answer: noop, retry: noop, startOver: noop, loading: false,
    response: { request: { description: 'Rank job applicants' } } };
  let panel;
  await act(async () => {
    panel = TestRenderer.create(React.createElement(ClassificationView, {
      state, kind: 'issue', features: (shown) => { seen.push(shown); return React.createElement('Feature'); },
    }));
  });
  const parts = panel.root.findAll((node) => typeof node.type === 'string').map((node) => (node.type === 'Button' ? text(node) : node.type));
  const verdict = parts.indexOf('Lozenge');
  const actions = parts.indexOf('Check again');
  const feature = parts.indexOf('Feature');
  assert.ok(verdict >= 0 && verdict < actions, 'the actions come after the verdict');
  assert.ok(actions < feature, 'and before the features');
  assert.ok(feature < parts.indexOf('Tabs'), 'the tabs come last');
  assert.equal(seen[0].result, result);
  assert.equal(seen[0].evidence.text, 'Rank job applicants');
});
