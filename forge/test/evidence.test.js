// One-click evidence export: CSV rows, spreadsheet-safe cells, the short-lived download and the web trigger.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNS, reviewCells, csvCell, evidenceRows, exportFilename, exportUrl, prepareExport, serveExport, setExportStore, stashExport, toCsv } from '../src/evidence.js';
import { appendDecision, readDecisions, setDecisionStore } from '../src/decisions.js';

let saved;
beforeEach(() => {
  saved = new Map();
  setExportStore({ get: async (k) => saved.get(k), set: async (k, v) => { saved.set(k, v); } });
  const logs = new Map();
  setDecisionStore({ get: async (k) => logs.get(k), set: async (k, v) => { logs.set(k, v); } });
});

const register = {
  jira: {
    ok: true,
    issues: [{
      key: 'PLAT-1', id: '101', summary: 'CV ranker, "v2"', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk AI system', role: 'deployer',
      annexIiiPoints: '4(a)', articles: ['Article 26', 'Article 4'], dutyCount: 8, nextDeadline: '2027-12-02', classifiedOn: '2026-12-14',
      stale: true, recheck: { status: 'classified', riskLabel: 'MINIMAL' }, textHash: 'aa11',
      review: { state: 'stale', reviewedAt: '2026-12-14T11:00:00.000Z', independent: true },
    }],
  },
  confluence: { ok: true, pages: [{ id: '42', title: '=HYPERLINK("x")', url: '/wiki/spaces/E/pages/42', riskLabel: 'MINIMAL', textHash: 'bb22' }] },
};

test('csv cells are quoted when needed and never run as formulas', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a, b'), '"a, b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('-2'), "'-2");
  assert.equal(csvCell(['Article 4', 'Article 26']), '"Article 4; Article 26"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(8), '8');
});

test('the logs of a long register are read together, and the rows keep its order', async () => {
  const issues = Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), key: `PLAT-${i + 1}`, riskLabel: 'MINIMAL' }));
  let open = 0;
  let most = 0;
  const readLog = async () => { open += 1; most = Math.max(most, open); await new Promise(setImmediate); open -= 1; return null; };
  const rows = await evidenceRows({ jira: { ok: true, issues }, confluence: { ok: true, pages: [{ id: '42', riskLabel: 'MINIMAL' }] } }, { readLog });
  assert.equal(most, 31, 'one after the other this took as long as 31 reads');
  assert.deepEqual(rows.map((row) => row[1]), [...issues.map(({ key }) => key), '42']);
});

test('one row per AI system, with links, edit state and the decision-log check', async () => {
  await appendDecision('issue', '101', { action: 'saved', riskLabel: 'HIGH-RISK', textHash: 'aa11' });
  const rows = await evidenceRows(register, { siteUrl: 'https://x.atlassian.net/' });
  assert.equal(rows.length, 2);
  const [jira, page] = rows.map((r) => Object.fromEntries(COLUMNS.map((c, i) => [c, r[i]])));
  assert.equal(jira.Link, 'https://x.atlassian.net/browse/PLAT-1');
  assert.equal(jira['Edited since saved'], 'Yes');
  assert.equal(jira['Re-check of the new text'], 'MINIMAL');
  assert.equal(jira['Decision log entries'], 1);
  assert.equal(jira['Decision log check'], 'Verified');
  assert.equal(jira['Latest log hash'], (await readDecisions('issue', '101')).entries[0].hash);
  assert.equal(jira['Human review'], 'Out of date');
  assert.equal(jira['Reviewed on'], '2026-12-14');
  assert.equal(jira['Independent reviewer'], 'Yes');
  assert.equal(page['Human review'], 'n/a');
  assert.equal(page.Source, 'Confluence');
  assert.equal(page.Link, 'https://x.atlassian.net/wiki/spaces/E/pages/42');
  assert.equal(page['Decision log check'], 'No entries');
  assert.equal(page['Edited since saved'], 'No');
});

