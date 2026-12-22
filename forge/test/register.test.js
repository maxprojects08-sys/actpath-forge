import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { daysAway, registerDeadlines, registerSummary, registerTimeline, sortRegisterRows, timelineAsOf } from '../src/frontend/components/model.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { Register } = await importBundled('src/frontend/register.jsx');
const textOf = (n) => (n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children));

const jira = {
  ok: true, jql: 'aiActRisk IS NOT EMPTY ORDER BY aiActNextDeadline ASC, updated DESC', total: 2, counts: { 'HIGH-RISK': 1, MINIMAL: 1 },
  issues: [
    { key: 'AI-2', summary: 'Spam filter', riskLabel: 'MINIMAL', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-13' },
    { key: 'AI-1', summary: 'CV ranking', riskLabel: 'HIGH-RISK', role: 'deployer', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14' },
  ],
};
const confluence = { ok: true, cql: 'type = page AND label IN ("aiact-transparency")', total: 1, counts: { TRANSPARENCY: 1 },
  pages: [{ id: '11', title: 'Support chatbot design', url: '/wiki/spaces/CS/pages/11', riskLabel: 'TRANSPARENCY', role: 'provider' }] };

test('register totals combine both sources, most serious first, and skip a failed source', () => {
  const s = registerSummary(jira, confluence);
  assert.equal(s.total, 3);
  assert.deepEqual(s.levels.map((l) => l.label), ['HIGH-RISK', 'TRANSPARENCY', 'MINIMAL']);
  assert.equal(registerSummary(jira, { ok: false, error: 'x' }).total, 2);
  assert.deepEqual(sortRegisterRows(jira.issues).map((r) => r.key), ['AI-1', 'AI-2']);
});

async function render(answer) {
  const calls = [];
  globalThis.__invoke = async (key, payload) => { calls.push({ key, payload }); return answer(payload); };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Register)); });
  return { r, calls, text: () => textOf(r.toJSON()) };
}

const tableOf = (r) => r.root.findAll((n) => n.type === 'DynamicTable' && n.props.head.cells[0].key === 'item');
const buttons = (r, label) => r.root.findAll((n) => ['Button', 'Pressable'].includes(n.type) && textOf(n.children).replace(/\s+/g, ' ').includes(label));

test('the register lists work items and pages in one table with links, figures and the queries to find them', async () => {
  const { r, text } = await render(() => ({ ok: true, jira, confluence }));
  const page = text();
  // Jira shows the page title itself, so the Jira register has no title of its own.
  assert.doesNotMatch(page, /AI Act register/);
  const all = r.root.findAll((n) => n.type === 'Link').map((l) => l.props.href);
  const links = all.filter((h) => !h.startsWith('https://eur-lex.europa.eu/'));
  assert.deepEqual(links.filter((h) => !h.includes('?')), ['/browse/AI-1', '/wiki/spaces/CS/pages/11', '/browse/AI-2']);
  assert.deepEqual(links.filter((h) => h.includes('?')).map((h) => h.split('?')[0]), ['/issues/', '/wiki/search']);
  assert.deepEqual(all.filter((h) => !links.includes(h)).map((h) => h.split('#')[1]), ['art_111', 'art_113'], 'the timeline links the articles that set its dates');
  assert.match(page, /aiActRisk IS NOT EMPTY/);
  assert.match(page, /High-risk/);
  assert.match(page, /2 Dec 2027/);
  const tables = tableOf(r);
  assert.equal(tables.length, 1, 'both products share one table');
  assert.deepEqual(tables[0].props.rows.map((row) => row.key), ['jira:AI-1', 'page:11', 'jira:AI-2'], 'most serious first');
  const types = tables[0].props.rows.map((row) => textOf(TestRenderer.create(row.cells[0].content).toJSON()));
  assert.match(types[0], /Jira work item/);
  assert.match(types[1], /Confluence page/);
  assert.match(page, /AI systems checked +3 +2 in Jira, 1 in Confluence/);
});

test('in Confluence the register has its own title', async () => {
  const { text } = await render(() => ({ ok: true, home: 'confluence', jira, confluence }));
  assert.match(text(), /^AI Act register/);
});

