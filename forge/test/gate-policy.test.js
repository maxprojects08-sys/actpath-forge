import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chainProblems } from '../src/decisions.js';
import { gatePolicyFor, POLICY_LEVELS } from '../src/gatePolicy.js';
import { readIndependentReviews, writeIndependentReview } from '../src/independentReviews.js';
import { fingerprint } from '../src/integrity.js';
import { asksForReview, gateDecision, readSettings, reviewRecord, SETTINGS_KEY, writeSettings } from '../src/review.js';

const currentHash = fingerprint('AI ranks candidates from their applications.');
const saved = { riskLabel: 'HIGH-RISK', savedBy: 'saver' };
const approval = (reviewerId, result = saved, hash = currentHash) => reviewRecord({
  saved: result, reviewerId, hash, reporterId: 'reporter', at: '2026-12-16T08:30:00Z',
});

test('default policy retains the original reviews and T74 plan requirement', () => {
  for (const level of POLICY_LEVELS) {
    assert.deepEqual(gatePolicyFor({}, level), {
      review: ['PROHIBITED', 'HIGH-RISK'].includes(level), reviewers: 1, plan: level === 'HIGH-RISK', independent: true,
    });
  }
  assert.equal(gatePolicyFor({ requireCompliancePlan: false }, 'HIGH-RISK').plan, false);
  assert.equal(gatePolicyFor({}, 'GPAI').review, false);
});

test('a review is asked for only where the gate is on and the policy of that level wants one', () => {
  assert.equal(asksForReview({}, saved), true);
  assert.equal(asksForReview({}, { riskLabel: 'MINIMAL' }), false);
  assert.equal(asksForReview({ gateEnabled: false }, saved), false);
  assert.equal(asksForReview({ policy: { 'HIGH-RISK': { review: false } } }, saved), false);
  assert.equal(asksForReview({ policy: { TRANSPARENCY: { review: true } } }, { riskLabel: 'TRANSPARENCY' }), true);
  assert.equal(asksForReview({}, null), false);
});

for (const level of POLICY_LEVELS) {
  test(`the ${level} policy can require zero, one or two distinct reviews`, () => {
    const result = { ...saved, riskLabel: level };
    const first = approval('first', result);
    const second = approval('second', result);
    const decide = (rule, reviews) => gateDecision({
      saved: result, review: reviews[0], currentHash, independentReviews: reviews,
      settings: { policy: { [level]: rule } },
    });
    assert.deepEqual(decide({ review: false, plan: true }, []), { result: true });
    assert.equal(decide({ review: true, reviewers: 1 }, []).result, false);
    assert.deepEqual(decide({ review: true, reviewers: 1 }, [first]), { result: true });
    assert.match(decide({ review: true, reviewers: 2 }, [first, first]).errorMessage, /1\/2 complete/);
    assert.deepEqual(decide({ review: true, reviewers: 2 }, [first, second]), { result: true });
  });
}

test('policy requires current independent reviewers even if one-reviewer self-review is allowed', () => {
  const settings = { requireIndependentReviewer: false, policy: { 'HIGH-RISK': { review: true, reviewers: 2 } } };
  const replacedReporter = 'new-reporter';
  const decide = (independentReviews) => gateDecision({
    saved, currentHash, independentReviews, reporterId: replacedReporter, settings,
  });
  const valid = approval('colleague');
  for (const invalid of [
    approval('saver'),
    approval(replacedReporter),
    approval('another', saved, fingerprint('Different business use')),
    approval('another', { ...saved, riskLabel: 'PROHIBITED' }),
  ]) {
    assert.match(decide([valid, invalid]).errorMessage, /1\/2 complete/);
  }
});

test('concurrent approvals persist under separate keys and cannot leak across work items', async () => {
  const values = new Map();
  const store = {
    set: async (key, value) => values.set(key, value),
    query() {
      return {
        where(field, condition) {
          assert.equal(field, 'key');
          return {
            limit(size) {
              assert.equal(size, 100);
              const rows = [...values].filter(([key]) => key.startsWith(condition.values[0]))
                .map(([key, value]) => ({ key, value }));
              return {
                getMany: async () => ({ results: rows.slice(0, 1), nextCursor: rows.length > 1 ? 'second' : undefined }),
                cursor(cursor) {
                  assert.equal(cursor, 'second');
                  return { getMany: async () => ({ results: rows.slice(1) }) };
                },
              };
            },
          };
        },
      };
    },
  };
  const first = approval('first');
  await Promise.all([
    writeIndependentReview('200', first, store),
    writeIndependentReview('200', approval('second'), store),
    writeIndependentReview('300', approval('unrelated'), store),
  ]);
  await writeIndependentReview('200', first, store);
  const records = await readIndependentReviews('200', store);
  assert.deepEqual(records.map(({ reviewer }) => reviewer).sort(), ['first', 'second']);
});

test('settings preserve a policy and record its actual editor in a hash-chained log', async () => {
  const storage = new Map();
  const store = { get: async (key) => storage.get(key), set: async (key, value) => storage.set(key, value) };
  const setting = await writeSettings(store, {
    policy: { TRANSPARENCY: { review: true, reviewers: 2, plan: true, unknown: true } },
    policyUpdatedBy: 'spoofed',
  }, 'admin-1');
  assert.equal(setting.policyUpdatedBy, 'admin-1');
  assert.deepEqual(setting.policy.TRANSPARENCY, { review: true, reviewers: 2, plan: true });
  await writeSettings(store, setting, 'admin-2');
  assert.equal((await readSettings(store)).policyUpdatedBy, 'admin-1');
  await writeSettings(store, { gateEnabled: false }, 'admin-2');
  assert.equal((await readSettings(store)).policyUpdatedBy, 'admin-2');
  const { policyLog } = storage.get(SETTINGS_KEY);
  assert.deepEqual(policyLog.entries.map(({ note }) => note), ['admin-1', 'admin-2']);
  assert.deepEqual(chainProblems(policyLog), []);
});
