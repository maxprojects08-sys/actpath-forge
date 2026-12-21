// The slot the panels' extra features are drawn in (src/frontend/features): under the verdict and above its actions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const text = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(text).join(''));

test('extra features sit between the verdict and the actions, and get the result and the text it was read from', async () => {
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
  const feature = parts.indexOf('Feature');
  assert.ok(verdict >= 0 && verdict < feature, 'after the verdict');
  assert.ok(feature < parts.indexOf('Check again'), 'before the actions');
  assert.equal(seen[0].result, result);
  assert.equal(seen[0].evidence.text, 'Rank job applicants');
});
