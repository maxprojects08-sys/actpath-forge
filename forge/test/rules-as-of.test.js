import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { buildRequest } from '../src/actpath.js';
import { importBundled } from './support/bundle.js';

const { DateWhatIf } = await importBundled('src/frontend/components/DateWhatIf.jsx');

test('DATES.md lists each versioned graph application date', () => {
  const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const docs = readFileSync(new URL('../docs/DATES.md', import.meta.url), 'utf8');
  for (const { id, date } of nodes.filter((n) => n.label === 'ApplicationDate')) {
    assert.ok(docs.includes(`| \`${id}\` | ${date} |`), id);
  }
});

test('rejects invalid calendar dates and accepts leap days without shifting time zones', () => {
  for (const asOf of ['2027-02-29', '2027-04-31', '2028-13-01', '2028/02/29']) {
    assert.throws(() => buildRequest({ description: 'Description', asOf }), /valid calendar date/);
  }
  assert.equal(buildRequest({ description: 'Description', asOf: '2028-02-29' }).as_of, '2028-02-29');
});

test('the date comparison calls classification only and shows the engine date', async () => {
  const calls = [];
  const invoke = async (name, payload) => {
    calls.push({ name, payload });
    return { ok: true, result: { status: 'classified', verdict: { label: 'HIGH-RISK', plain_label: 'High-risk' }, provenance: { as_of: payload.asOf ?? '2026-12-20' }, duties: [] } };
  };
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(DateWhatIf, { answers: {}, invoke })); });
  assert.deepEqual(calls, [], 'the closed card asks nothing, so the panel makes no extra call on load');
  const press = async (label) => {
    const button = tree.root.findAll((node) => node.type === 'Button' && node.props.children === label)[0];
    assert.ok(button, label);
    await act(async () => button.props.onClick());
  };
  await press('Check on another date');
  await act(async () => tree.root.findByType('DatePicker').props.onChange('2027-12-02'));
  await press('Compare with today');
  // Today's answer and the chosen day, both read-only. force: the check on screen already settled that this is an AI system.
  assert.deepEqual(calls, [
    { name: 'classifyIssue', payload: { force: true } },
    { name: 'classifyIssue', payload: { force: true, asOf: '2027-12-02' } },
  ]);
  assert.match(JSON.stringify(tree.toJSON()), /Rules as of 2 Dec 2027/);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Save to work item/);
});
