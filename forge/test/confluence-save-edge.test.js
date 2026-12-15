import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const route = (strings, ...values) => strings.reduce((path, part, index) =>
  path + part + (index < values.length ? encodeURIComponent(values[index]) : ''), '');
mock.module('@forge/api', { defaultExport: {}, namedExports: { route, fetch: async () => assert.fail('Unexpected fetch') } });
const { bylineFor, listClassifiedPages, readPageProperty, savePageResult, writePageProperty } = await import('../src/confluenceSave.js');

const reply = (status, data) => ({ status, ok: status < 300, json: async () => data });
const page = { id: '42', title: 'Hiring', text: 'AI ranks candidates' };

test('read and write tolerate empty property data and use the next version', async () => {
  assert.equal(await readPageProperty(page.id, async () => reply(404)), null);
  assert.equal(await readPageProperty(page.id, async () => reply(200, { results: [] })), null);
  await assert.rejects(readPageProperty('invalid', async () => assert.fail('Unexpected API request')), /page ID/);
  const value = { riskLabel: 'HIGH-RISK', freshness: 'stale' };
  await writePageProperty(page.id, { id: '11', version: 3 }, value, async (path, request) => {
    assert.match(String(path), /pages\/42\/properties\/11$/);
    assert.equal(request.method, 'PUT');
    assert.deepEqual(JSON.parse(request.body), {
      key: 'actpath_classification', value, version: { number: 4, message: 'ActPath: page edited since the check' },
    });
    return reply(204);
  });
});

test('Confluence keeps a confirmed prohibited verdict distinct from a hedged result', () => {
  assert.equal(bylineFor({ riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice' }).title,
    'AI Act: Possibly prohibited');
  assert.equal(bylineFor({ riskLabel: 'PROHIBITED', plainLabel: 'Prohibited practice' }).title,
    'AI Act: Prohibited');
});

test('a missing indexed property does not abort the Confluence register', async () => {
  const result = await listClassifiedPages({}, async (path) => String(path).includes('/search?')
    ? reply(200, { results: [{ content: { id: '42', title: 'Hiring' } }, { content: {} }] })
    : reply(503));
  assert.deepEqual(result.pages.map(({ id, riskLabel }) => [id, riskLabel]), [['42', null]]);
});

test('saving cannot proceed with an open question', async () => {
  await assert.rejects(savePageResult(page, { status: 'needs_input' }, {},
    async () => assert.fail('Unexpected API request')), /Answer the open question/);
});
