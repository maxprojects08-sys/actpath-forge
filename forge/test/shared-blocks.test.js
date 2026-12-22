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

/** The width of a tile in a row of `width` pixels, from its CSS clamp(min, preferred, max). */
const tileWidth = (css, width) => {
  const sum = (part) => part.replace(/calc|\(|\)/g, ' ');
  const [min, , max] = /^clamp\((calc\([^)]*\)), (calc\(.*\) \* 999\)|calc\(\(.*\* 999\)), (calc\([^)]*\))\)$/.exec(css).slice(1).map((part) => {
    const [, percent, minus] = /([\d.]+)% - ([\d.]+)px/.exec(sum(part)) ?? [];
    return percent ? (Number(percent) / 100) * width - Number(minus) : null;
  });
  const switchAt = Number(/\((\d+)px - 100%\)/.exec(css)[1]);
  return Math.min(Math.max((switchAt - width) * 999, min), max);
};

test('four tiles are four in a row or two and two, so they never wrap as three and one', async () => {
  const tile = (label) => React.createElement(FactTile, { key: label, label, value: '1' });
  const tree = await render(React.createElement(FactRow, null, tile('a'), tile('b'), null, tile('c'), tile('d')));
  const row = tree.root.findAllByType('Inline')[0];
  assert.equal(row.props.shouldWrap, true);
  assert.equal(row.props.alignBlock, 'stretch', 'tiles in a row have the same height');
  const widths = tree.root.findAll((node) => node.type === 'Box' && node.props.xcss?.width).map((node) => node.props.xcss.width);
  assert.equal(widths.length, 4);
  assert.equal(new Set(widths).size, 1, 'every tile has the same width');
  for (const [width, perRow] of [[280, 2], [328, 2], [479, 2], [481, 4], [528, 4], [728, 4], [1000, 4]]) {
    const one = tileWidth(widths[0], width);
    const gap = 8;
    assert.equal(Math.floor((width + gap) / (one + gap)), perRow, `${perRow} tiles in a row of ${width}px`);
  }
});

test('every risk level has a surface, an edge and an icon made of design tokens', () => {
  for (const style of [...Object.values(RISK_STYLES), riskStyle(null)]) {
    assert.match(style.background, /^color\.background\./);
    assert.match(style.border, /^color\.border/);
    assert.match(style.icon, /^[a-z-]+$/);
  }
});