test('choosing a risk level narrows the table at once, says so in words and can be undone', async () => {
  const { r, calls, text } = await render(() => ({ ok: true, jira, confluence }));
  assert.match(text(), /Showing all 3 systems\./);
  await act(async () => { buttons(r, 'High-risk 1').at(-1).props.onClick(); });
  assert.deepEqual(tableOf(r)[0].props.rows.map((row) => row.key), ['jira:AI-1']);
  assert.match(text(), /Showing 1 of 3 systems: High-risk\./);
  assert.match(text(), /AI systems checked +3/, 'the figures keep counting the whole register');
  assert.ok(text().includes('aiActRisk = "HIGH-RISK"'), 'the search for the same systems follows the filter');
  assert.deepEqual(calls.map(({ key }) => key), ['registerList', 'quizStats'], 'a register that was read whole is not asked for again');
  await act(async () => { buttons(r, 'Show all')[0].props.onClick(); });
  assert.equal(tableOf(r)[0].props.rows.length, 3);
});

test('a list cut at its limit is asked for again by risk level, and keeps its rows on screen meanwhile', async () => {
  const issue = (n, riskLabel) => ({ key: `AI-${n}`, summary: `System ${n}`, riskLabel, nextDeadline: null });
  const first = Array.from({ length: 50 }, (_, n) => issue(n + 1, n ? 'MINIMAL' : 'HIGH-RISK'));
  let answerLevel;
  const { r, calls, text } = await render((payload) => (payload.riskLabel
    ? new Promise((resolve) => { answerLevel = resolve; })
    : { ok: true, jira: { ...jira, issues: first }, confluence }));
  assert.match(text(), /Only the first 50 Jira work items were read, so there may be more/);
  assert.match(text(), /AI systems checked +51\+ +50\+ in Jira, 1 in Confluence/, 'no total the data does not support');
  await act(async () => { buttons(r, 'High-risk 1').at(-1).props.onClick(); });
  assert.deepEqual(calls.at(-1), { key: 'registerList', payload: { riskLabel: 'HIGH-RISK' } });
  assert.deepEqual(tableOf(r)[0].props.rows.map((row) => row.key), ['jira:AI-1'], 'shows what it has');
  await act(async () => { answerLevel({ ok: true, jira: { ...jira, issues: [first[0], issue(77, 'HIGH-RISK')] }, confluence: { ...confluence, pages: [] } }); });
  assert.deepEqual(tableOf(r)[0].props.rows.map((row) => row.key), ['jira:AI-1', 'jira:AI-77'], 'each system once');
});

test('a source that failed shows a warning while the other still lists its items; empty sources explain what to do', async () => {
  const { text } = await render(() => ({ ok: true, jira: { ok: true, jql: 'q', counts: {}, issues: [] }, confluence: { ok: false, error: 'Confluence is not installed on this site.' } }));
  assert.match(text(), /Confluence pages could not be loaded/);
  assert.match(text(), /Confluence is not installed on this site/);
  assert.match(text(), /No work items checked yet/);
  assert.match(text(), /Save to work item/);
});

test('the register search narrows the table by name, and every column sorts by its sort values', async () => {
  const { r, text } = await render(() => ({ ok: true, jira, confluence }));
  const field = r.root.findAll((n) => n.type === 'Textfield')[0];
  assert.equal(r.root.findAll((n) => n.type === 'Label' && n.props.labelFor === field.props.id).length, 1);
  await act(async () => { field.props.onChange({ target: { value: 'cv' } }); });
  const [table] = tableOf(r);
  assert.deepEqual(table.props.rows.map((row) => row.key), ['jira:AI-1']);
  assert.match(text(), /Showing 1 of 3 systems: name contains “cv”\./);
  assert.ok(table.props.head.cells.every((c) => c.isSortable));
  // Risk sorts most serious first; a missing date sorts last.
  assert.ok(table.props.rows[0].cells[1].key.startsWith('02 2027-12-02'));
  await act(async () => { field.props.onChange({ target: { value: 'nothing like this' } }); });
  assert.equal(tableOf(r).length, 0);
  assert.match(text(), /No system matches: name contains “nothing like this”\./);
  await act(async () => { field.props.onChange({ target: { value: '' } }); });
  assert.equal(tableOf(r)[0].props.rows.length, 3);
  for (const row of tableOf(r)[0].props.rows) assert.ok(row.cells.every((cell) => typeof cell.key === 'string' && cell.key), 'sort values are strings');
  const links = r.root.findAll((n) => n.type === 'Link').map((l) => l.props.href);
  assert.ok(links.includes(`/issues/?jql=${encodeURIComponent(jira.jql)}`));
});

