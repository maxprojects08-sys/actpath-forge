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
const { buildAuditBinder } = await import('../src/binder/build.js');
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
  classifiedOn: day, evaluatedAsOf: '2026-12-15', datedDuties: [{ title: 'Ensure compliance', article: 'Article 16', date: '2027-12-02' }],
  review: { state: 'reviewed', independent: true, reviewedAt: day }, textHash: 'a'.repeat(64),
};
const design = {
  id: '90', title: 'Customer assistant design', url: '/wiki/pages/viewpage.action?pageId=90', riskLabel: 'TRANSPARENCY',
  role: 'provider', dutyCount: 2, articles: ['Article 50'], classifiedOn: day, evaluatedAsOf: '2026-12-15',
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
  datedDuties: new Map([['HR-42', workItem.datedDuties]]),
};

function attachedCsv(pdf) {
  const match = /\/Type \/EmbeddedFile[^\n]*\nstream\n([a-f0-9]+)>\nendstream/.exec(pdf);
  assert.ok(match, 'PDF has an embedded file');
  return inflateSync(Buffer.from(match[1], 'hex')).toString('utf8');
}

test('the deterministic binder carries an exact, verifiable CSV, log hash, plan, dossier and offline instructions', () => {
  const first = buildAuditBinder(rows, params);
  const second = buildAuditBinder(rows, params);
  assert.deepEqual(first, second);
  assert.match(first.pdf, /^%PDF-1\.7/);
  const offset = Number(/startxref\n(\d+)/.exec(first.pdf)[1]);
  assert.equal(first.pdf.slice(offset, offset + 4), 'xref');
  assert.match(first.pdf, /\/Count 4\b/);
  assert.match(first.pdf, /\/F \(actpath-evidence\.csv\)/);
  assert.match(first.pdf, /EU AI Act audit binder/);
  assert.match(first.pdf, /How to verify/);
  assert.match(first.pdf, /forge\/verify\/verify\.html/);
  assert.match(first.pdf, /3 of 5 visible compliance tasks complete/);
  assert.match(first.pdf, /Ensure compliance \| Article 16 \| 2027-12-02/);
  assert.match(first.pdf, /eur-lex\.europa\.eu[^)]*#art_16/);
  assert.match(first.pdf, /pageId=91/);
  assert.match(first.pdf, /Signed evidence CSV attached/);
  assert.ok(first.pdf.includes(saved.entry.hash));
  assert.ok(first.pdf.includes(first.digest));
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
  assert.match(pdf, /\/Count 3\b/);
  assert.match(pdf, /Included systems: 1/);
  assert.match(pdf, /Unsigned evidence CSV attached/);
  assert.match(pdf, /Sources unavailable: Confluence/);
  assert.match(pdf, /HR-42/);
  assert.doesNotMatch(pdf, /Customer assistant design/);
  assert.equal(verifyTrailer(attachedCsv(pdf), publicPem).status, 'unsigned');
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

test('disabled configuration preserves register output and existing evidence download behavior', async () => {
  assert.deepEqual(normaliseSettings({ auditBinderEnabled: false }), DEFAULT_SETTINGS);
  assert.deepEqual(normaliseSettings({ auditBinderEnabled: 'true' }), DEFAULT_SETTINGS);
  const base = { ...register, ok: true };
  const visible = (node) => typeof node === 'string' ? node : [node.type, ...(node.children ?? []).map(visible)];
  const trees = [];
  for (const settings of [DEFAULT_SETTINGS, normaliseSettings({ auditBinderEnabled: false }), { auditBinderEnabled: true }]) {
    let tree;
    await act(async () => {
      tree = TestRenderer.create(React.createElement(RegisterView, {
        risk: null, loading: false, data: { ...base, gateSettings: settings }, onChoose() {}, onRetry() {},
      }));
    });
    trees.push(JSON.stringify(visible(tree.toJSON())));
    await act(async () => tree.unmount());
  }
  assert.equal(trees[1], trees[0]);
  assert.doesNotMatch(trees[0], /Download audit binder/);
  assert.match(trees[2], /Download audit binder/);
  const denied = await resolver.exportEvidence({ payload: { format: 'pdf' } });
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
