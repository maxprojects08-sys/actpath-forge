import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const route = (strings, ...values) => strings.reduce((out, part, index) =>
  out + part + (index < values.length ? encodeURIComponent(values[index]) : ''), '');
mock.module('@forge/api', { defaultExport: {}, namedExports: { route, fetch: async () => assert.fail('Unexpected fetch') } });
const { confluenceCoverage, coverageCql, mergeCoverage } = await import('../src/confluenceCoverage.js');

test('CQL scopes both searches to one escaped space', () => {
  const q = coverageCql('a"b\\c');
  assert.equal(q.total, 'type = page AND space = "a\\"b\\\\c"');
  assert.ok(q.unchecked.startsWith(q.total + ' AND label NOT IN ('));
  assert.ok(q.unchecked.endsWith('ORDER BY lastmodified DESC'));
  assert.throws(() => coverageCql(''), /space key/);
});

test('coverage uses two reads, rounds the percentage and renders unchecked pages newest first', async () => {
  const calls = [];
  const actual = await confluenceCoverage('LEGAL', async (path) => {
    calls.push(decodeURIComponent(path));
    const data = path.endsWith('limit=1') ? { totalSize: 41 } : { totalSize: 29, results: [
      { content: { id: '2', title: 'Newest', _links: { webui: '/spaces/LEGAL/pages/2' } }, lastModified: '2026-12-15' },
      { content: { id: '1', title: 'Older' }, lastModified: '2026-12-14' },
    ] };
    return { status: 200, ok: true, json: async () => data };
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(actual, { space: 'LEGAL', checked: 12, total: 41, percent: 29, unchecked: [
    { id: '2', title: 'Newest', modified: '2026-12-15', url: '/wiki/spaces/LEGAL/pages/2' },
    { id: '1', title: 'Older', modified: '2026-12-14', url: null },
  ] });
});

test('empty coverages are reported as zero without dividing by zero', () => {
  assert.deepEqual(mergeCoverage({ totalSize: 0 }, { totalSize: 0, results: [] }), {
    total: 0, checked: 0, percent: 0, unchecked: [],
  });
  assert.throws(() => mergeCoverage({ totalSize: 4 }, { totalSize: 5 }), /consistent page totals/);
});
