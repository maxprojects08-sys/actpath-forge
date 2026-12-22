// The button that opens Rovo chat on ActPath's own agent with a first question about the item on screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { parse } from 'yaml';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { AGENT, AskRovo, rovoQuestion } = await importBundled('src/frontend/components/AskRovo.jsx');

const textOf = (node) => (node == null ? '' : typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join(' ') : textOf(node.children));
async function render(rovo) {
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(AskRovo, { question: 'Use ActPath on AI-12: why?', rovo })); });
  return { button: () => view.root.findAllByType('Button')[0], text: () => textOf(view.toJSON()) };
}

test('it opens the agent the manifest declares', () => {
  const [agent] = parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')).modules['rovo:agent'];
  assert.deepEqual(AGENT, { type: 'forge', agentKey: agent.key, agentName: agent.name });
  assert.ok(AGENT.agentName.length <= 30 && AGENT.agentKey.length <= 30, 'the bridge refuses longer names');
});

test('the first question names the item and the role, and fits the verdict', () => {
  const ask = (label, role) => rovoQuestion({ item: 'AI-12', label, role });
  assert.equal(ask('HIGH-RISK', 'provider'), 'Use ActPath on AI-12. We built this AI. Which duties come first, and what changes if we buy it instead?');
  assert.equal(ask('HIGH-RISK', 'deployer'), 'Use ActPath on AI-12. We use an AI built by someone else. Which duties come first, and what changes if we build it ourselves?');
  assert.equal(ask('PROHIBITED', 'provider'), 'Use ActPath on AI-12. We built this AI. Which words led to Article 5, and which facts would change the answer?');
  assert.equal(ask('MINIMAL', undefined), 'Use ActPath on AI-12. Why this verdict, and which facts would change it?');
  assert.equal(rovoQuestion({ item: 'this page', label: 'MINIMAL' }), 'Use ActPath on this page. Why this verdict, and which facts would change it?');
});

test('one click opens Rovo chat on our agent with that question', async () => {
  const opened = [];
  const { button } = await render({ isEnabled: async () => true, open: async (payload) => { opened.push(payload); } });
  await act(async () => { await button().props.onClick(); });
  assert.deepEqual(opened, [{ ...AGENT, prompt: 'Use ActPath on AI-12: why?' }]);
});

test('when the chat does not open, it says how to open it by hand', async () => {
  const { button, text } = await render({ isEnabled: async () => true, open: async () => { throw new Error('unsupported'); } });
  assert.doesNotMatch(text(), /did not open/);
  await act(async () => { await button().props.onClick(); });
  assert.match(text(), /Rovo chat did not open\. Open Rovo from the top bar and choose the agent ActPath EU AI Act\./);
});

test('no button on a site without Rovo, but one when Atlassian does not answer', async () => {
  assert.equal((await render({ isEnabled: async () => false })).button(), undefined);
  assert.ok((await render({ isEnabled: async () => { throw new Error('no answer'); } })).button());
});

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const PANELS = [
  ['Jira', 'src/frontend/issue-panel.jsx', 'IssuePanel', 'Use ActPath on AI-1. '],
  ['Confluence', 'src/frontend/page-panel.jsx', 'PagePanel', 'Use ActPath on this Confluence page. '],
];
for (const [product, file, name, start] of PANELS) {
  test(`the ${product} panel offers it next to the verdict, about the item on screen`, async (t) => {
    const opened = [];
    globalThis.__rovo = (payload) => opened.push(payload);
    globalThis.__invoke = async (key) => (/^classify/.test(key) ? { ok: true, issueKey: 'AI-1', title: 'CV ranking', result: fixture('classified-high-risk') } : { ok: true, saved: null });
    t.after(() => { delete globalThis.__rovo; delete globalThis.__invoke; });
    const panel = (await importBundled(file))[name];
    let view;
    await act(async () => { view = TestRenderer.create(React.createElement(panel)); });
    const button = view.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Ask Rovo')[0];
    await act(async () => { await button.props.onClick(); });
    assert.equal(opened.length, 1);
    assert.ok(opened[0].prompt.startsWith(start), opened[0].prompt);
    assert.match(opened[0].prompt, /Which duties come first/);
  });
}
