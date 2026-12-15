import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planDrift } from '../src/plan.js';

const dated = { id: 'risk_management', article: 'Article 9', applies_from: '2027-12-02' };
const added = { id: 'technical_documentation', article: 'Article 11', applies_from: '2027-12-02' };
const task = (key, id, duedate) => ({ key, fields: { labels: ['actpath-plan', `actpath-duty-${id}`], duedate } });
const classify = (duties, label = 'HIGH-RISK', extra = {}) => ({ status: 'classified', verdict: { label }, duties, ...extra });

test('finds moved dates, missing duties and obsolete sub-tasks separately', () => {
  const r = planDrift([task('AI-1', 'risk_management', '2026-08-02'), task('AI-2', 'old_duty', '2027-02-02')],
    classify([dated, added]));
  assert.deepEqual(r, {
    moved: [{ key: 'AI-1', dutyId: 'risk_management', article: 'Article 9', oldDue: '2026-08-02', newDue: '2027-12-02' }],
    missing: [added], obsolete: [{ key: 'AI-2', label: 'actpath-duty-old_duty', summary: 'AI-2' }],
  });
});

for (const [name, existing, result] of [
  ['unchanged date', [task('AI-1', 'risk_management', '2027-12-02')], classify([dated])],
  ['missing date field', [task('AI-1', 'risk_management')], classify([dated])],
  ['incomplete duty list', [task('AI-1', 'risk_management')], classify([], 'HIGH-RISK', { duty_count: 1 })],
  ['prohibited use has no plan', [task('AI-1', 'risk_management', '2026-08-02')], classify([dated], 'PROHIBITED')],
]) {
  test(name, () => assert.deepEqual(planDrift(existing, result), { moved: [], missing: [], obsolete: [] }));
}
