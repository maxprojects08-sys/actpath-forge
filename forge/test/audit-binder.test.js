import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const stored = new Map();
const kvs = { get: async (key) => stored.get(key), set: async (key, value) => stored.set(key, value) };
mock.module('@forge/kvs', { namedExports: { kvs } });
class FakeResolver {
  constructor() { this.definitions = {}; }
  define(key, handler) { this.definitions[key] = handler; }
  getDefinitions() { return this.definitions; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { collectBinderEvidence, prepareAuditBinder, serveAuditBinder } = await import('../src/binder/export.js');
const { buildAuditBinder, VERIFY_URL } = await import('../src/binder/build.js');
const { widthOf, wrap } = await import('../src/binder/fonts.js');
const { evidenceRows, toCsv } = await import('../src/evidence.js');
const { withDecision } = await import('../src/decisions.js');
const { splitTrailer, verifyTrailer } = await import('../src/signing.js');
const { evidenceDownload, resolver } = await import('../src/index.js');
const { DEFAULT_SETTINGS, normaliseSettings } = await import('../src/review.js');
const { RegisterView } = await importBundled('src/frontend/register.jsx');
const { AuditBinder } = await importBundled('src/frontend/components/AuditBinder.jsx');

const day = '2026-12-16';
const now = new Date(day + 'T09:00:00Z');
const siteUrl = 'https://example.atlassian.net';
const workItem = {
  id: '84', key: 'HR-42', summary: 'Audit (work item) – café', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk employment use',
  role: 'provider', dutyCount: 6, nextDeadline: '2027-12-02', articles: ['Article 16', 'Annex III'],
  classifiedOn: day, evaluatedAsOf: '2026-12-15', dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 5 }],
  datedDuties: [{ title: 'Help your staff understand the AI they use', article: 'Article 4(1)', date: '2025-02-02' }, { title: 'Ensure compliance', article: 'Article 16', date: '2027-12-02' }],
  review: { state: 'reviewed', independent: true, reviewedAt: day }, textHash: 'a'.repeat(64),
};
const design = {
  id: '90', title: 'Customer assistant design', url: '/wiki/pages/viewpage.action?pageId=90', riskLabel: 'TRANSPARENCY',
  role: 'provider', dutyCount: 2, articles: ['Article 50'], classifiedOn: day, evaluatedAsOf: '2026-12-15',
  dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2026-08-02', count: 1 }],
};
const register = { jira: { ok: true, issues: [workItem] }, confluence: { ok: true, pages: [design] } };
const saved = withDecision(undefined, { action: 'saved', riskLabel: workItem.riskLabel, textHash: workItem.textHash }, now);
const dossier = withDecision(undefined, { action: 'dossier', note: 'fingerprint abcdef0123456789, page 91' }, now);
const rows = await evidenceRows(register, {
  siteUrl, readLog: async (kind) => kind === 'issue' ? saved.log : dossier.log,
});
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
const params = { key: privateKey, issuedOn: day, siteUrl,
  plans: new Map([['HR-42', '3 of 5 visible compliance tasks complete']]),
  duties: new Map([['HR-42', { dated: workItem.datedDuties, counts: workItem.dutyDates }], ['90', { dated: [], counts: design.dutyDates }]]),
};

function attachedCsv(pdf) {
  const match = /\/Type \/EmbeddedFile[^\n]*\nstream\n([a-f0-9]+)>\nendstream/.exec(pdf);
  assert.ok(match, 'PDF has an embedded file');
  return inflateSync(Buffer.from(match[1], 'hex')).toString('utf8');
}

const CP1252 = new TextDecoder('windows-1252');
const plain = (literal) => CP1252.decode(Uint8Array.from(literal.match(/\\[0-7]{3}|\\.|[^\\]/g) ?? [],
  (part) => (/^\\[0-7]/.test(part) ? parseInt(part.slice(1), 8) : part.at(-1).charCodeAt(0))));