test('a saved result that differs from its log is flagged in the export', async () => {
  await appendDecision('issue', '101', { action: 'saved', riskLabel: 'MINIMAL', textHash: 'aa11' });
  const [row] = await evidenceRows({ jira: register.jira });
  assert.equal(row[COLUMNS.indexOf('Decision log check')], 'Saved result differs from the log');
});

test('a source that failed to load is left out, not an error', async () => {
  const rows = await evidenceRows({ jira: { ok: false }, confluence: register.confluence });
  assert.equal(rows.length, 1);
});

test('the CSV has a BOM, a header row and CRLF line ends', async () => {
  const csv = toCsv(await evidenceRows(register));
  assert.ok(csv.startsWith('﻿Source,Key or page id,Name'));
  assert.equal(csv.split('\r\n').length, 4);
  assert.match(csv, /"CV ranker, ""v2"""/);
  assert.match(csv, /'=HYPERLINK\(""x""\)/);
});

test('download: the web trigger serves the stashed file by token, and refuses bad or expired tokens', async () => {
  const token = await stashExport('a,b\r\n', 'actpath-ai-act-evidence-2026-12-14.csv', { now: 1000 });
  assert.match(token, /^[0-9a-f]{48}$/);
  const ok = await serveExport({ queryParameters: { t: [token] } }, { now: 2000 });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.headers['Content-Type'], ['text/csv; charset=utf-8']);
  assert.deepEqual(ok.headers['Content-Disposition'], ['attachment; filename="actpath-ai-act-evidence-2026-12-14.csv"']);
  assert.equal(ok.body, 'a,b\r\n# actpath-signature none (no signing key configured)\r\n');
  assert.doesNotMatch(ok.body, /PRIVATE KEY/);
  assert.equal((await serveExport({ queryParameters: { t: [token] } }, { now: 1000 + 11 * 60 * 1000 })).statusCode, 404);
  assert.equal((await serveExport({ queryParameters: { t: ['../etc'] } })).statusCode, 400);
  assert.equal((await serveExport({})).statusCode, 400);
});

test('the download link is the web trigger URL plus the token', async () => {
  const url = await exportUrl('ab'.repeat(24), async (key) => { assert.equal(key, 'actpath-evidence-download'); return 'https://abc.hello.atlassian-dev.net/x1/zz'; });
  assert.equal(url, `https://abc.hello.atlassian-dev.net/x1/zz?t=${'ab'.repeat(24)}`);
});

test('file names say the date and the filter', () => {
  const day = new Date('2026-12-14T10:00:00Z');
  assert.equal(exportFilename(day), 'actpath-ai-act-evidence-2026-12-14.csv');
  assert.equal(exportFilename(day, 'HIGH-RISK'), 'actpath-ai-act-evidence-high-risk-2026-12-14.csv');
});

test('review cells: no names, and nothing about independence before a review exists', () => {
  assert.deepEqual(reviewCells({ state: 'reviewed', reviewedAt: '2026-12-14T11:00:00Z', independent: false }), ['Reviewed', '2026-12-14', 'No']);
  assert.deepEqual(reviewCells({ state: 'unreviewed', reviewedAt: null, independent: null }), ['Not reviewed', '', '']);
  assert.deepEqual(reviewCells(null), ['n/a', '', '']);
});

test('an export that Forge storage cannot hold says what to do, and nothing is stored', async () => {
  // Forge keeps values up to 240 KiB: https://developer.atlassian.com/platform/forge/limits-kvs-ce/
  const result = await prepareExport([['Jira', 'AI-1', '"'.repeat(130 * 1024)]], 'export.csv');
  assert.deepEqual([result.ok, result.code, result.retryable], [false, 'invalid_input', false]);
  assert.match(result.error, /too large.+narrower risk filter/i);
  assert.equal(saved.size, 0);
});
