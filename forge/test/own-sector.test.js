// Cars, machines, trains, ships and aircraft (Annex I, Section B) count as high-risk, but Article 2(2) leaves only Articles
// 6(1), 60a and 102 to 112 of the AI Act for them. Nothing in the app may then promise duties, dates, fines or incident
// reports of the AI Act. The answer below is the engine's own, recorded in fixtures/route-cases.json.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { openPanel, openTab } from './support/tabs.js';

mock.module('@forge/api', { namedExports: { fetch: async () => { throw new Error('Offline test'); } } });
const { forAgent, issueProperty } = await import('../src/actpath.js');
const { penaltyFor, hasOwnSectorLaw } = await import('../src/legal/penalties.js');
const { incidentEligibility } = await import('../src/legal/incident-clock.js');
const { checklistMarkdown } = await import('../src/rovo/checklist.js');
const { gateDecision } = await import('../src/review.js');
const { buildAuditBinder } = await import('../src/binder/build.js');
const { evidenceRows } = await import('../src/evidence.js');
const { rovoQuestion } = await importBundled('src/frontend/components/AskRovo.jsx');
const { ClassificationView } = await importBundled('src/frontend/components/ResultView.jsx');
const { buildDossier } = await importBundled('src/dossier/build.js');

const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const { result: car, description, role } = read('route-cases').car;
const savedAs = (result) => issueProperty(result, { role });
const hiring = read('classified-high-risk');
const text = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(text).join(' '));

test('the legal label tells these products apart, in a new answer and in a saved one', () => {
  assert.equal(car.verdict.label, 'HIGH-RISK');
  assert.equal(car.duty_count, 0);
  assert.ok(hasOwnSectorLaw(car.verdict.plain_label));
  assert.ok(hasOwnSectorLaw(savedAs(car).plainLabel));
  for (const label of [hiring.verdict.plain_label, 'High-risk product AI (Article 6(1) and Annex I)', undefined, null]) assert.ok(!hasOwnSectorLaw(label));
});

test('the panel says whose law applies, and shows no fine, no date and no duty of the AI Act', async () => {
  const noop = () => {};
  const state = { view: { kind: 'result', result: car }, answers: {}, answer: noop, retry: noop, startOver: noop, loading: false, response: { request: { description } } };
  let panel;
  await act(async () => { panel = TestRenderer.create(React.createElement(ClassificationView, { state, kind: 'issue' })); });
  const all = () => text(panel.root);
  assert.match(all(), /This product counts as high-risk, but its duties come from the law of its own sector, not from the AI Act\./);
  assert.match(openPanel(panel.root), /The AI Act lists no duties for this product\. Check the approval rules of its own sector\./);
  await openTab(panel.root, 'Why');
  for (const wrong of [/Strict duties apply/, /dates shown below/, /Maximum fine/, /€/, /AI literacy/]) assert.doesNotMatch(all(), wrong);
});

test('there is no fine to quote: Article 99 is not among the articles that apply', () => {
  assert.equal(penaltyFor(car.verdict), undefined);
  assert.equal(forAgent(car).penalty, undefined);
  assert.doesNotMatch(checklistMarkdown(car, { title: 'Lane assistant' }), /Maximum fine|Article 99/);
  assert.match(penaltyFor(hiring.verdict).article, /Article 99\(4\)/);
});

test('a saved result keeps no duty dates, so the register counts none', () => {
  assert.ok(car.deadlines.length, 'the recorded answer came with dates');
  const saved = savedAs(car);
  assert.deepEqual([saved.dutyCount, saved.nextDeadline, saved.dutyDates, saved.datedDuties ?? []], [0, null, [], []]);
  assert.ok(savedAs(hiring).dutyDates.length);
});

test('no incident report under Articles 26 and 73, and no Annex IV file, is asked for', () => {
  const saved = { riskLabel: 'HIGH-RISK', role: 'provider', plainLabel: car.verdict.plain_label };
  assert.equal(incidentEligibility(saved), 'none');
  assert.equal(incidentEligibility({ ...saved, plainLabel: hiring.verdict.plain_label }), 'provider');
  const page = { id: '1', title: 'Lane assistant', text: description };
  assert.equal(buildDossier({ page, request: { role: 'provider' }, result: car }).required, false);
});

test('the review gate still holds the item, for the reason that is true', () => {
  const saved = { riskLabel: 'HIGH-RISK', plainLabel: car.verdict.plain_label };
  const { result, errorMessage } = gateDecision({ saved, review: null, currentHash: 'x', issueKey: 'CAR-1' });
  assert.equal(result, false);
  assert.match(errorMessage, /^EU AI Act: CAR-1 is HIGH-RISK\. Your site policy requires a human review\. /);
});

test('Ask Rovo does not ask which duties come first when there are none', () => {
  const ask = (plainLabel) => rovoQuestion({ item: 'CAR-1', label: 'HIGH-RISK', plainLabel, role: 'provider' });
  assert.equal(ask(car.verdict.plain_label), 'Use ActPath on CAR-1. We built this AI. Why this verdict, and which facts would change it?');
  assert.match(ask(hiring.verdict.plain_label), /Which duties come first/);
});

test('the audit binder says the same as the panel', async () => {
  const binder = async (result) => {
    const issue = { ...savedAs(result), id: '1', key: 'CAR-1', summary: 'Lane assistant' };
    const rows = await evidenceRows({ jira: { ok: true, issues: [issue] }, confluence: { ok: true, pages: [] } }, { siteUrl: 'https://example.atlassian.net', readLog: async () => null });
    return String(buildAuditBinder(rows, { issuedOn: '2026-12-22', siteUrl: 'https://example.atlassian.net' }).pdf);
  };
  assert.match(await binder(car), /its duties come from the law of its own sector/);
  assert.doesNotMatch(await binder(car), /Strict duties/);
  assert.match(await binder(hiring), /Strict duties/);
});
