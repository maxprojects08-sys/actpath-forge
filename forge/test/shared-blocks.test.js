// The building blocks the panels and the register share: titled sections and key-fact tiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { RISK_STYLES, riskStyle } from '../src/frontend/components/model.js';

const { FactRow, FactTile, Section } = await importBundled('src/frontend/components/index.js');
const text = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(text).join(''));
const render = async (element) => {
  let tree;
  await act(async () => { tree = TestRenderer.create(element); });
  return tree;
};

test('a section has a heading with an explicit level, and a hint only when there is one', async () => {
  const tree = await render(React.createElement(Section, { title: 'Review', hint: 'Who checked this.' }, 'body'));
  const heading = tree.root.findByType('Heading');
  assert.equal(heading.props.as, 'h3');
  assert.match(text(tree.root), /Review.*Who checked this\..*body/s);
  const plain = await render(React.createElement(Section, { title: 'Review', level: 'h2' }));
  assert.equal(plain.root.findByType('Heading').props.as, 'h2');
  assert.equal(plain.root.findAllByType('Text').length, 0);
});

test('fact tiles read label, value, note, and their value is not a heading for screen readers', async () => {
  const tree = await render(React.createElement(FactTile, { label: 'Duties', value: '8', note: '1 in force now' }));
  assert.match(text(tree.root), /Duties8 *1 in force now|Duties81 in force now/);
  assert.equal(tree.root.findByType('Heading').props.as, 'span');
});

test('four tiles are kept in pairs, so they never wrap as three and one', async () => {
  const tile = (label) => React.createElement(FactTile, { key: label, label, value: '1' });
  const tree = await render(React.createElement(FactRow, null, tile('a'), tile('b'), null, tile('c'), tile('d')));
  const outer = tree.root.findAllByType('Inline')[0];
  assert.equal(outer.props.shouldWrap, true);
  const pairs = tree.root.findAll((node) => node.type === 'Inline' && node.props.alignBlock === 'stretch');
  assert.deepEqual(pairs.map((pair) => pair.findAllByType('Heading').length), [2, 2]);
});

test('every risk level has a surface, an edge and an icon made of design tokens', () => {
  for (const style of [...Object.values(RISK_STYLES), riskStyle(null)]) {
    assert.match(style.background, /^color\.background\./);
    assert.match(style.border, /^color\.border/);
    assert.match(style.icon, /^[a-z-]+$/);
  }
});