test('no two cells of a register row share a key, even when the rules date is the day of the check', async () => {
  const day = { nextDeadline: '2026-12-14', evaluatedAsOf: '2026-12-14', classifiedOn: '2026-12-14' };
  const issues = [{ key: 'AI-1', summary: 'CV ranking', riskLabel: 'HIGH-RISK', ...day }, { key: 'AI-2', summary: 'Spam filter', riskLabel: 'MINIMAL' }];
  const { r } = await render(() => ({ ok: true, jira: { ...jira, issues }, confluence }));
  const table = r.root.findAll((n) => n.type === 'DynamicTable' && n.props.head.cells[0].key === 'item')[0];
  for (const row of table.props.rows) assert.equal(new Set(row.cells.map((cell) => cell.key)).size, row.cells.length, row.key);
});

test('a product the register cannot read from here links to that product\'s register instead of an error', async () => {
  const { r, text } = await render(() => ({ ok: true, home: 'jira', jira: { ok: true, jql: 'q', counts: {}, issues: [] }, confluence: { ok: false, code: 'other_product', link: '/wiki/apps/a/b/ai-act-register', error: 'x' } }));
  assert.doesNotMatch(text(), /not available/);
  assert.match(text(), /Open the register in Confluence/);
  assert.equal(r.root.findAll((n) => n.type === 'Link' && n.props.href === '/wiki/apps/a/b/ai-act-register').length, 1);
});

test('Export evidence (CSV) asks for the current filter, opens the download and keeps a link while it works', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(2026, 11, 14, 9, 55) });
  globalThis.__opened = [];
  const url = 'https://abc.hello.atlassian-dev.net/x1/zz?t=' + 'ab'.repeat(24);
  let exporting = false;
  const { r, calls, text } = await render(() => (exporting
    ? { ok: true, url, filename: 'actpath-ai-act-evidence-2026-12-14.csv', rows: 3, minutes: 10 }
    : { ok: true, jira, confluence }));
  exporting = true;
  const button = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Export evidence (CSV)')[0];
  assert.ok(button, 'export button shown when the register has results');
  await act(async () => { await button.props.onClick(); });
  assert.deepEqual(calls.at(-1), { key: 'exportEvidence', payload: {} });
  assert.deepEqual(globalThis.__opened, [url]);
  const link = r.root.findAll((n) => n.type === 'Link' && n.props.href === url);
  assert.deepEqual(link.map((n) => textOf(n.children)), ['Download actpath-ai-act-evidence-2026-12-14.csv']);
  assert.match(text(), /It covers 3 AI systems\. The link works for 10 minutes, until 10:05\./);
  await act(async () => { t.mock.timers.tick(10 * 60_000); });
  assert.match(text(), /The download link has expired/);
  assert.equal(r.root.findAll((n) => n.type === 'Link' && n.props.href === url).length, 0, 'no dead link stays on the page');
  await act(async () => { await button.props.onClick(); });
  assert.match(text(), /until 10:15\./, 'a new export starts a new countdown');
});

test('the message of an export belongs to the risk level it was made for', async () => {
  globalThis.__opened = [];
  const url = `https://abc.hello.atlassian-dev.net/x1/zz?t=${'cd'.repeat(24)}`;
  let exporting = false;
  const { r, text } = await render(() => (exporting ? { ok: true, url, filename: 'evidence.csv', rows: 3, minutes: 10 } : { ok: true, jira, confluence }));
  exporting = true;
  await act(async () => { await buttons(r, 'Export evidence (CSV)')[0].props.onClick(); });
  assert.match(text(), /It covers 3 AI systems/);
  exporting = false;
  await act(async () => { buttons(r, 'High-risk 1').at(-1).props.onClick(); });
  assert.doesNotMatch(text(), /It covers 3 AI systems/, 'the table now shows one system');
});

