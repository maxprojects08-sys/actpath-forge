import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { registerSummary, sortRegisterRows } from '../src/frontend/components/model.js';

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

test('the register lists work items and pages with links, totals and the queries to find them', async () => {
  const { r, text } = await render(() => ({ ok: true, jira, confluence }));
  const page = text();
  // Jira shows the page title itself, so the Jira register has no title of its own.
  assert.doesNotMatch(page, /AI Act register/);
  const links = r.root.findAll((n) => n.type === 'Link').map((l) => l.props.href);
  assert.deepEqual(links.filter((h) => !h.includes('?')), ['/browse/AI-1', '/browse/AI-2', '/wiki/spaces/CS/pages/11']);
  assert.deepEqual(links.filter((h) => h.includes('?')).map((h) => h.split('?')[0]), ['/issues/', '/wiki/search']);
  assert.match(page, /aiActRisk IS NOT EMPTY/);
  assert.match(page, /High-risk/);
  assert.match(page, /2 Dec 2027/);
  const tables = r.root.findAll((n) => n.type === 'DynamicTable');
  assert.equal(tables.length, 2);
});

test('in Confluence the register has its own title and lists pages first', async () => {
  const { text } = await render(() => ({ ok: true, home: 'confluence', jira, confluence }));
  assert.match(text(), /^AI Act register/);
  assert.ok(text().indexOf('Confluence pages 1 page') < text().indexOf('Jira work items 2 work items'));
});

test('filtering by risk asks the resolver for that level only', async () => {
  const { r, calls } = await render(() => ({ ok: true, jira, confluence }));
  const high = r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'High-risk')[0];
  await act(async () => { high.props.onClick(); });
  assert.deepEqual(calls.at(-1), { key: 'registerList', payload: { riskLabel: 'HIGH-RISK' } });
});

test('a source that failed shows a warning while the other still lists its items; empty sources explain what to do', async () => {
  const { text } = await render(() => ({ ok: true, jira: { ok: true, jql: 'q', counts: {}, issues: [] }, confluence: { ok: false, error: 'Confluence is not installed on this site.' } }));
  assert.match(text(), /Confluence pages: not available/);
  assert.match(text(), /Confluence is not installed on this site/);
  assert.match(text(), /No work items checked yet/);
  assert.match(text(), /Save to work item/);
});

test('the register search narrows both tables by name, and each table sorts by its sort values', async () => {
  const { r, text } = await render(() => ({ ok: true, jira, confluence }));
  const field = r.root.findAll((n) => n.type === 'Textfield')[0];
  assert.equal(r.root.findAll((n) => n.type === 'Label')[0].props.labelFor, field.props.id);
  await act(async () => { field.props.onChange({ target: { value: 'cv' } }); });
  const tables = r.root.findAll((n) => n.type === 'DynamicTable');
  assert.equal(tables.length, 1);
  assert.deepEqual(tables[0].props.rows.map((row) => row.key), ['AI-1']);
  assert.match(text(), /1 of 2/);
  assert.match(text(), /No pages match “cv”/);
  assert.ok(tables[0].props.head.cells.every((c) => c.isSortable));
  // Risk sorts most serious first; a missing date sorts last.
  const riskKeys = Object.fromEntries(tables[0].props.rows.map((row) => [row.key, row.cells[1].key]));
  assert.ok(riskKeys['AI-1'].startsWith('02 '));
  await act(async () => { field.props.onChange({ target: { value: '' } }); });
  const links = r.root.findAll((n) => n.type === 'Link').map((l) => l.props.href);
  assert.ok(links.includes(`/issues/?jql=${encodeURIComponent(jira.jql)}`));
});

test('a product the register cannot read from here links to that product\'s register instead of an error', async () => {
  const { r, text } = await render(() => ({ ok: true, home: 'jira', jira: { ok: true, jql: 'q', counts: {}, issues: [] }, confluence: { ok: false, code: 'other_product', link: '/wiki/apps/a/b/ai-act-register', error: 'x' } }));
  assert.doesNotMatch(text(), /not available/);
  assert.match(text(), /Open the register in Confluence/);
  assert.equal(r.root.findAll((n) => n.type === 'Link' && n.props.href === '/wiki/apps/a/b/ai-act-register').length, 1);
});

test('Export evidence (CSV) asks for the current filter, opens the download and keeps a link', async () => {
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
  assert.match(text(), /3 AI systems exported\. +Download actpath-ai-act-evidence-2026-12-14\.csv/);
});

test('an empty register offers no export', async () => {
  const { r } = await render(() => ({ ok: true, jira: { ok: true, issues: [] }, confluence: { ok: true, pages: [] } }));
  assert.equal(r.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Export evidence (CSV)').length, 0);
});