/** The texts of each page in drawing order: [{ size, font, x, y, text }], y from the bottom as in the PDF. */
function pagesOf(pdf) {
  const object = (id) => new RegExp(`(?:^|\\n)${id} 0 obj\\n([\\s\\S]*?)\\nendobj`).exec(pdf)[1];
  const kids = /\/Kids \[([^\]]*)\]/.exec(pdf)[1].match(/\d+(?= 0 R)/g);
  return kids.map((id) => {
    const page = object(id);
    const body = object(/\/Contents (\d+)/.exec(page)[1]);
    const texts = [...body.matchAll(/BT \/F(\d) ([\d.]+) Tf [\d. ]+ rg ([-\d.]+) ([-\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj ET/g)]
      .map(([, font, size, x, y, text]) => ({ font: ['regular', 'bold', 'mono'][font - 1], size: Number(size), x: Number(x), y: Number(y), text: plain(text) }));
    const links = (/\/Annots \[([^\]]*)\]/.exec(page)[1].match(/\d+(?= 0 R)/g) ?? []).map(object);
    return {
      id, texts, text: texts.map(({ text }) => text).join(' '),
      urls: links.flatMap((link) => (/\/URI \(((?:\\.|[^\\)])*)\)/.exec(link) ?? []).slice(1).map(plain)),
      jumps: links.flatMap((link) => (/\/Dest \[(\d+) 0 R/.exec(link) ?? []).slice(1)).map((target) => kids.indexOf(target) + 1),
    };
  });
}