test('the closed "Sample data" tab asks Jira for nothing until it is opened', async () => {
  const eager = { '@forge/react': fileURLToPath(new URL('./support/forge-react-eager-tabs.js', import.meta.url)) };
  const { Register: Page } = await importBundled('src/frontend/register.jsx', eager);
  const calls = [];
  globalThis.__invoke = async (key) => { calls.push(key); return key === 'registerList' ? { ok: true, home: 'jira', jira, confluence } : { ok: true, projects: [], samples: null }; };
  let page;
  await act(async () => { page = TestRenderer.create(React.createElement(Page)); });
  assert.ok(!calls.includes('sampleProjects'), calls.join(', '));
  const tabs = page.root.findAll((n) => n.type === 'Tabs').find((n) => n.props.id === 'actpath-register-tabs');
  const titles = tabs.findAll((n) => n.type === 'Tab').map((n) => textOf(n.children));
  await act(async () => { tabs.props.onChange(titles.indexOf('Sample data')); });
  assert.ok(calls.includes('sampleProjects'));
  await act(async () => { page.unmount(); });
});

test('a reload that fails keeps the register on screen and says so once', async () => {
  let down = false;
  const { r, text, calls } = await render(() => {
    if (down) throw new Error('Function timed out');
    return { ok: true, jira, confluence: { ok: false, code: 'site_error', error: 'HTTP 503' } };
  });
  assert.match(text(), /Confluence pages could not be loaded, so they are missing here\./);
  down = true;
  await act(async () => { await buttons(r, 'Try again')[0].props.onClick(); });
  assert.deepEqual(calls.map(({ key }) => key).filter((key) => key !== 'quizStats'), ['registerList', 'registerList']);
  assert.match(text(), /The register could not be loaded again, so this is how it was before\./);
  assert.deepEqual(tableOf(r)[0].props.rows.map((row) => row.key), ['jira:AI-1', 'jira:AI-2']);
  assert.doesNotMatch(text(), /timed out|took too long/, 'the button says what to do');
  down = false;
  await act(async () => { await buttons(r, 'Try again')[0].props.onClick(); });
  assert.doesNotMatch(text(), /could not be loaded again/);
});

test('while the register reloads it keeps its rows, and the first load shows its layout', async () => {
  let release;
  const { r, text } = await render(() => new Promise((resolve) => { release = resolve; }));
  assert.equal(r.root.findAll((n) => n.type === 'Stack' && n.props.testId === 'actpath-loading').length, 1);
  assert.doesNotMatch(text(), /No AI systems checked yet|AI systems checked/, 'nothing is claimed before the answer');
  await act(async () => { release({ ok: true, jira, confluence: { ok: false, code: 'site_error', error: 'HTTP 503' } }); });
  assert.equal(r.root.findAll((n) => n.props?.testId === 'actpath-loading').length, 0);
  await act(async () => { buttons(r, 'Try again')[0].props.onClick(); });
  assert.match(text(), /Updating…/);
  assert.equal(tableOf(r)[0].props.rows.length, 2);
  await act(async () => { release({ ok: true, jira, confluence }); });
  assert.doesNotMatch(text(), /Updating…/);
  assert.equal(tableOf(r)[0].props.rows.length, 3);
});

