import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { IncidentClock } = await importBundled('src/frontend/components/IncidentClock.jsx');
const textOf = (node) => node == null ? '' : typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join(' ') : textOf(node.children);
const saved = { riskLabel: 'HIGH-RISK', role: 'provider' };
async function render(prop, invoke) {
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(IncidentClock, { saved: prop, invoke })); });
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.props.children) === label)[0];
  const click = async (label) => { assert.ok(button(label), label); await act(async () => button(label).props.onClick()); };
  return { r, text: () => textOf(r.toJSON()), button, click };
}

test('provider sees practice form, open/reporting countdown and can retry the same incident request', async () => {
  const calls = [];
  let failed = false;
  const invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'incidentState') return { ok: true, today: '2026-12-16', appliesFrom: '2027-12-02', reports: [
      { key: 'PLAT-33550', dueDate: '2026-12-25', practice: true },
      { key: 'PLAT-33551', dueDate: '2026-12-15' },
      { key: 'PLAT-33552', done: true },
    ] };
    if (!failed) { failed = true; return { ok: false, error: 'Could not link the created report' }; }
    return { ok: true, report: { key: 'PLAT-33553', dueDate: '2026-12-18', practice: true } };
  };
  const { r, text, click } = await render(saved, invoke);
  assert.match(text(), /Due in 9 days/);
  assert.match(text(), /Overdue/);
  assert.match(text(), /Reported/);
  assert.deepEqual(r.root.findAll((n) => n.type === 'Link').map((n) => n.props.href), ['/browse/PLAT-33550', '/browse/PLAT-33551', '/browse/PLAT-33552']);
  assert.equal(r.root.findAll((n) => n.type === 'Lozenge' && textOf(n.props.children) === 'Overdue')[0].props.appearance, 'removed');
  await click('Report a serious incident');
  assert.match(text(), /Practice run, the duty applies from 2 Dec 2027/);
  assert.match(text(), /does not notify any authority/);
  const articles = r.root.findAll((n) => n.type === 'Link' && n.props.openNewTab);
  assert.equal(articles.length, 2);
  assert.ok(articles.every((n) => n.props.href.startsWith('https://eur-lex.europa.eu/')));

  assert.equal(r.root.findAll((n) => n.type === 'DatePicker')[0].props.value, '2026-12-16');
  const select = r.root.findAll((n) => n.type === 'Select')[0];
  await act(async () => { select.props.onChange({ value: 'widespread' }); });
  const deadline = r.root.findAll((n) => n.type === 'Box' && n.props.testId === 'actpath-incident-deadline')[0];
  assert.match(textOf(deadline.children), /Legal maximum date\s+18 Dec 2026\s+2 days after you became aware/);
  await click('Create linked report');
  await click('Close (keep this submission)');
  await click('Report a serious incident');
  await click('Retry same report');
  const submits = calls.filter((c) => c.key === 'incidentSubmit');
  assert.equal(submits.length, 2);
  assert.deepEqual(submits[0].payload, submits[1].payload);
  assert.equal(submits[0].payload.type, 'widespread');
  assert.equal(submits[0].payload.awarenessDate, '2026-12-16');
  assert.match(text(), /Report PLAT-33553 created/);
});

test('deployer-only quotes Article 26(5), without a report button or resolver call', async () => {
  const { text, button } = await render({ ...saved, role: 'deployer' }, async () => { throw Error('Must not call resolver'); });
  assert.match(text(), /Deployers inform the provider first/);
  assert.match(text(), /shall also immediately inform first the provider/);
  assert.ok(!button('Report a serious incident'));
});

test('missing backend duty date asks to re-save and does not permit a guessed incident date', async () => {
  const { text, click, button } = await render(saved, async () => ({ ok: true, today: '2026-12-16', appliesFrom: null, reports: [] }));
  await click('Report a serious incident');
  assert.match(text(), /saved result has no dated Article 73 duty/);
  assert.equal(button('Create linked report').props.isDisabled, true);
});

const STATE = { ok: true, today: '2026-12-16', appliesFrom: '2027-12-02', reports: [] };

test('a double click sends one report, and the form keeps its answers until the report is confirmed', async () => {
  const calls = [];
  let answer;
  const { r, text, click, button } = await render(saved, async (key, payload) => {
    calls.push({ key, payload });
    return key === 'incidentState' ? STATE : new Promise((resolve) => { answer = resolve; });
  });
  assert.match(text(), /Practice only for now/, 'the closed card already says that the duty has not started');
  await click('Report a serious incident');
  const submit = button('Create linked report');
  await act(async () => { submit.props.onClick(); submit.props.onClick(); });
  assert.equal(calls.filter((c) => c.key === 'incidentSubmit').length, 1);
  assert.equal(r.root.findAll((n) => n.type === 'LoadingButton' && n.props.isLoading).length, 1);
  assert.equal(r.root.findAll((n) => n.type === 'DatePicker')[0].props.isDisabled, true);
  await act(async () => { answer({ ok: true, report: { key: 'HR-44', dueDate: '2026-12-31', practice: true } }); });
  assert.match(text(), /Report HR-44 created\s+Send the report to the appropriate authority separately/);
  assert.match(text(), /1 open report/);
  // The next report is a new request with its own answers, not a repeat of the first one.
  await click('Report a serious incident');
  await act(async () => { button('Create linked report').props.onClick(); });
  const ids = calls.filter((c) => c.key === 'incidentSubmit').map((c) => c.payload.requestId);
  assert.equal(new Set(ids).size, 2);
});

test('a report that was not confirmed is never called created, and says to repeat the same form', async () => {
  const { text, click, button } = await render(saved, async (key) => { if (key === 'incidentState') return STATE; throw new Error('Function timed out'); });
  await click('Report a serious incident');
  await click('Create linked report');
  assert.match(text(), /Report not created\s+Could not confirm creation\. Retry this same form rather than opening a new one\./);
  assert.ok(button('Retry same report'));
  assert.doesNotMatch(text(), /Report [A-Z]+-\d+ created/);
});

test('only the newest read of the reports counts, and a failed read can be tried again', async () => {
  const waiting = [];
  let r;
  const invoke = () => new Promise((resolve) => { waiting.push(resolve); });
  await act(async () => { r = TestRenderer.create(React.createElement(IncidentClock, { saved, invoke })); });
  await act(async () => { r.update(React.createElement(IncidentClock, { saved: { ...saved, savedAt: '2026-12-16T09:00:00Z' }, invoke })); });
  assert.equal(waiting.length, 2);
  await act(async () => { waiting[1]({ ...STATE, reports: [{ key: 'HR-50', dueDate: '2026-12-20', practice: true }] }); });
  await act(async () => { waiting[0]({ ok: false, error: 'Too slow' }); });
  assert.match(textOf(r.toJSON()), /HR-50/);
  assert.doesNotMatch(textOf(r.toJSON()), /Too slow/);

  let ok = false;
  const second = await render(saved, async () => (ok ? STATE : { ok: false, error: 'Jira did not answer. Try again.' }));
  assert.match(second.text(), /Incident reports unavailable\s+Jira did not answer/);
  assert.equal(second.button('Report a serious incident').props.isDisabled, true, 'no report without the legal date');
  ok = true;
  const retry = second.r.root.findAll((n) => n.type === 'SectionMessageAction')[0];
  await act(async () => { retry.props.onClick(); });
  assert.doesNotMatch(second.text(), /Incident reports unavailable/);
  assert.equal(second.button('Report a serious incident').props.isDisabled, false);
});
