import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importBundled } from './support/bundle.js';
import { ANNEX_IV } from '../src/dossier/annex-iv.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { buildDossier, dossierFingerprint, articlesIn, esc } = await importBundled('src/dossier/build.js');
const { publishDossier } = await importBundled('src/dossier/publish.js', {
  '@forge/api': new URL('./support/forge-api-mock.js', import.meta.url).pathname,
});

const page = { id: '4063233', title: 'CV ranking <beta>', spaceId: '98', text: 'CV ranking. We rank job applicants with AI.' };

test('Annex IV comes word for word from the legal graph, with EUR-Lex links', () => {
  assert.equal(ANNEX_IV.length, 25);
  assert.ok(ANNEX_IV.every((p) => p.url.startsWith('https://eur-lex.europa.eu/') && p.text.length > 10));
  assert.ok(ANNEX_IV.some((p) => p.point === '5' && /Article 9/.test(p.text)));
});

test('the dossier quotes every point, fills only what is known and flags the rest', () => {
  const result = fixture('classified-high-risk');
  const d = buildDossier({ page, request: { role: 'provider' }, result, today: '2026-12-14' });
  assert.equal(d.title, 'AI Act dossier: CV ranking <beta>');
  assert.equal(d.points, 23);
  assert.equal(d.prefilled + d.related + d.toComplete, 23);
  assert.ok(d.toComplete > 0);
  assert.equal(d.prefilled, 1);
  for (const p of ANNEX_IV) assert.ok(d.storage.includes(esc(p.point === '1' || p.point === '2' ? p.text.split(':')[0] : p.text)), `point ${p.point} quoted`);
  assert.match(d.storage, /To complete/);
  assert.match(d.storage, /Legal information, not legal advice/);
  assert.match(d.storage, new RegExp(d.fingerprint));
  assert.ok(!d.storage.includes('<beta>'), 'page title is escaped');
  assert.match(d.fingerprint, /^[0-9a-f]{64}$/);
});

test('the dossier says when Article 11 requires it and when it is only a record', () => {
  const result = fixture('classified-high-risk');
  const provider = buildDossier({ page, request: {}, result: { ...result, system: { ...result.system, role: 'provider' } } });
  assert.equal(provider.required, true);
  assert.match(provider.storage, /Article 11\(1\) requires/);
  const deployer = buildDossier({ page, request: {}, result: { ...result, system: { ...result.system, role: 'deployer' } } });
  assert.equal(deployer.required, false);
  assert.match(deployer.storage, /it is not required/);
  assert.throws(() => buildDossier({ page, request: {}, result: fixture('needs-input-role') }));
});

test('a machine or a vehicle is high-risk without a duty to write Annex IV documentation (Article 2(2))', () => {
  const result = fixture('classified-high-risk');
  const machine = buildDossier({ page, request: {}, result: { ...result, system: { ...result.system, role: 'provider' }, duties: [],
    verdict: { ...result.verdict, plain_label: 'High-risk product AI regulated through the Machinery Regulation (Article 2(2) and Annex I, Section B)' } } });
  assert.equal(machine.required, false);
  assert.match(machine.storage, /Article 2\(2\) leaves Article 11\(1\) out/);
  assert.doesNotMatch(machine.storage, /Article 11\(1\) requires/);
});

test('duties are linked to the Annex IV points that cite their article', () => {
  const result = fixture('classified-high-risk');
  const withRisk = { ...result, duties: [...result.duties, { id: 'x', title: 'Set up risk management', article: 'Article 9', eurlex_url: 'https://eur-lex.europa.eu/x', applies_from: '2027-12-02' }] };
  const d = buildDossier({ page, request: {}, result: withRisk });
  assert.match(d.storage, /Duties linked/);
  assert.match(d.storage, /Set up risk management/);
  assert.deepEqual(articlesIn('Article 14, including Article 13(3), point (d)'), ['14', '13']);
});

test('the fingerprint changes with the text, the answers or the law, and not with whitespace', () => {
  const result = fixture('classified-high-risk');
  const base = dossierFingerprint({ pageText: 'A  b', request: { role: 'provider' }, result });
  assert.equal(base, dossierFingerprint({ pageText: 'A b ', request: { role: 'provider' }, result }));
  assert.notEqual(base, dossierFingerprint({ pageText: 'A c', request: { role: 'provider' }, result }));
  assert.notEqual(base, dossierFingerprint({ pageText: 'A b', request: { role: 'deployer' }, result }));
  assert.notEqual(base, dossierFingerprint({ pageText: 'A b', request: { role: 'provider' }, result: { ...result, provenance: { graph_version: 'other' } } }));
});

function fakeConfluence(existing = null) {
  const calls = [];
  const respond = (status, data) => ({ ok: status < 300, status, text: async () => JSON.stringify(data) });
  const request = async (path, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, path: String(path), body: init.body ? JSON.parse(init.body) : undefined });
    if (method === 'GET' && String(path).includes('/pages?')) return respond(200, { results: existing ? [existing] : [] });
    if (method === 'POST') return respond(200, { id: '555', _links: { webui: '/spaces/ENGS/pages/555' } });
    if (method === 'PUT') return respond(200, { id: existing.id, _links: { webui: `/spaces/ENGS/pages/${existing.id}` } });
    return respond(500, null);
  };
  return { calls, request };
}

test('publishing creates a child page the first time and a new version after that', async () => {
  const dossier = { title: 'AI Act dossier: CV ranking', storage: '<p>x</p>' };
  const first = fakeConfluence();
  const created = await publishDossier(page, dossier, first.request);
  assert.deepEqual(created, { id: '555', created: true, url: '/wiki/spaces/ENGS/pages/555' });
  const post = first.calls.find((c) => c.method === 'POST');
  assert.equal(post.body.parentId, '4063233');
  assert.equal(post.body.spaceId, '98');
  assert.equal(post.body.body.representation, 'storage');

  const again = fakeConfluence({ id: '555', version: { number: 3 } });
  const updated = await publishDossier(page, dossier, again.request);
  assert.equal(updated.created, false);
  assert.equal(again.calls.find((c) => c.method === 'PUT').body.version.number, 4);
  await assert.rejects(publishDossier({ id: '1', spaceId: null }, dossier, first.request));
});
