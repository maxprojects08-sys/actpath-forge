// Oracle: docs/REVIEW_GATE.md, docs/PRIVACY.md, and Regulation (EU) 2024/1689 Article 99 as amended.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fingerprint } from '../src/integrity.js';
import { DEFAULT_SETTINGS, gateDecision, normaliseSettings, reviewRecord } from '../src/review.js';
import { editDecision, textChanged } from '../src/freshness.js';
import { penaltyFor } from '../src/legal/penalties.js';
import { adfToText, storageToText } from '../src/text.js';

const original = 'AI ranks candidates from their applications';
const currentHash = fingerprint(original);
const baseResult = { riskLabel: 'HIGH-RISK', savedBy: 'saver' };
const at = '2026-12-15T00:00:00Z';
const independent = { reviewer: 'reviewer', reviewedAt: at, riskLabel: 'HIGH-RISK', ...currentHash, independent: true };

for (const [name, reviewed, settings, edit, allowed] of [
  ['a string setting cannot switch the gate off', null, { gateEnabled: 'false' }, original, false],
  ['a string setting cannot permit self-review', { ...independent, independent: false }, { requireIndependentReviewer: 'false' }, original, false],
  ['a forged review with no date is insufficient', { ...independent, reviewedAt: null }, {}, original, false],
  ['a review of a different risk verdict is stale', { ...independent, riskLabel: 'PROHIBITED' }, {}, original, false],
  ['spacing and punctuation preserve a review', independent, {}, 'AI  ranks candidates from their applications!', true],
  ['a new business purpose requires a fresh review', independent, {}, 'AI scores creditworthiness from loan applications', false],
]) {
  test(name, () => {
    const result = gateDecision({ saved: baseResult, review: reviewed, settings, currentHash: fingerprint(edit) });
    assert.equal(result.result, allowed);
  });
}

test('boolean settings survive a read while unrelated overrides are discarded', () => {
  assert.deepEqual(normaliseSettings({
    gateEnabled: false, requireIndependentReviewer: null, requireCompliancePlan: false, reviewerId: 'owner',
  }), { ...DEFAULT_SETTINGS, gateEnabled: false, requireIndependentReviewer: true, requireCompliancePlan: false });
});

test('the review note is bounded and the record stores the version of the text', () => {
  const value = reviewRecord({ saved: baseResult, reviewerId: 'reviewer', reporterId: 'owner', hash: currentHash, at, note: 'x'.repeat(701) });
  assert.equal(value.note, 'x'.repeat(500));
  assert.equal(value.textKey, currentHash.textKey);
  assert.equal(value.independent, true);
});

for (const [name, changelog, expected] of [
  ['Jira description field ID', { items: [{ fieldId: 'DESCRIPTION' }] }, true],
  ['Jira status update', { items: [{ fieldId: 'status' }] }, false],
  ['field name used when no ID is available', { items: [{ field: 'Summary' }] }, true],
  ['malformed changelog treated as possibly edited', { items: { field: 'status' } }, true],
]) {
  test(name, () => assert.equal(textChanged(changelog), expected));
}

test('incomplete edit rechecks ask the user to reopen the panel', () => {
  assert.deepEqual(editDecision({ stale: true, recheck: { status: 'needs_input', textHash: 'pending' } }), {
    action: 'edited', riskLabel: null, plainLabel: null, textHash: 'pending', note: 'Re-check of the new text needs the panel',
  });
});

for (const [name, format, actual, expected] of [
  ['redact ADF mention names', adfToText, { type: 'mention', attrs: { text: 'Person name', id: 'secret-id' } }, '@person'],
  ['flatten literal ADF title', adfToText, 'A plain title', 'A plain title'],
  ['remove Confluence scripts and code macros', storageToText,
    '<p>Visible</p><script>hidden message</script><ac:structured-macro ac:name="code">hidden code</ac:structured-macro><p>Second</p>', 'Visible\n\nSecond'],
  ['decode numeric and named entities from Confluence', storageToText, '<p>R&amp;D &#x2014; &#67;V</p>', 'R&D — CV'],
]) {
  test(name, () => assert.equal(format(actual), expected));
}

for (const [label, expectedArticle, expectedText] of [
  ['possibly prohibited', 'Article 99(3) and (6)', /if the prohibited practice is confirmed: €35,000,000, or 7%/],
  ['transparency', 'Article 99(4), (6) and (6a)', /€15,000,000, or 3%.*small mid-cap enterprises/],
]) {
  test(`penalty ceiling for ${label}`, () => {
    const info = penaltyFor({ label });
    assert.equal(info.article, expectedArticle);
    assert.match(info.text, expectedText);
  });
}