test('an empty register offers no export', async () => {
  const { r } = await render(() => ({ ok: true, jira: { ok: true, issues: [] }, confluence: { ok: true, pages: [] } }));
  assert.equal(r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Export evidence (CSV)').length, 0);
});

test('register deadlines: the nearest date ahead with its systems, and saved dates that have passed', () => {
  const j = { ok: true, issues: [
    { key: 'AI-1', nextDeadline: '2027-08-02' }, { key: 'AI-2', nextDeadline: '2027-08-02' },
    { key: 'AI-3', nextDeadline: '2028-08-02' }, { key: 'AI-4', nextDeadline: '2026-08-02' }, { key: 'AI-5', nextDeadline: null },
  ] };
  const c = { ok: true, pages: [{ id: '9', title: 'Loan scoring', nextDeadline: '2027-08-02' }] };
  const d = registerDeadlines(j, c, '2027-07-31');
  assert.deepEqual(d.next, { date: '2027-08-02', days: 2, count: 3, names: ['AI-1', 'AI-2', 'Loan scoring'] });
  assert.deepEqual(d.passed, { count: 1, names: ['AI-4'] });
  assert.equal(d.dated, 5);
  assert.equal(registerDeadlines(j, { ok: false }, '2027-08-02').next.days, 0);
  assert.equal(registerDeadlines({ ok: false }, { ok: false }).next, null);
  assert.deepEqual([daysAway(0), daysAway(1), daysAway(12)], ['today', 'tomorrow', 'in 12 days']);
});

test('the register shows when the next duties start and which results to check again', async () => {
  const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  const j = { ...jira, issues: [
    { key: 'AI-1', summary: 'CV ranking', riskLabel: 'HIGH-RISK', role: 'deployer', nextDeadline: soon, classifiedOn: '2026-12-14' },
    { key: 'AI-3', summary: 'Exam scoring', riskLabel: 'HIGH-RISK', role: 'provider', nextDeadline: '2020-08-02', classifiedOn: '2020-01-01' },
  ] };
  const { text } = await render(() => ({ ok: true, jira: j, confluence }));
  const page = text();
  assert.match(page, /Next duties start in +10 days/);
  assert.match(page, /in 10 days/);
  assert.match(page, /Need action now +1 +1 past a saved date/);
  assert.match(page, /Passed, check again/);
});

test('the Jira register offers sample data, creates it in the chosen project and reloads', async () => {
  const sample = (role, key, summary, fields = {}) => ({ role, key, summary, verdict: null, check: false, ...fields });
  const replies = {
    registerList: () => ({ ok: true, home: 'jira', jira: { ...jira, issues: [], counts: {}, total: 0 }, confluence }),
    sampleProjects: () => ({ ok: true, projects: [{ key: 'AI', name: 'AI systems' }], samples: null }),
    resetSampleData: (payload) => { assert.deepEqual(payload, { projectKey: 'AI', confirmed: true }); return { ok: true, projectKey: 'AI', deleted: ['AI-2'], skipped: [{ role: 'epic', key: 'AI-1', summary: 'Hiring assistant', reason: 'It has sub-tasks, so ActPath left it and them alone.' }] }; },
    createSampleData: (payload) => (payload.role ? { ok: true, role: payload.role, key: 'AI-1', verdict: 'HIGH-RISK' } : {
      ok: true, projectKey: 'AI', failed: [], items: [
        sample('epic', 'AI-1', 'Hiring assistant', { check: true }),
        sample('story', 'AI-2', 'Train the scoring model for the new ranking service'),
        sample('task', 'AI-3', 'Customer support chatbot'),
      ],
    }),
  };
  const calls = [];
  globalThis.__invoke = async (key, payload) => { calls.push([key, payload]); return replies[key](payload); };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Register)); });
  const button = (label) => r.root.findAll((n) => ['Button', 'LoadingButton'].includes(n.type) && textOf(n.props.children).includes(label))[0];
  assert.match(textOf(r.toJSON()), /Start here/);
  await act(async () => { await button('Create sample work items').props.onClick(); });
  const page = textOf(r.toJSON());
  assert.match(page, /Your sample work items are in AI systems \(AI\) 1 checked, 2 waiting for you/);
  assert.match(page, /Next: Hiring assistant.*Open AI-1/);
  assert.match(page, /AI-3 Customer support chatbot +Needs your answer/);
  assert.deepEqual(calls.map(([key]) => key).filter((key) => key !== 'quizStats'), ['registerList', 'sampleProjects', 'createSampleData', 'createSampleData', 'registerList']);
  assert.deepEqual(calls.filter(([key]) => key === 'createSampleData').map(([, payload]) => payload), [{ projectKey: 'AI' }, { projectKey: 'AI', role: 'epic' }]);
  const removals = () => calls.filter(([key]) => key === 'resetSampleData').length;
  await act(async () => { await button('Remove the samples').props.onClick(); });
  assert.match(textOf(r.toJSON()), /ActPath deletes only the work items it created here/);
  assert.equal(removals(), 0);
  await act(async () => { await button('Keep them').props.onClick(); });
  assert.equal(removals(), 0);
  await act(async () => { await button('Remove the samples').props.onClick(); });
  await act(async () => { await button('Remove the samples').props.onClick(); });
  assert.equal(removals(), 1);
  assert.deepEqual(calls.at(-1), ['registerList', {}]);
  assert.match(textOf(r.toJSON()), /1 sample work item removed/);
  assert.match(textOf(r.toJSON()), /AI-1 {2}Hiring assistant: It has sub-tasks/);
});

