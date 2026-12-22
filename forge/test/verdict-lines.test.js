// The one plain answer per verdict that the map, the versions, the graph comparison, the X-ray and the quiz share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdictLine } from '../src/frontend/features/lines.js';

const ship = (label, ids, count = ids.length) => verdictLine({ status: 'classified', verdict: { label }, duty_ids: ids, duty_count: count }).ship;

test('a transparency verdict says what Article 50 asks for: telling people, marking the output, or both', () => {
  assert.equal(ship('TRANSPARENCY', ['ai_literacy', 'ai_interaction_notice']), 'Can ship if people are told');
  assert.equal(ship('TRANSPARENCY', ['ai_literacy', 'deepfake_disclosure']), 'Can ship if people are told');
  assert.equal(ship('TRANSPARENCY', ['ai_literacy', 'synthetic_content_marking']), 'Can ship if its output is marked as AI-made');
  assert.equal(ship('TRANSPARENCY', ['ai_interaction_notice', 'synthetic_content_marking']), 'Can ship if people are told and its output is marked as AI-made');
  assert.equal(verdictLine({ status: 'classified', verdict: { label: 'TRANSPARENCY' } }).ship, 'Can ship if people are told');
});

test('the marking duty changes nothing in the other verdicts', () => {
  assert.equal(ship('HIGH-RISK', ['ai_literacy', 'synthetic_content_marking'], 20), 'Can ship once 20 duties are met');
  assert.equal(ship('PROHIBITED', ['synthetic_content_marking']), 'Do not ship as described');
});
