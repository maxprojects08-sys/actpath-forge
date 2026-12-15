import assert from 'node:assert/strict';
import { test } from 'node:test';
import { riskChartData } from '../src/frontend/components/registerChartData.js';

test('risk chart preserves known categories, counts uncertain results and follows register order', () => {
  const rows = [
    { riskLabel: 'MINIMAL' }, { riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited' },
    { riskLabel: 'HIGH-RISK' }, { riskLabel: 'PROHIBITED' }, { riskLabel: 'high-risk' },
    { riskLabel: 'GPAI' }, { riskLabel: 'OUT OF SCOPE' }, { riskLabel: 'unknown format' }, {},
  ];
  assert.deepEqual(riskChartData(rows).map(({ risk, count }) => [risk, count]), [
    ['Prohibited', 1], ['Possibly prohibited', 1], ['High-risk', 2], ['General-purpose AI', 1],
    ['Minimal risk', 1], ['Outside the AI Act', 1], ['No recorded verdict', 2],
  ]);
});
test('empty data produces no chart segments', () => assert.deepEqual(riskChartData([]), []));