test('a system whose edited text gets another verdict stands out, with both verdicts in words', async () => {
  const j = { ...jira, issues: [
    { key: 'AI-2', summary: 'Spam filter', riskLabel: 'MINIMAL', stale: true, recheck: { status: 'classified', riskLabel: 'HIGH-RISK', changed: true } },
    { key: 'AI-5', summary: 'Route finder', riskLabel: 'MINIMAL', stale: true, recheck: { status: 'classified', riskLabel: 'MINIMAL', changed: false } },
    { key: 'AI-6', summary: 'Invoice sorter', riskLabel: 'MINIMAL' },
  ] };
  const { r, text } = await render(() => ({ ok: true, jira: j, confluence: { ok: true, pages: [] } }));
  assert.match(text(), /Need action now +2 +1 with a new verdict after an edit, 1 edited since/);
  const risk = Object.fromEntries(tableOf(r)[0].props.rows.map((row) => [row.key, textOf(TestRenderer.create(row.cells[1].content).toJSON()).replace(/\s+/g, ' ')]));
  assert.equal(risk['jira:AI-2'], 'Minimal risk Edited since Re-check of the new text: High-risk');
  assert.equal(risk['jira:AI-5'], 'Minimal risk Edited since Re-check of the new text: same verdict');
  assert.equal(risk['jira:AI-6'], 'Minimal risk');
});

test('law timeline: every saved date with its systems and duties, and the register as of a chosen day', () => {
  const j = { ok: true, issues: [
    { key: 'AI-1', nextDeadline: '2027-12-02', dutyDates: [{ date: '2025-02-02', count: 2 }, { date: '2027-12-02', count: 9 }] },
    { key: 'AI-4', nextDeadline: '2027-12-02', dutyDates: [{ date: '2027-12-02', count: 3 }] },
  ] };
  const c = { ok: true, pages: [{ id: '11', title: 'Old page', nextDeadline: '2026-08-02' }] };
  const t = registerTimeline(j, c, '2026-12-14');
  assert.deepEqual(t.dates.map((d) => d.date), ['2025-02-02', '2026-08-02', '2027-12-02']);
  assert.deepEqual(t.dates[2].systems, ['AI-1', 'AI-4']);
  assert.equal(t.dates[2].duties, 12);
  assert.equal(t.dates[1].dutiesKnown, false);
  assert.equal(t.partial, true);
  assert.equal(t.systems, 3);
  const now = timelineAsOf(t, '2026-12-14');
  assert.equal(now.systems, 2);
  assert.equal(now.dutiesKnown, false);
  assert.equal(now.next.date, '2027-12-02');
  assert.equal(now.next.duties, 12);
  const later = timelineAsOf(t, '2027-12-02');
  assert.equal(later.systems, 3);
  assert.equal(later.next, null);
  assert.equal(registerTimeline({ ok: false }, { ok: false }).dates.length, 0);
});

test('the register shows the law timeline and recounts when another day is chosen', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const ahead = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const j = { ...jira, issues: [
    { key: 'AI-1', summary: 'CV ranking', riskLabel: 'HIGH-RISK', role: 'provider', nextDeadline: ahead, classifiedOn: today,
      dutyDates: [{ date: '2025-02-02', count: 1 }, { date: ahead, count: 7 }] },
  ] };
  const { r, text } = await render(() => ({ ok: true, jira: j, confluence: { ok: true, pages: [] } }));
  assert.match(text(), /Law timeline/);
  assert.match(text(), /1 of 1/);
  assert.match(text(), /in 30 days/);
  const step = (date) => r.root.findAll((n) => n.type === 'Pressable' && n.props.testId === `actpath-timeline-${date}`)[0];
  const asOf = () => textOf(r.root.findAll((n) => n.props?.testId === 'actpath-register-asof')[0]).replace(/\s+/g, ' ');
  assert.match(asOf(), /As of today/);
  assert.match(asOf(), /Duties that apply 1 /, 'one duty applies today');
  assert.match(textOf(step(ahead)), /8 duties/, 'the step says how many duties apply by then');
  assert.match(textOf(step(ahead)), /7 duties start for AI-1/);
  assert.match(textOf(step('2025-02-02')), /Prohibited practices and AI literacy/, 'a date of the law says what starts to apply');
  assert.match(textOf(step(today)), /Today/);
  await act(async () => { step(ahead).props.onClick(); });
  assert.match(asOf(), /Duties that apply 8 7 more than today/);
  assert.match(asOf(), /None saved No later date in the saved results after/);
  assert.match(asOf(), /AI-1 CV ranking/, 'the systems of the chosen day are listed');
});

