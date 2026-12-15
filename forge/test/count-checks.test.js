import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseForgeSummary, parsePytestCollection, parsePytestRun } from '../scripts/count-checks.mjs';

test('count Forge passes and skips from the summary, ignoring individual test names', () => {
  assert.deepEqual(parseForgeSummary('✔ pass 52 samples\nℹ pass 20\r\nℹ skipped 3\r\n'), { passed: 20, skipped: 3 });
  assert.throws(() => parseForgeSummary('ℹ pass 20'), /Missing Node test summary/);
});

test('parse collected checks and expected failures without double-counting deselections', () => {
  assert.equal(parsePytestCollection('200/200 tests collected (2 deselected) in 1.01s\n'.replace('200/', '')), 200);
  assert.deepEqual(parsePytestRun('....x\n20 passed, 1 skipped, 2 xfailed, 3 deselected in 2.45s\n'),
    { passed: 20, skipped: 1, xfailed: 2 });
  assert.throws(() => parsePytestCollection('No tests ran'), /Missing pytest collection summary/);
});