test('the deterministic binder carries an exact, verifiable CSV, log hash, plan, dossier and offline instructions', () => {
  const first = buildAuditBinder(rows, params);
  const second = buildAuditBinder(rows, params);
  assert.deepEqual(first, second);
  assert.match(first.pdf, /^%PDF-1\.7/);
  const offset = Number(/startxref\n(\d+)/.exec(first.pdf)[1]);
  assert.equal(first.pdf.slice(offset, offset + 4), 'xref');
  assert.match(first.pdf, /^[\x20-\x7e\n]*$/, 'the download route returns a string body, so the file is ASCII');
  assert.match(first.pdf, /\/F \(actpath-evidence\.csv\)/);
  const [cover, item, page, verify, ...more] = pagesOf(first.pdf);
  assert.equal(more.length, 0);
  assert.match(cover.text, /EU AI Act audit binder example\.atlassian\.net {3}\| {3}Report date: 16 Dec 2026/);
  assert.match(cover.text, /Included systems: 2 {2}\(1 work item in Jira, 1 page in Confluence\)/);
  assert.match(cover.text, /1 High-risk 1 Transparency duties/);
  assert.match(cover.text, /Audit \(work item\) – café HR-42 High-risk 6 2 Dec 2027 2/);
  assert.match(cover.text, /Customer assistant design Confluence page 90 Transparency duties 2 All in force 3/);
  assert.match(cover.text, /Signed evidence CSV attached .* Page 4 explains/);
  assert.deepEqual(cover.jumps, [2, 3], 'a row opens the page of its system');
  assert.ok(cover.text.includes(first.digest));
  assert.match(item.text, /Jira work item HR-42, checked on 16 Dec 2026/);
  assert.match(item.text, /Reviewed on 16 Dec 2026 by an independent reviewer/);
  assert.match(item.text, /3 of 5 visible compliance tasks complete/);
  assert.match(item.text, /In force since 2 Feb 2025 1 duty Help your staff understand the AI they use Article 4\(1\)/);
  assert.match(item.text, /From 2 Dec 2027 1 duty Ensure compliance Article 16/);
  assert.ok(item.text.includes(saved.entry.hash));
  assert.ok(item.urls.includes('https://example.atlassian.net/browse/HR-42'));
  assert.ok(item.urls.some((url) => /^https:\/\/eur-lex\.europa\.eu.*#art_16$/.test(url)));
  assert.match(page.text, /In force since 2 Feb 2025 1 duty In force since 2 Aug 2026 1 duty/);
  assert.ok(page.urls.some((url) => url.endsWith('pageId=91')), 'the dossier recorded in the log');
  assert.match(verify.text, /How to verify/);
  assert.ok(verify.urls.includes(VERIFY_URL));
  assert.ok(verify.text.includes(first.digest));
  assert.match(verify.text, /Page 4 of 4$/);
  const evidence = attachedCsv(first.pdf);
  const split = splitTrailer(evidence);
  assert.equal(split.csv, toCsv(rows));
  assert.equal(first.digest, createHash('sha256').update(split.csv).digest('hex'));
  assert.ok(split.csv.includes(saved.entry.hash));
  assert.match(split.csv, /Audit \(work item\) – café/);
  assert.equal(verifyTrailer(evidence, publicPem).status, 'valid');
  if (process.env.ACTPATH_BINDER_TEST_OUTPUT) writeFileSync(process.env.ACTPATH_BINDER_TEST_OUTPUT, first.pdf, 'ascii');
});

test('one system produces one section and the unsigned state is explicit', () => {
  const { pdf } = buildAuditBinder(rows.slice(0, 1), { ...params, key: null, missingSources: ['Confluence'] });
  const pages = pagesOf(pdf);
  assert.equal(pages.length, 3);
  assert.match(pages[0].text, /Included systems: 1 {2}\(1 work item in Jira\)/);
  assert.match(pages[0].text, /Unsigned evidence CSV attached/);
  assert.match(pages[0].text, /Sources unavailable: Confluence\./);
  assert.match(pages[0].text, /None: every result is current/);
  assert.match(pages[1].text, /HR-42/);
  assert.doesNotMatch(pages.map(({ text }) => text).join(' '), /Customer assistant design|checks the signature/);
  assert.equal(verifyTrailer(attachedCsv(pdf), publicPem).status, 'unsigned');
});

test('the front page names what is still open, most serious system first', async () => {
  const items = [
    { ...workItem, id: '1', key: 'A-1', summary: 'Reviewed and current' },
    { ...workItem, id: '2', key: 'A-2', summary: 'Edited later', stale: true, recheck: { status: 'classified', riskLabel: 'MINIMAL' }, review: { state: 'stale', reviewedAt: day, independent: true } },
    { ...workItem, id: '3', key: 'A-3', summary: 'Never reviewed', riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice', review: { state: 'unreviewed' } },
  ];
  const log = (item) => withDecision(undefined, { action: 'saved', riskLabel: item.riskLabel, textHash: item.textHash }, now).log;
  const open = await evidenceRows({ jira: { ok: true, issues: items } }, { siteUrl, readLog: async (_kind, id) => (id === '1' ? null : log(items[id - 1])) });
  const [cover, first, , third] = pagesOf(buildAuditBinder(open, params).pdf);
  assert.match(cover.text, /2 systems are prohibited or high-risk and have no current human review \(A-3, A-2\)\./);
  assert.match(cover.text, /1 system was edited after its result was saved \(A-2\)\./);
  assert.match(cover.text, /1 system has a decision log that does not confirm the saved result \(A-1\)\./);
  assert.match(first.text, /A-3 {2}\| {2}Possibly prohibited/);
  assert.match(third.text, /Out of date, last reviewed on 16 Dec 2026/);
  assert.match(third.text, /An automatic check of the new text gave: Minimal risk\./);
});

test('a long register, long names and results of earlier versions stay inside the page', async () => {
  const items = Array.from({ length: 70 }, (_, index) => ({
    ...workItem, id: String(index), key: `LONG-${index}`, summary: index % 2 ? `${'Supercalifragilistic'.repeat(9)} ${index}` : `採用AI 応募者 ${'ranking of applicants for open roles '.repeat(6)}`,
    articles: Array.from({ length: 30 }, (_a, at) => `Article ${at + 1}`),
  }));
  const many = await evidenceRows({ jira: { ok: true, issues: items } }, { siteUrl, readLog: async () => null });
  const old = [{ id: 'a', article: 'Article 26(1)', date: '2027-12-02', source: null }];
  const { pdf } = buildAuditBinder(many, { ...params, plans: new Map(), duties: new Map(items.map(({ key }) => [key, { dated: old, counts: [] }])) });
  const pages = pagesOf(pdf);
  assert.ok(pages.length > 74 && pdf.length < 1_500_000, `${pages.length} pages, ${pdf.length} bytes`);
  for (const [index, { texts }] of pages.entries()) {
    for (const { text, x, y, size, font } of texts) {
      assert.ok(x >= 47 && x + widthOf(text, size, font) <= 548 && y >= 29 && y <= 815, `page ${index + 1}: ${text}`);
    }
  }
  assert.match(pages[1].text, /^AI system Risk level Duties Next duties start Page/, 'the table goes on with its headings');
  assert.deepEqual(pages.flatMap(({ jumps }) => jumps), items.map((_, index) => pages.findIndex(({ text }) => text.includes(`Jira work item LONG-${index},`)) + 1));
  assert.match(pages.at(-2).text, /From 2 Dec 2027 1 duty Article 26\(1\) Cited legal sources/, 'a duty without a name shows its article once');
});

test('text for the standard fonts: letters they lack, splits and cuts', () => {
  assert.equal(widthOf('Łódź', 10), widthOf('Lódz', 10));
  assert.equal(widthOf('応募者 → 1', 10), widthOf('? -> 1', 10));
  assert.deepEqual(wrap('one two three', 40, 10), ['one two', 'three']);
  assert.deepEqual(wrap('', 40, 10), ['']);
  const parts = wrap('a'.repeat(30), 40, 10);
  assert.equal(parts.join(''), 'a'.repeat(30));
  assert.ok(parts.every((part) => widthOf(part, 10) <= 40));
  const cut = wrap('one two three four five', 40, 10, 'regular', 2);
  assert.equal(cut.length, 2);
  assert.match(cut[1], /…$/);
  assert.ok(widthOf(cut[1], 10) <= 40);
});

test('the portfolio advances both cursors, and single-item selection never loads the other product', async () => {
  const batches = [];
  const services = {
    loadIssues: async (_filters, { nextPageToken }) => {
      batches.push(['jira', nextPageToken]);
      return nextPageToken
        ? { issues: [{ ...workItem, id: '12', key: 'HR-12' }], nextPageToken: null }
        : { issues: [workItem], nextPageToken: 'j-next' };
    },
    loadPages: async (_filters, _call, { cursor }) => {
      batches.push(['confluence', cursor]);
      return cursor
        ? { pages: [{ ...design, id: '92' }], nextCursor: null }
        : { pages: [design, { ...design, id: '0', riskLabel: null }], nextCursor: 'c-next' };
    },
    loadTasks: async (_item, opts) => {
      assert.equal(opts.includeStatus, true);
      return [{ fields: { status: { statusCategory: { key: 'done' } } } }, { fields: { status: { statusCategory: { key: 'new' } } } }];
    },
  };
  const full = await collectBinderEvidence({ selection: 'portfolio' }, services);
  assert.deepEqual(full.register.jira.issues.map(({ key }) => key), ['HR-42', 'HR-12']);
  assert.deepEqual(full.register.confluence.pages.map(({ id }) => id), ['90', '92']);
  assert.equal(full.plans.get('HR-42'), '1 of 2 visible compliance tasks complete');
  assert.deepEqual(new Set(batches.map(JSON.stringify)), new Set([
    ['jira', undefined], ['jira', 'j-next'], ['confluence', undefined], ['confluence', 'c-next'],
  ].map(JSON.stringify)));
  batches.length = 0;
  const one = await collectBinderEvidence({ selection: 'jira:HR-42' }, services);
  assert.deepEqual(one.register.jira.issues, [workItem]);
  assert.deepEqual(one.register.confluence.pages, []);
  assert.deepEqual(batches, [['jira', undefined]]);
  await assert.rejects(collectBinderEvidence({ selection: 'page:0' }, services), /no accessible saved results/);
  await assert.rejects(collectBinderEvidence({ selection: 'bad' }, services), /Choose a system/);
});

test('the same download route serves a time-limited PDF and refuses missing chunks', async () => {
  const response = await prepareAuditBinder({}, {
    siteUrl, now, signingKey: privateKey, storage: kvs,
    loadEvidence: async () => ({ register, plans: params.plans, missingSources: [] }),
    downloadUrl: async (token) => siteUrl + '/existing-download?t=' + token,
  });
  const url = new URL(response.url);
  assert.equal(url.pathname, '/existing-download');
  assert.equal(url.searchParams.get('format'), 'pdf');
  const token = url.searchParams.get('t');
  const request = { queryParameters: { t: [token], format: ['pdf'] } };
  const downloaded = await serveAuditBinder(request, { now: now.getTime() + 1, storage: kvs });
  assert.equal(downloaded.statusCode, 200);
  assert.deepEqual(downloaded.headers['Content-Type'], ['application/pdf']);
  assert.deepEqual(downloaded.headers['Cache-Control'], ['no-store']);
  assert.equal(verifyTrailer(attachedCsv(downloaded.body), publicPem).status, 'valid');
  assert.equal((await serveAuditBinder(request, { now: now.getTime() + 600_000, storage: kvs })).statusCode, 404);
  stored.delete(`audit-binder:${token}:0`);
  assert.equal((await serveAuditBinder(request, { now: now.getTime() + 1, storage: kvs })).statusCode, 404);
});

test('the register offers the binder until an admin switches it off, and then the server refuses it too', async () => {
  assert.deepEqual(normaliseSettings({ auditBinderEnabled: 'false' }), DEFAULT_SETTINGS);
  const base = { ...register, ok: true };
  const visible = (node) => typeof node === 'string' ? node : [node.type, ...(node.children ?? []).map(visible)];
  const trees = [];
  for (const settings of [DEFAULT_SETTINGS, normaliseSettings({ auditBinderEnabled: false })]) {
    let tree;
    await act(async () => {
      tree = TestRenderer.create(React.createElement(RegisterView, {
        risk: null, loading: false, data: { ...base, gateSettings: settings }, onChoose() {}, onRetry() {},
      }));
    });
    trees.push(JSON.stringify(visible(tree.toJSON())));
    await act(async () => tree.unmount());
  }
  assert.match(trees[0], /Audit binder \(PDF\)/);
  assert.doesNotMatch(trees[1], /audit binder/i);
  stored.set('actpath-settings', { auditBinderEnabled: false });
  const denied = await resolver.exportEvidence({ payload: { format: 'pdf' } });
  stored.delete('actpath-settings');
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'forbidden');
  assert.equal((await evidenceDownload({ queryParameters: {} })).statusCode, 400);
});

test('the register action downloads the current risk filter or the chosen system through the existing export', async () => {
  const calls = [];
  const opened = [];
  const url = siteUrl + '/audit.pdf';
  const invoke = async (key, payload) => {
    calls.push([key, payload]);
    return { ok: true, url, filename: 'audit.pdf', minutes: 10 };
  };
  let tree;
  await act(async () => {
    tree = TestRenderer.create(React.createElement(AuditBinder, {
      ...register, risk: 'HIGH-RISK', invoke, open: async (target) => opened.push(target),
    }));
  });
  const download = () => tree.root.findAllByType('Button').find(({ children }) => children.includes('Download audit binder (PDF)'));
  await act(async () => { await download().props.onClick(); });
  await act(async () => { tree.root.findByType('Select').props.onChange({ label: 'HR-42', value: 'jira:HR-42' }); });
  await act(async () => { await download().props.onClick(); });
  assert.deepEqual(calls, [
    ['exportEvidence', { format: 'pdf', selection: 'portfolio', riskLabel: 'HIGH-RISK' }],
    ['exportEvidence', { format: 'pdf', selection: 'jira:HR-42' }],
  ]);
  assert.deepEqual(opened, [url, url]);
  assert.ok(tree.root.findAllByType('Link').some(({ props }) => props.href === url));
  await act(async () => tree.unmount());
});