test('register rows show the human review state for gated verdicts', async () => {
  const j = { ...jira, issues: [
    { key: 'AI-1', summary: 'CV ranking', riskLabel: 'HIGH-RISK', review: { state: 'unreviewed' } },
    { key: 'AI-4', summary: 'Exam proctoring', riskLabel: 'HIGH-RISK', stale: true, review: { state: 'stale' } },
    { key: 'AI-2', summary: 'Spam filter', riskLabel: 'MINIMAL', review: { state: 'unreviewed' } },
  ] };
  const { r } = await render(() => ({ ok: true, jira: j, confluence }));
  const tags = r.root.findAll((n) => n.type === 'Lozenge').map((n) => textOf(n.children));
  assert.ok(tags.includes('Needs review'));
  assert.ok(tags.includes('Review out of date'));
  assert.ok(tags.includes('Edited since'));
  assert.equal(tags.filter((t) => t === 'Needs review').length, 1, 'a minimal-risk item does not ask for a review');
});

test('local evidence opens a native modal, never a URL, and offers exact-byte fallback', async (t) => {
  const csv = '\ufeffSource,Name\r\nJira,Évaluation\r\n# actpath-signature none (no signing key configured)\r\n';
  const filename = 'actpath-ai-act-evidence-2026-12-14.csv';
  globalThis.__opened = [];
  let exporting = false;
  const descriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard');
  let copied, deny = false;
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    configurable: true, value: { writeText: async (value) => { if (deny) throw new Error('Permission denied'); copied = value; } },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis.navigator, 'clipboard', descriptor);
    else delete globalThis.navigator.clipboard;
  });
  const { r, text, calls } = await render(() => exporting
    ? { ok: true, csv, filename, rows: 1 } : { ok: true, jira, confluence });
  exporting = true;
  const button = (label) => r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === label)[0];
  await act(async () => { await button('Export evidence (CSV)').props.onClick(); });
  assert.deepEqual(calls.at(-1), { key: 'exportEvidence', payload: {} });
  assert.deepEqual(globalThis.__opened, []);
  assert.equal(r.root.findAllByType('Modal').length, 1);
  const csvField = r.root.findAllByType('TextArea').find((n) => n.props.id === 'actpath-local-csv');
  assert.equal(csvField.props.value, csv);
  assert.equal(csvField.props.isReadOnly, true);
  await act(async () => { await button('Copy CSV').props.onClick(); });
  assert.equal(copied, csv);
  assert.match(text(), /CSV copied/);
  deny = true;
  await act(async () => { await button('Copy CSV').props.onClick(); });
  assert.match(text(), /Clipboard access is unavailable/);
  await act(async () => { await button('Download CSV').props.onClick(); });
  assert.match(text(), /cannot start a download/);
  await act(async () => { await button('Show exact-byte copy (Base64)').props.onClick(); });
  const base64 = r.root.findAllByType('TextArea').find((n) => n.props.id === 'actpath-local-base64').props.value;
  assert.deepEqual(Buffer.from(base64, 'base64'), Buffer.from(csv, 'utf8'));
  await act(async () => { await button('Close').props.onClick(); });
  assert.equal(r.root.findAllByType('Modal').length, 0);
  assert.equal(globalThis.__opened.length, 0);
});

test('browser download creates a Blob with the exact CSV, BOM and CRLF bytes', async (t) => {
  const { downloadCsv } = await importBundled('src/frontend/components/ExportEvidence.jsx');
  const csv = '\ufeffSource,Name\r\nJira,Évaluation\r\n';
  const filename = 'evidence.csv';
  let clicked = false, removed = false, appended = false, blob;
  const anchor = { click: () => { clicked = true; }, remove: () => { removed = true; } };
  const originalDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => { assert.equal(tag, 'a'); return anchor; }, body: { appendChild: (node) => { assert.equal(node, anchor); appended = true; } } };
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = (value) => { blob = value; return 'blob:local-evidence'; };
  let revoke;
  const revoked = new Promise((resolve) => { revoke = resolve; });
  URL.revokeObjectURL = (url) => revoke(url);
  t.after(() => { globalThis.document = originalDoc; URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke; });
  downloadCsv(csv, filename);
  assert.ok(clicked && appended && removed);
  assert.equal(anchor.download, filename);
  assert.equal(anchor.href, 'blob:local-evidence');
  assert.equal(blob.type, 'text/csv;charset=utf-8');
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), Buffer.from(csv, 'utf8'));
  assert.equal(await revoked, 'blob:local-evidence');
});
