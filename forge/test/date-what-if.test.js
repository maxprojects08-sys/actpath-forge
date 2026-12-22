// "What applies on another date?": the count of duties in force on two days, and a card that never shows an old answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { later, show, textOf } from './support/show-card.js';
import { compareDates, inForce, upcomingDates } from '../src/frontend/components/dateCompare.js';

const { DateWhatIf } = await importBundled('src/frontend/components/DateWhatIf.jsx');
const highRisk = JSON.parse(readFileSync(new URL('./fixtures/classified-high-risk.json', import.meta.url), 'utf8'));
const onLater = { ...highRisk, duties: highRisk.duties.map((d) => ({ ...d, in_force: true })), next_deadline: null, provenance: { ...highRisk.provenance, as_of: '2027-12-02' } };
const duty = (id, date, force) => ({ id, title: `Duty ${id}`, article: 'Article 26(1)', eurlex_url: 'https://eur-lex.europa.eu/x', applies_from: date, in_force: force });
const verdict = { label: 'HIGH-RISK', plain_label: 'High-risk AI system' };

test('counts the duties in force from the whole result, also when the panel got a short list', () => {
  assert.deepEqual(inForce(highRisk), { count: 1, total: 8, exact: true });
  assert.deepEqual(inForce(onLater), { count: 8, total: 8, exact: true });
  // 22 duties, 12 of them listed: one in force today and 21 more from the same day.
  const listed = [duty('a', '2025-02-02', true), ...Array.from({ length: 11 }, (_, i) => duty(`b${i}`, '2027-12-02', false))];
  const long = { duties: listed, duty_count: 22, next_deadline: { date: '2027-12-02', duty_count: 21 } };
  assert.deepEqual(inForce(long), { count: 1, total: 22, exact: true });
  assert.deepEqual(inForce({ duties: listed.map((d) => ({ ...d, in_force: true })), duty_count: 22, next_deadline: null }), { count: 22, total: 22, exact: true });
  // Two later dates and a cut list: what is not listed could start on either day, so the count is a minimum.
  const mixed = { duties: [...listed.slice(0, 11), duty('c', '2028-08-02', false)], duty_count: 22, next_deadline: { date: '2027-12-02', duty_count: 12 } };
  assert.equal(inForce(mixed).exact, false);
  assert.deepEqual(inForce(null), { count: 0, total: 0, exact: true });
});

test('offers only days that are still ahead of the check', () => {
  assert.deepEqual(upcomingDates(highRisk), ['2027-12-02']);
  assert.deepEqual(upcomingDates(onLater), []);
  assert.deepEqual(upcomingDates({ provenance: { as_of: '2027-12-02' }, duties: [duty('a', '2028-08-02', false), duty('b', '2027-12-02', true), duty('c', '2028-08-02', false)] }), ['2028-08-02']);
});

test('says in one sentence what differs, in the right number, and names a verdict that changes', () => {
  const some = (n, day) => ({ verdict, duties: Array.from({ length: 3 }, (_, i) => duty(String(i), '2027-12-02', i < n)), duty_count: 3, provenance: { as_of: day } });
  const line = (before, after) => compareDates(before, after).sentence;
  assert.equal(line(some(1, '2026-12-14'), some(3, '2027-12-02')), 'On 2 Dec 2027, 2 more duties are in force than today.');
  assert.equal(line(some(1, '2026-12-14'), some(2, '2027-12-02')), 'On 2 Dec 2027, 1 more duty is in force than today.');
  assert.equal(line(some(1, '2026-12-14'), some(0, '2025-01-01')), 'On 1 Jan 2025, 1 duty fewer is in force than today.');
  assert.equal(line(some(1, '2026-12-14'), some(1, '2027-01-01')), 'On 1 Jan 2027, the same duties are in force as today.');
  assert.equal(compareDates(some(1, '2026-12-14'), some(3, '2027-12-02')).verdictLine, 'The verdict stays High-risk.');
  const minimal = { ...some(0, '2025-01-01'), verdict: { label: 'MINIMAL', plain_label: 'Minimal-risk AI system' } };
  assert.equal(compareDates(some(1, '2026-12-14'), minimal).verdictLine, 'The verdict changes from High-risk to Minimal risk.');
});

