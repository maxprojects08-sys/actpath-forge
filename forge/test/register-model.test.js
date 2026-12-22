// The AI Act register's pure helpers: rows of both products, the figures, the filters and what is said about a gap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyRegister, filterRows, filterWords, lawTimeline, levelOf, loadProblem, mergeRows, nextDuties, READ_LIMIT, registerFigures, registerIsCut, registerRows, savedSearches, sourceNotes, storedLevel,
} from '../src/frontend/components/registerModel.js';
import { bridgeErrorResponse } from '../src/frontend/components/model.js';

const TODAY = '2026-12-21';
const JQL = 'aiActRisk IS NOT EMPTY ORDER BY aiActNextDeadline ASC, updated DESC';
const CQL = 'type = page AND label IN ("aiact-high-risk") ORDER BY lastmodified DESC';
const issues = [
  { key: 'AI-2', summary: 'Spam filter', status: 'Done', riskLabel: 'MINIMAL', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-13', evaluatedAsOf: '2026-12-13', review: { state: 'unreviewed' } },
  { key: 'AI-1', summary: 'CV ranking', riskLabel: 'HIGH-RISK', role: 'provider', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14', evaluatedAsOf: '2026-12-10',
    dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 7 }], review: { state: 'unreviewed' } },
  { key: 'AI-3', summary: 'Chatbot', riskLabel: 'TRANSPARENCY', nextDeadline: '2026-08-02', review: { state: 'unreviewed' } },
  { key: 'AI-4', summary: 'Exam proctoring', riskLabel: 'HIGH-RISK', stale: true, review: { state: 'stale' } },
];
const pages = [
  { id: '11', title: 'Mood camera', url: '/wiki/11', riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice' },
  { id: '12', title: 'Mood camera', riskLabel: 'PROHIBITED', dutyDates: [{ date: '2025-02-02', count: 2 }] },
];
const both = (more = {}) => ({ ok: true, jira: { ok: true, jql: JQL, issues }, confluence: { ok: true, cql: CQL, pages }, ...more });
const figure = (data, id, today = TODAY) => registerFigures(data, registerRows(data, today), today).find((f) => f.id === id);

test('rows: both products in one list, most serious first, each with what it needs to be shown and sorted', () => {
  const rows = registerRows(both(), TODAY);
  assert.deepEqual(rows.map((row) => row.id), ['page:12', 'page:11', 'jira:AI-1', 'jira:AI-4', 'jira:AI-3', 'jira:AI-2']);
  const [banned, possibly, high, exam, chat, spam] = rows;
  assert.equal(possibly.label, 'POSSIBLY PROHIBITED', 'a hedged verdict stays hedged');
  assert.deepEqual([banned.reasons, possibly.reasons, high.reasons, spam.reasons], [['prohibited'], ['possibly'], [], []]);
  assert.deepEqual([chat.reasons, exam.reasons], [['passed'], ['edited']]);
  assert.deepEqual([high.kind, high.name, high.short, high.href], ['issue', 'AI-1 CV ranking', 'AI-1', '/browse/AI-1']);
  assert.deepEqual([possibly.kind, possibly.name, possibly.href, banned.href], ['page', 'Mood camera', '/wiki/11', null]);
  assert.equal(high.days, 346);
  assert.equal(high.upcoming, '2027-12-02');
  assert.equal(high.rulesAsOf, '2026-12-10', 'the rules day shows when it is not the day of the check');
  assert.equal(spam.rulesAsOf, null);
  assert.deepEqual([high, exam, chat, spam, banned].map((row) => row.waiting), [true, true, false, false, false], 'only results the review rules cover wait, and a page has no review');
  assert.equal(registerRows(both({ gateSettings: { gateEnabled: false } }), TODAY).some((row) => row.waiting), false);
  assert.deepEqual(registerRows({ ok: true, jira: { ok: false, error: 'x' }, confluence: { ok: true, pages: [] } }, TODAY), []);
  assert.deepEqual(registerRows({ ok: true, jira: { ok: true, issues: [{ key: 'AI-9' }] } }, TODAY).map(({ label, name, next, role }) => [label, name, next, role]), [[null, 'AI-9', null, null]], 'a bare result does not break the list');
});

test('an edited text that was checked again says what the new text gives, next to the saved verdict', () => {
  const edited = (recheck, more = {}) => registerRows({ jira: { ok: true, issues: [{ key: 'A', riskLabel: 'MINIMAL', stale: true, recheck, ...more }] } }, TODAY);
  const [worse] = edited({ status: 'classified', riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice', changed: true });
  assert.deepEqual([worse.label, worse.again, worse.reasons], ['MINIMAL', { label: 'POSSIBLY PROHIBITED', changed: true }, ['changed']], 'the saved verdict stays the record');
  const [same] = edited({ status: 'classified', riskLabel: 'MINIMAL', changed: false });
  assert.deepEqual([same.again, same.reasons], [{ label: 'MINIMAL', changed: false }, ['edited']]);
  assert.deepEqual(edited({ status: 'needs_input', riskLabel: null, changed: null })[0].again, null, 'a re-check without a verdict claims nothing');
  assert.deepEqual(edited(null)[0].reasons, ['edited']);
  assert.equal(edited({ status: 'classified', riskLabel: 'HIGH-RISK', changed: true }, { stale: false })[0].again, null, 'an edit that was undone no longer counts');

  const action = (rows) => registerFigures({ jira: { ok: true, issues: [{}] } }, rows, TODAY).find((f) => f.id === 'action');
  assert.deepEqual([action([worse]).note, action([worse]).tone], ['1 with a new verdict after an edit', 'danger'], 'red when the new text may describe a forbidden practice');
  assert.deepEqual([action([same]).note, action([same]).tone], ['1 edited since', 'warning']);
});

test('merging the rows of one risk level keeps each system once and the order', () => {
  const rows = registerRows(both(), TODAY);
  const more = registerRows({ jira: { ok: true, issues: [issues[1], { key: 'AI-7', summary: 'Loan scoring', riskLabel: 'HIGH-RISK' }] } }, TODAY);
  assert.deepEqual(mergeRows(rows, more).map((row) => row.short), ['Mood camera', 'Mood camera', 'AI-1', 'AI-4', 'AI-7', 'AI-3', 'AI-2']);
});

test('the next duties are the nearest date ahead, also when the date saved as next is behind us', () => {
  const rows = registerRows({ jira: { ok: true, issues: [
    { key: 'A', nextDeadline: '2026-12-02', dutyDates: [{ date: '2026-12-02', count: 1 }, { date: '2027-08-02', count: 3 }] },
    { key: 'B', nextDeadline: '2027-08-02' },
    { key: 'C', nextDeadline: '2027-12-02' },
  ] } }, TODAY);
  assert.deepEqual(nextDuties(rows, TODAY), { date: '2027-08-02', days: 224, count: 2 });
  assert.equal(nextDuties(registerRows({ jira: { ok: true, issues: [{ key: 'A', nextDeadline: '2026-12-02' }] } }, TODAY), TODAY), null);
  assert.equal(nextDuties([], TODAY), null);
});

test('figures: what a manager reads first, each with its filter and never more than the data supports', () => {
  const data = both();
  assert.deepEqual(registerFigures(data, registerRows(data, TODAY), TODAY).map((f) => [f.id, f.label, f.value, f.note, f.filter, f.tone]), [
    ['all', 'AI systems checked', '6', '4 in Jira, 2 in Confluence', null, null],
    ['action', 'Need action now', '4', '1 prohibited, 1 possibly prohibited, 1 past a saved date, 1 edited since', 'action', 'danger'],
    ['high', 'High-risk', '2', 'Strict duties apply', 'HIGH-RISK', null],
    ['next', 'Next duties start in', '346 days', '2 Dec 2027, 1 system', 'next', null],
    ['review', 'Waiting for review', '2', '1 not reviewed, 1 changed after review', 'review', null],
  ]);
  assert.deepEqual([figure(data, 'next', '2027-12-01').label, figure(data, 'next', '2027-12-01').value], ['Next duties start', 'Tomorrow']);
  assert.equal(figure(data, 'next', '2027-12-02').value, 'Today');
  assert.deepEqual([figure(data, 'next', '2028-01-01').value, figure(data, 'next', '2028-01-01').filter], ['No date', null]);

  const calm = { ok: true, jira: { ok: true, issues: [issues[0]] }, confluence: { ok: true, pages: [] } };
  assert.deepEqual([figure(calm, 'action').value, figure(calm, 'action').note, figure(calm, 'action').filter, figure(calm, 'action').tone], ['0', 'Nothing is prohibited or out of date', null, null]);
  assert.deepEqual([figure(calm, 'high').value, figure(calm, 'high').filter, figure(calm, 'review').value, figure(calm, 'review').filter], ['0', null, '0', null]);
  const edited = { ok: true, jira: { ok: true, issues: [{ ...issues[0], stale: true }] } };
  assert.equal(figure(edited, 'action').tone, 'warning', 'red is kept for a practice the law forbids');

  // "Nothing" only when everything was read: a product that is down, or a cut list, may hold one.
  const unread = 'No result read here is prohibited or out of date';
  assert.equal(figure({ ...calm, confluence: { ok: false, code: 'site_error', error: 'x' } }, 'action').note, unread);
  assert.equal(figure({ ...calm, jira: { ...calm.jira, more: true } }, 'action').note, unread);

  assert.equal(figure(both({ gateSettings: { gateEnabled: false } }), 'review').value, 'Off');
  assert.equal(figure(both({ jira: { ok: false, code: 'site_error', error: 'x' } }), 'review'), undefined, 'pages carry no review');
  assert.equal(figure(both({ jira: { ok: false, code: 'site_error', error: 'x' } }), 'all').note, '2 in Confluence, Jira not included');
});

test('a list cut at its limit never looks like the whole register', () => {
  const full = Array.from({ length: READ_LIMIT.jira }, (_, n) => ({ key: `P-${n}`, riskLabel: 'HIGH-RISK' }));
  const cut = both({ jira: { ok: true, jql: JQL, issues: full } });
  assert.equal(registerIsCut(cut), true);
  assert.equal(registerIsCut(both()), false);
  assert.equal(registerIsCut(both({ confluence: { ok: true, cql: CQL, pages, more: true } })), true, 'a resolver that says there is more is believed');
  assert.equal(registerIsCut(both({ jira: { ok: true, jql: JQL, issues: full, more: false } })), false, 'and so is one that says there is not');
  assert.equal(registerIsCut(null), false);
  assert.deepEqual([figure(cut, 'all').value, figure(cut, 'all').note, figure(cut, 'high').value], ['52+', '50+ in Jira, 2 in Confluence', '50+']);
  const [note, ...rest] = sourceNotes(cut);
  assert.deepEqual([note.id, note.kind, note.retry, rest.length], ['cut', 'cut', false, 0]);
  assert.equal(note.text, 'Only the first 50 Jira work items were read, so there may be more. Choose a risk level to read its own list.');
  assert.deepEqual(note.links.map(({ href, text }) => [href.split('?')[0], text]), [['/issues/', 'See all in Jira search']]);
  const [twice, ...none] = sourceNotes({ ...cut, confluence: { ok: true, cql: CQL, pages: Array.from({ length: READ_LIMIT.confluence }, (_, n) => ({ id: String(n) })) } });
  assert.match(twice.text, /^Only the first 50 Jira work items and 25 Confluence pages were read/);
  assert.deepEqual([twice.links.length, none.length], [2, 0], 'both products share one line');
  assert.equal(filterWords({ shown: 52, total: 52, cut: true }), 'Showing the 52 systems that were read.');
  assert.equal(filterWords({ filter: 'action', shown: 2, total: 52, cut: true }), 'Showing 2 of the 52 systems that were read: need action now.');
});

test('filters and the search narrow the table and say so in words', () => {
  const rows = registerRows(both(), TODAY);
  const next = nextDuties(rows, TODAY).date;
  const shown = (options) => filterRows(rows, { next, ...options }).map((row) => row.id);
  assert.equal(shown({}).length, 6);
  assert.deepEqual(shown({ filter: 'action' }), ['page:12', 'page:11', 'jira:AI-4', 'jira:AI-3']);
  assert.deepEqual(shown({ filter: 'review' }), ['jira:AI-1', 'jira:AI-4']);
  assert.deepEqual(shown({ filter: 'next' }), ['jira:AI-1']);
  assert.deepEqual(shown({ filter: 'POSSIBLY PROHIBITED' }), ['page:11']);
  assert.deepEqual(shown({ search: '  MOOD ' }), ['page:12', 'page:11']);
  assert.deepEqual(shown({ filter: 'HIGH-RISK', search: 'mood' }), []);
  assert.deepEqual(filterRows([{ label: null, name: 'x', reasons: [] }], { filter: 'UNKNOWN' }).length, 1);

  assert.equal(filterWords({ shown: 5, total: 5 }), 'Showing all 5 systems.');
  assert.equal(filterWords({ shown: 1, total: 1 }), 'Showing 1 system.');
  assert.equal(filterWords({ filter: 'next', next, shown: 1, total: 5 }), 'Showing 1 of 5 systems: duties start on 2 Dec 2027.');
  assert.equal(filterWords({ filter: 'HIGH-RISK', search: ' mood ', shown: 0, total: 5 }), 'No system matches: High-risk, name contains “mood”.');
  assert.equal(filterWords({ filter: 'UNKNOWN', shown: 1, total: 5 }), 'Showing 1 of 5 systems: no recorded verdict.');
  assert.deepEqual(['all', 'action', 'next', 'review', 'HIGH-RISK', null].map(levelOf), [null, null, null, null, 'HIGH-RISK', null]);
  assert.deepEqual(['POSSIBLY PROHIBITED', 'HIGH-RISK', null].map(storedLevel), ['PROHIBITED', 'HIGH-RISK', null], 'the resolver only knows the stored level');
});

test('a product that is missing is one line with its way out', () => {
  assert.deepEqual(sourceNotes(both()), []);
  assert.deepEqual(sourceNotes(null), []);
  const [elsewhere] = sourceNotes(both({ jira: { ok: false, code: 'other_product', link: '/jira/apps/register', error: 'Open it in Jira.' } }));
  assert.deepEqual(elsewhere, {
    id: 'jira', kind: 'elsewhere', text: 'Jira work items are listed in the Jira version of this register.',
    links: [{ href: '/jira/apps/register', text: 'Open the register in Jira' }], retry: false,
  });
  const [failed] = sourceNotes(both({ confluence: { ok: false, code: 'site_error', error: 'HTTP 503 upstream' } }));
  assert.equal(failed.text, 'Confluence pages could not be loaded, so they are missing here.');
  assert.equal(failed.retry, true);
  const [absent] = sourceNotes(both({ confluence: { ok: false, error: 'Confluence is not installed on this site.' } }));
  assert.equal(absent.text, 'Confluence pages could not be loaded, so they are missing here. Confluence is not installed on this site.');
  const [denied] = sourceNotes(both({ confluence: { ok: false, code: 'forbidden', error: 'HTTP 403' } }));
  assert.equal(denied.retry, false, 'trying again does not give access');
  assert.match(denied.text, /Ask your Jira or Confluence admin for access/);
});

test('a register that could not be loaded says so without talking about a check', () => {
  assert.equal(loadProblem(bridgeErrorResponse(new Error('Function timed out'))).message, 'Reading the saved checks took too long. Try again.');
  assert.equal(loadProblem(bridgeErrorResponse(new Error('boom'))).message, 'Reload the page and try again.');
  assert.match(loadProblem({ ok: false, code: 'forbidden' }).message, /Ask your Jira or Confluence admin/);
  assert.equal(loadProblem({ ok: false, error: 'TypeError: x is not a function' }).message, 'Try again in a moment.');
});

test('the first-run text knows which lists were read and are empty', () => {
  const none = { ok: true, issues: [], pages: [] };
  const down = { ok: false, code: 'other_product' };
  assert.equal(emptyRegister({ jira: none, confluence: none }), 'both');
  assert.equal(emptyRegister({ jira: none, confluence: down }), 'jira');
  assert.equal(emptyRegister({ jira: down, confluence: none }), 'confluence');
  assert.equal(emptyRegister({ jira: down, confluence: down }), null, 'nothing was read, so nothing is known to be empty');
  assert.equal(emptyRegister(both()), null);
});

test('the searches for Jira and Confluence follow the risk level, not the other filters', () => {
  const all = savedSearches(both());
  assert.deepEqual(all.map(({ label, query }) => [label, query]), [['All checked systems in Jira', JQL], ['All checked systems in Confluence', CQL]]);
  assert.deepEqual(savedSearches(both(), 'action'), all, 'a filter the search cannot express is not claimed');
  assert.deepEqual(savedSearches(both(), 'UNKNOWN'), all);
  assert.equal(savedSearches(both(), 'HIGH-RISK')[0].label, 'High-risk systems in Jira');
  const [jql, cql] = savedSearches(both(), 'POSSIBLY PROHIBITED');
  assert.equal(jql.label, 'Prohibited or possibly prohibited systems in Jira', 'the saved level does not tell them apart');
  assert.equal(jql.query, 'aiActRisk = "PROHIBITED" ORDER BY aiActNextDeadline ASC, updated DESC');
  assert.equal(cql.query, 'actpathRisk = "PROHIBITED"');
  assert.match(decodeURIComponent(jql.href), /^\/issues\/\?jql=aiActRisk = "PROHIBITED"/);
  assert.deepEqual(savedSearches(both({ jira: { ok: false } })).map(({ id }) => id), ['confluence']);
});

test('the law timeline has a step for today and every date, and says how the register stands on each', () => {
  const { steps, systems, partial } = lawTimeline(registerRows(both(), TODAY), TODAY);
  assert.deepEqual(steps.map(({ date }) => date), ['2025-02-02', '2026-08-02', TODAY, '2027-12-02']);
  assert.deepEqual(steps.map(({ isToday, isAhead }) => [isToday, isAhead]), [[false, false], [false, false], [true, false], [false, true]]);
  assert.equal(systems, 6, 'systems without a date count as systems, not as having duties');
  assert.equal(partial, true, 'one result was saved with its next date only');
  const [first, second, today, last] = steps;
  assert.deepEqual(first.starting.map(({ row, duties }) => [row.id, duties]), [['page:12', 2], ['jira:AI-1', 1]]);
  assert.deepEqual([first.duties, first.applies.duties, first.dutiesKnown], [3, 3, true]);
  assert.deepEqual(second.starting.map(({ row, duties }) => [row.id, duties]), [['jira:AI-3', null]]);
  assert.equal(second.dutiesKnown, false);
  assert.deepEqual(today.starting.map(({ row, duties }) => [row.id, duties]), [['page:12', 2], ['jira:AI-1', 1], ['jira:AI-3', null]]);
  assert.deepEqual([today.systems, today.applies.systems, today.applies.duties, today.applies.next.date], [0, 3, 3, '2027-12-02']);
  assert.deepEqual([last.applies.systems, last.applies.duties, last.applies.next], [3, 10, null]);
  assert.deepEqual(lawTimeline([], TODAY).steps, []);
  const onTheDay = lawTimeline(registerRows(both(), '2027-12-02'), '2027-12-02').steps;
  assert.deepEqual(onTheDay.filter(({ isToday }) => isToday).map(({ date, systems: n }) => [date, n]), [['2027-12-02', 1]], 'a day on which duties start is one step, not two');
});
