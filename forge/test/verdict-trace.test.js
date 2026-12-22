import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { openTab, tabLabels } from './support/tabs.js';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';

const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx');
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const text = (node) => typeof node === 'string' ? node : (node?.children ?? []).map(text).join(' ');

async function panel(t, reply) {
  const calls = [];
  globalThis.__invoke = async (name, payload) => {
    calls.push({ name, payload });
    return name === 'classifyIssue' ? { ok: true, ...reply(payload) } : { ok: true, dismissed: true };
  };
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(IssuePanel)); });
  t.after(async () => {
    await act(async () => view.unmount());
    delete globalThis.__invoke;
  });
  const button = (label) => view.root.findAll((item) => item.type === 'Button' || item.type === 'Pressable').find((item) => text(item).trim().startsWith(label));
  const why = () => openTab(view.root, 'Why');
  const click = async (label) => {
    const item = button(label);
    assert.ok(item, `missing button: ${label}`);
    await act(async () => { await item.props.onClick(); });
  };
  const details = () => text(view.root.findAllByType('Stack').find((node) => node.props.testId === 'actpath-verdict-trace'));
  return { button, calls, click, details, tabs: () => tabLabels(view.root), why };
}

test('the issue trace is in the Why tab, preserves literal quotes and order, and makes no extra calls', async (t) => {
  const result = fixture('classified-high-risk');
  const { calls, details, why } = await panel(t, () => ({ result }));
  assert.equal(details(), '');
  const previous = calls.length;
  await why();
  const { quote, provision } = result.verdict.triggers[0];
  assert.ok(details().includes(`“…${quote}…”`), 'the words of the text, marked as an excerpt');
  assert.ok(details().includes(provision));
  assert.match(details(), /Rules as of 14 Dec 2026/);
  assert.ok(details().indexOf(quote) < details().indexOf('Rules as of'));
  assert.equal(calls.length, previous);
});

test('a verdict without triggers shows only the returned basis and date, not a made-up quote', async (t) => {
  const result = fixture('classified-chatbot');
  const { details, why } = await panel(t, () => ({ result }));
  await why();
  assert.ok(details().includes(result.verdict.legal_basis[0]));
  assert.match(details(), /Rules as of 14 Dec 2026/);
  assert.doesNotMatch(details(), /“|Teamwork Graph|Your answer|undefined/);
});

test('a real answer retains its question and definition; changing it removes the stale answer', async (t) => {
  const question = fixture('needs-input-role');
  const result = fixture('classified-high-risk');
  const { click, details, tabs, why } = await panel(t, ({ role }) => ({
    result: role ? (role === 'deployer' ? result : fixture('classified-chatbot')) : question,
    graph: { snapshot: 'opaque', context: { status: 'ok', sources: [], used: [] } },
  }));
  assert.deepEqual(tabs(), [], 'no tabs before there is a verdict');
  const [provider, deployer] = question.question.options;
  await click(deployer.label);
  await why();
  assert.ok(details().includes(question.question.question));
  assert.ok(details().includes(deployer.label));
  assert.match(details(), /Article 3\(4\)/);
  assert.ok(details().indexOf(result.verdict.triggers[0].quote) < details().indexOf(deployer.label));
  await click('Change answers');
  await click(provider.label);
  await why();
  assert.ok(details().includes(provider.label));
  assert.ok(!details().includes(deployer.label));
  assert.match(details(), /Article 3\(3\)/);
  assert.doesNotMatch(details(), /Article 3\(4\)|opaque/);
});

test('multiple questions stay in order and cite only the confirmed Annex point, not an absent role citation', async (t) => {
  const role = fixture('needs-input-role');
  const result = fixture('classified-high-risk');
  result.verdict.legal_basis = [];
  const point = result.system.annex_iii_points[1];
  const option = { value: point.point_code, label: point.area, facts: { annex_iii_points: [point.point_code] } };
  const followup = { ...role, question: { id: 'use', question: 'Which use applies?', options: [option] } };
  const { click, details, calls, why } = await panel(t, (input) => ({
    result: !input.role ? role : input.annexIiiPoints ? result : followup,
  }));
  await click(role.question.options[1].label);
  await click(option.label);
  await why();
  assert.ok(details().includes(role.question.question));
  assert.ok(details().indexOf(role.question.question) < details().indexOf(followup.question.question));
  assert.ok(details().includes(`${option.label} → ${point.title}`));
  assert.doesNotMatch(details(), /Article 3\(4\)/);
  assert.deepEqual(calls.filter(({ name }) => name === 'classifyIssue').at(-1).payload,
    { role: 'deployer', annexIiiPoints: point.point_code });
});

for (const ambiguous of [false, true]) {
  test(`only graph sources actually used appear; ${ambiguous ? 'duplicate wording gets no attribution' : 'a unique quote links to its provision'}`, async (t) => {
    const result = fixture('classified-high-risk');
    const { quote, provision } = result.verdict.triggers[0];
    const description = `${ambiguous ? quote : 'Ranking service'}\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: ${quote} private text`;
    const graph = { used: 1, context: { status: 'ok',
      used: [{ id: 'comments', label: 'Comments', count: 1, refs: ['private-id'] }],
      sources: [{ id: 'goals', label: 'Goals', status: 'empty' }],
    } };
    const { details, why } = await panel(t, () => ({ result, request: { description }, graph }));
    await why();
    assert.match(details(), /Teamwork Graph: Comments \(1\)/);
    assert.doesNotMatch(details(), /Goals|private-id|private text/);
    const graphRow = details().split('Teamwork Graph:')[1].split('Rules as of')[0];
    assert.equal(graphRow.includes(provision), !ambiguous);
  });
}

test('words that are only in linked work are not called the words of the item, and no label or title sticks to them', async (t) => {
  const quoting = (quote, phrase) => {
    const result = fixture('classified-high-risk');
    result.verdict.triggers = [{ quote, phrase, provision: 'Annex III point 4(a)' }];
    return result;
  };
  const show = async (result, description, graph) => {
    const { details, why } = await panel(t, () => ({ result, request: { description }, graph }));
    await why();
    return details();
  };
  const linked = `Train the scoring model\n\n${GRAPH_CONTEXT_HEADING}\n- Related work items: Hiring assistant \u2014 We build an AI`;
  const context = { status: 'ok', used: [{ id: 'relatedWorkItems', label: 'Related work items', count: 1 }], sources: [] };
  const epic = await show(quoting('work items: Hiring assistant \u2014 We', 'hiring assistant'), linked, { used: 1, context });
  assert.match(epic, /Linked work says “…Hiring assistant…” → Annex III point 4\(a\)/);
  assert.doesNotMatch(epic, /The text says/);
  const own = await show(quoting('Hiring assistant\n\nWe', 'hiring assistant'), 'Hiring assistant\n\nWe build an AI');
  assert.match(own, /The text says “…Hiring assistant…” →/, 'a title and the first word under it are not one sentence');
});

test('linked work read from Jira is not called Teamwork Graph', async (t) => {
  const result = fixture('classified-high-risk');
  const graph = { used: 1, context: { status: 'ok',
    used: [{ id: 'relatedWorkItems', label: 'Related work items', count: 1, refs: ['HR-9'] }],
    sources: [{ id: 'relatedWorkItems', label: 'Related work items', status: 'ok', via: 'jira' }],
  } };
  const { details, why } = await panel(t, () => ({ result, request: { description: 'Ranking service' }, graph }));
  await why();
  assert.match(details(), /Jira: Related work items \(1\)/);
  assert.doesNotMatch(details(), /Teamwork Graph:/);
});