test('compares with the result on screen in one call, and lists the duties that start by then with their articles', async () => {
  const card = await show(DateWhatIf, { answers: { role: 'deployer' }, graphSnapshot: 'token', current: highRisk }, { classifyIssue: { ok: true, result: onLater } });
  assert.deepEqual(card.calls, []);
  await card.press('2 Dec 2027');
  assert.deepEqual(card.calls, [{ key: 'classifyIssue', payload: { role: 'deployer', graphSnapshot: 'token', force: true, asOf: '2027-12-02' } }]);
  assert.match(card.text(), /7 more duties are in force than today\. The verdict stays High-risk\./);
  assert.match(card.text(), /Today, 14 Dec 2026 1 of 8 duties in force 2 Dec 2027 8 of 8 duties in force/);
  assert.match(card.text(), /In force by 2 Dec 2027, not today Use the system as its instructions say Article 26\(1\)/);
  assert.equal(card.links().length, 5, 'a short list first');
  await card.press('Show all 7');
  assert.deepEqual(card.links(), highRisk.duties.slice(1).map((d) => d.eurlex_url));
});

test('an answer belongs to its date and its check: a slow one for an earlier check is not shown', async () => {
  const slow = later();
  const card = await show(DateWhatIf, { answers: {}, current: highRisk }, { classifyIssue: () => slow.promise });
  await card.press('2 Dec 2027');
  assert.equal(card.find('Compare with today').props.isLoading, true);
  assert.equal(card.find('2 Dec 2027').props.isDisabled, true, 'no second question while one is open');
  await card.update({ answers: { human_final_decision: true } });
  await act(async () => { slow.resolve({ ok: true, result: onLater }); });
  assert.doesNotMatch(card.text(), /more duties are in force/);
});

test('says what stands in the way, and offers a retry only when it can help', async () => {
  let reply = { ok: false, code: 'network', retryable: true, error: 'The ActPath service did not answer.' };
  const card = await show(DateWhatIf, { answers: {}, current: highRisk }, { classifyIssue: () => reply });
  await card.press('2 Dec 2027');
  assert.match(card.text(), /Dates not compared The ActPath service did not answer\./);
  reply = { ok: false, code: 'context_expired', error: 'The linked context has expired or the work item changed. Check again to read the current context.' };
  await card.press('Try again', 'SectionMessageAction');
  assert.match(card.text(), /Check again to read the current context\./);
  assert.equal(card.find('Try again', 'SectionMessageAction'), undefined, 'the same call would fail again');
  reply = { ok: true, result: { status: 'needs_input', question: { id: 'role', question: 'Did you build the AI?', options: [] } } };
  await card.press('2 Dec 2027');
  assert.match(card.text(), /Answer the open question first, then compare dates\./);
});

test('without a result on screen the closed card asks nothing, and closing it leaves nothing behind', async () => {
  const card = await show(DateWhatIf, { answers: {} }, { classifyIssue: (payload) => ({ ok: true, result: payload.asOf ? onLater : highRisk }) });
  assert.deepEqual(card.keys(), []);
  await card.press('Check on another date');
  await card.press('2 Dec 2027');
  assert.deepEqual(card.calls.map((c) => c.payload), [{ force: true }, { force: true, asOf: '2027-12-02' }]);
  assert.match(card.text(), /7 more duties/);
  await card.press('Close');
  assert.equal(textOf(card.renderer.root.findAll((n) => n.type === 'Button')[0].children), 'Check on another date');
  assert.doesNotMatch(card.text(), /7 more duties/);
});
