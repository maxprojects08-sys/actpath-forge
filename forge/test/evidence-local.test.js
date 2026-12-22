import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';

const calls = [];
let jiraIssues = [];
let writes = 0;
let triggerCalls = 0;
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
const reply = (status, data) => ({ ok: status < 300, status, json: async () => data, text: async () => JSON.stringify(data) });
const user = () => ({
  requestJira: async (path, req) => { calls.push({ path, req }); return reply(200, { issues: jiraIssues }); },
  requestConfluence: async (path) => { calls.push({ path }); return reply(403, { message: 'Not allowed' }); },
});
mock.module('@forge/api', {
  defaultExport: { asUser: user, asApp: () => assert.fail('No app-level reads') },
  namedExports: { route, fetch: async () => assert.fail('No API egress'), webTrigger: { getUrl: async () => { triggerCalls++; assert.fail('No webtrigger in local mode'); } } },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined, set: async () => { writes++; } } } });
class FakeResolver { constructor() { this.defs = {}; } define(n, f) { this.defs[n] = f; } getDefinitions() { return this.defs; } }
mock.module('@forge/resolver', { defaultExport: FakeResolver });
mock.module('../src/engine/mode.js', { namedExports: { ENGINE_MODE: 'local' } });
let engineCalls = 0;
mock.module('../src/engine/local.js', { namedExports: { localCall: async () => { engineCalls++; return { ok: true }; } } });

const { resolver } = await import('../src/index.js');
const { evidenceRows, prepareExport, serveExport, setExportStore, stashExport, toCsv } = await import('../src/evidence.js');
const { splitTrailer, verifyTrailer } = await import('../src/signing.js');
const { PROPERTY_KEY } = await import('../src/jira.js');
const context = { extension: { type: 'jira:globalPage' }, siteUrl: 'https://test.atlassian.net' };

test('the local resolver returns the exact signed webtrigger bytes without writing or obtaining a token URL', async (t) => {
  const name = 'ACTPATH_EVIDENCE_SIGNING_KEY';
  const original = process.env[name];
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const encoded = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64');
  t.after(() => { if (original === undefined) delete process.env[name]; else process.env[name] = original; });
  const entries = new Map();
  setExportStore({ get: async (k) => entries.get(k), set: async (k, v) => { writes++; entries.set(k, v); } });
  jiraIssues = [{
    key: 'AI-7', id: '7', fields: { summary: 'Évaluation, "CV"\nSecond line' },
    properties: { [PROPERTY_KEY]: { riskLabel: 'HIGH-RISK', role: 'provider', textHash: 'ab', articles: ['Article 9'] } },
  }];
  const payload = { riskLabel: 'HIGH-RISK', mode: 'remote', csv: 'untrusted' };
  const actualRegister = await resolver.registerList({ payload, context });
  assert.equal(actualRegister.jira.ok, true);
  assert.equal(actualRegister.confluence.ok, false);
  const rows = await evidenceRows(actualRegister, { siteUrl: context.siteUrl });
  for (const [key, status] of [[encoded, 'valid'], [null, 'unsigned']]) {
    if (key === null) delete process.env[name]; else process.env[name] = key;
    const before = writes;
    const local = await resolver.exportEvidence({ payload, context });
    assert.equal(local.ok, true, local.error);
    assert.deepEqual(Object.keys(local).sort(), ['csv', 'filename', 'ok', 'rows']);
    assert.equal(local.rows, 1);
    assert.match(local.filename, /^actpath-ai-act-evidence-high-risk-\d{4}-\d{2}-\d{2}\.csv$/);
    assert.equal(writes, before, 'no KVS export write before direct CSV return');
    assert.equal(triggerCalls, 0);
    const token = await stashExport(toCsv(rows), local.filename);
    const remote = await serveExport({ queryParameters: { t: [token] } });
    assert.equal(remote.statusCode, 200);
    assert.deepEqual(Buffer.from(local.csv, 'utf8'), Buffer.from(remote.body, 'utf8'));
    assert.equal(splitTrailer(local.csv).csv, toCsv(rows));
    assert.equal(verifyTrailer(local.csv, publicKey.export({ type: 'spki', format: 'pem' })).status, status);
    assert.ok(!local.csv.includes(encoded));
    assert.doesNotMatch(local.csv, /untrusted/);
  }
  assert.ok(calls.some(({ path, req }) => path === '/rest/api/3/search/jql' && JSON.parse(req.body).jql.includes('aiActRisk = "HIGH-RISK"')));
  assert.equal(triggerCalls, 0);
});

test('excessive resolver output is refused intact, never truncated and never stashed', async () => {
  const before = writes;
  const result = await prepareExport([['Jira', 'AI-1', '😀'.repeat(1_200_000)]], 'export.csv');
  assert.equal(result.ok, false);
  assert.equal(result.retryable, false);
  assert.match(result.error, /narrower risk filter/);
  assert.equal(result.csv, undefined);
  assert.equal(writes, before);
});

test('an empty authorised register still refuses export', async () => {
  jiraIssues = [];
  const result = await resolver.exportEvidence({ payload: {}, context });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'empty_input');
});

test('opening the register does not load the local engine, which would hold the list up', async () => {
  const register = await resolver.registerList({ payload: {}, context });
  assert.equal(register.ok, true);
  // The panels do load it early, because a check follows there. By the time this one is through, a call the register
  // had started would be counted as well.
  await resolver.warmUp({ payload: {}, context });
  assert.equal(engineCalls, 1);
});
