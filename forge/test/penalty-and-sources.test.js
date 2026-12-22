import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { readFileSync } from 'node:fs';
import { penaltyFor } from '../src/legal/penalties.js';
import { factSource } from '../src/frontend/components/model.js';
import { importBundled } from './support/bundle.js';
import { openTab } from './support/tabs.js';

mock.module('@forge/api', { namedExports: { fetch: async () => { throw new Error('Offline test'); } } });
const { forAgent } = await import('../src/actpath.js');
const { checklistMarkdown } = await import('../src/rovo/checklist.js');
const result = JSON.parse(readFileSync(new URL('./fixtures/classified-high-risk.json', import.meta.url), 'utf8'));

test('penalty tiers cite Article 99 and hedge possible prohibited practices', () => {
  for (const [label, paragraph, cap] of [
    ['HIGH-RISK', '(4)', '15,000,000'],
    ['TRANSPARENCY', '(4)', '15,000,000'],
    ['PROHIBITED', '(3)', '35,000,000'],
    ['POSSIBLY PROHIBITED', '(3)', '35,000,000'],
  ]) {
    const penalty = penaltyFor({ label });
    assert.ok(penalty.article.includes(paragraph));
    assert.ok(penalty.text.includes(cap));
    assert.match(penalty.url, /^https:\/\/eur-lex\.europa\.eu\/.+#art_99$/);
  }
  assert.match(penaltyFor({ label: 'POSSIBLY PROHIBITED' }).text, /if the prohibited practice is confirmed/);
  assert.match(penaltyFor({ label: 'HIGH-RISK' }).article, /\(6a\)/);
  for (const label of ['MINIMAL', 'NOT HIGH-RISK', 'GPAI', 'OUT OF SCOPE', 'UNKNOWN']) assert.equal(penaltyFor({ label }), undefined);
});

test('the Article 99(6a) small mid-cap ceiling is limited to the duties tier shown', () => {
  for (const label of ['HIGH-RISK', 'TRANSPARENCY']) {
    const { article, text } = penaltyFor({ label });
    assert.match(article, /\(6a\)/);
    assert.match(text, /The lower cap applies to SMEs \(including start-ups\) and small mid-cap enterprises/);
  }
  for (const label of ['PROHIBITED', 'POSSIBLY PROHIBITED']) {
    const { article, text } = penaltyFor({ label });
    assert.doesNotMatch(article, /\(6a\)/);
    assert.match(text, /The lower cap applies to SMEs \(including start-ups\)\./);
    assert.doesNotMatch(text, /small mid-cap/);
  }
});

test('fact sources require matching evidence and prefer a confirmed answer', () => {
  const item = { fact: 'human final decision', phrase: 'review by a person' };
  assert.equal(factSource(item, { text: 'Requires review by a person' }), 'text');
  assert.equal(factSource(item, { text: '', linkedText: item.phrase }), 'graph');
  assert.equal(factSource(item, { answers: { human_final_decision: true }, linkedText: item.phrase }), 'answer');
  assert.equal(factSource(item, { text: item.phrase, linkedText: item.phrase }), undefined);
  assert.equal(factSource(item, { text: 'Unrelated text' }), undefined);
});

test('the button for the phrases ActPath used reads well for one phrase and for several', async () => {
  const { UnderstoodList } = await importBundled('src/frontend/components/UnderstoodList.jsx');
  const phrase = (n) => ({ fact: `fact ${n}`, phrase: `phrase ${n}` });
  for (const [understood, shown, hidden] of [
    [[phrase(1)], 'Show the phrase ActPath used', 'Hide the phrase ActPath used'],
    [[phrase(1), phrase(2)], 'Show the 2 phrases ActPath used', 'Hide the phrases ActPath used'],
  ]) {
    let list;
    await act(async () => { list = TestRenderer.create(React.createElement(UnderstoodList, { system: { understood } })); });
    const button = () => list.root.findByType('Button');
    assert.equal(button().props.children, shown);
    await act(async () => { button().props.onClick(); });
    assert.equal(button().props.children, hidden);
  }
});

test('panel, agent and checklist share the same high-risk penalty sentence', async () => {
  const { ClassifiedResult } = await importBundled('src/frontend/components/ResultView.jsx');
  const penalty = forAgent(result).penalty;
  assert.ok(checklistMarkdown(result).includes(`${penalty.text} [${penalty.article}](${penalty.url})`));
  let panel;
  await act(async () => { panel = TestRenderer.create(React.createElement(ClassifiedResult, { result, evidence: { text: result.system.understood[0].phrase } })); });
  // The header shows the figures; the full sentence with the caps for smaller companies is in the Why tab.
  assert.ok(!JSON.stringify(panel.toJSON()).includes(penalty.text));
  await openTab(panel.root, 'Why');
  const button = panel.root.findAllByType('Button').find((node) => /^Show the \d+ phrases? ActPath used$/.test(String(node.props.children)));
  await act(async () => { button.props.onClick(); });
  const output = JSON.stringify(panel.toJSON());
  assert.ok(output.includes(penalty.text));
  assert.match(output, /from the text/);
});
