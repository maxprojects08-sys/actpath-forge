import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { DEFAULT_SETTINGS, gateDecision, normaliseSettings, readSettings, reviewProblem, reviewRecord, reviewStatus, writeSettings } from '../src/review.js';
import { isStale, textHash } from '../src/integrity.js';
import { importBundled } from './support/bundle.js';

const saved = { riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system', savedBy: 'saver', classifiedOn: '2026-12-14' };
const hash = textHash('AI ranking of job applicants\nOur recruiting team ...');

test('the text hash ignores whitespace changes but not words', () => {
  assert.equal(textHash('a  b\n c'), textHash('a b c'));
  assert.notEqual(textHash('a b c'), textHash('a b d'));
  assert.equal(isStale({ textHash: textHash('x') }, textHash('y')), true);
  assert.equal(isStale({ textHash: textHash('x') }, textHash('x')), false);
  assert.equal(isStale({}, textHash('x')), false);
});

test('separation of duties: the reporter and the saver may not review; others may', () => {
  assert.equal(reviewProblem({ saved, reviewerId: 'reporter', reporterId: 'reporter' }).code, 'self_review');
  assert.equal(reviewProblem({ saved, reviewerId: 'saver', reporterId: 'reporter' }).code, 'self_review');
  assert.equal(reviewProblem({ saved, reviewerId: 'colleague', reporterId: 'reporter' }), null);
  assert.equal(reviewProblem({ saved: null, reviewerId: 'colleague', reporterId: 'reporter' }).code, 'not_saved');
  assert.equal(reviewProblem({ saved, reviewerId: 'saver', reporterId: 'reporter', settings: { requireIndependentReviewer: false } }), null);
});

test('a review records who, when, the verdict, the text hash and whether it was independent', () => {
  const r = reviewRecord({ saved, reviewerId: 'colleague', reporterId: 'reporter', hash, at: '2026-12-14T14:00:00Z' });
  assert.deepEqual({ ...r }, { reviewer: 'colleague', reviewedAt: '2026-12-14T14:00:00Z', riskLabel: 'HIGH-RISK', plainLabel: saved.plainLabel, classifiedOn: '2026-12-14', textHash: hash, textKey: null, independent: true, note: null });
  assert.equal(reviewRecord({ saved, reviewerId: 'saver', reporterId: 'reporter', hash }).independent, false);
});

test('a review goes stale when the description or the saved verdict changes', () => {
  const review = reviewRecord({ saved, reviewerId: 'colleague', reporterId: 'reporter', hash });
  assert.equal(reviewStatus({ saved, review, currentHash: hash }).state, 'reviewed');
  assert.equal(reviewStatus({ saved, review, currentHash: textHash('edited') }).state, 'stale');
  assert.equal(reviewStatus({ saved: { ...saved, riskLabel: 'PROHIBITED' }, review, currentHash: hash }).state, 'stale');
  assert.equal(reviewStatus({ saved, review: null, currentHash: hash }).state, 'unreviewed');
  assert.equal(reviewStatus({ saved: null, review, currentHash: hash }).state, 'none');
});

test('the workflow gate blocks unreviewed HIGH-RISK and PROHIBITED items, citing the article', () => {
  const blocked = gateDecision({ saved, review: null, currentHash: hash, issueKey: 'PLAT-1' });
  assert.equal(blocked.result, false);
  assert.match(blocked.errorMessage, /PLAT-1 is HIGH-RISK/);
  assert.ok(blocked.errorMessage.length < 200, blocked.errorMessage);
  assert.match(blocked.errorMessage, /Articles 14 and 26/);
  assert.match(blocked.errorMessage, /Mark reviewed/);
  const prohibited = gateDecision({ saved: { riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice — Article 5' }, review: null, currentHash: hash });
  assert.match(prohibited.errorMessage, /POSSIBLY PROHIBITED/);
  assert.match(prohibited.errorMessage, /Article 5/);
  assert.ok(prohibited.errorMessage.length < 400);
});

test('the gate passes reviewed, ungated and switched-off cases, and catches stale or self reviews', () => {
  const review = reviewRecord({ saved, reviewerId: 'colleague', reporterId: 'reporter', hash });
  assert.equal(gateDecision({ saved, review, currentHash: hash }).result, true);
  assert.equal(gateDecision({ saved: { riskLabel: 'TRANSPARENCY' }, review: null, currentHash: hash }).result, true);
  assert.equal(gateDecision({ saved: null, review: null, currentHash: hash }).result, true);
  assert.equal(gateDecision({ saved, review: null, currentHash: hash, settings: { gateEnabled: false } }).result, true);
  const stale = gateDecision({ saved, review, currentHash: textHash('changed') });
  assert.equal(stale.result, false);
  assert.match(stale.errorMessage, /description changed after the review/);
  const self = reviewRecord({ saved, reviewerId: 'saver', reporterId: 'reporter', hash });
  assert.equal(gateDecision({ saved, review: self, currentHash: hash }).result, false);
  assert.equal(gateDecision({ saved, review: self, currentHash: hash, settings: { requireIndependentReviewer: false } }).result, true);
});

test('settings default to a strict gate and ignore junk', async () => {
  assert.deepEqual(normaliseSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(normaliseSettings({ gateEnabled: 'no', requireIndependentReviewer: false, auditBinderEnabled: 'no', extra: 1 }), {
    gateEnabled: true, requireIndependentReviewer: false, requireCompliancePlan: true, auditBinderEnabled: true, registrationDraftEnabled: true,
  });
  const store = new Map();
  const kv = { get: async (k) => store.get(k), set: async (k, v) => store.set(k, v) };
  assert.deepEqual(await readSettings(kv), DEFAULT_SETTINGS);
  await writeSettings(kv, { gateEnabled: false });
  assert.equal((await readSettings(kv)).gateEnabled, false);
  // Both documents are offered from the start, also on a site that saved its settings before they were on by default.
  assert.equal((await readSettings(kv)).registrationDraftEnabled, true);
  store.set('actpath-settings', { gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true });
  assert.deepEqual(await readSettings(kv), DEFAULT_SETTINGS);
  await writeSettings(kv, { registrationDraftEnabled: false });
  assert.deepEqual(await readSettings(kv), { ...DEFAULT_SETTINGS, registrationDraftEnabled: false });
  assert.deepEqual(await readSettings({ get: async () => { throw new Error('down'); } }), DEFAULT_SETTINGS);
});

const { ReviewBox } = await importBundled('src/frontend/components/ReviewBox.jsx');
const textOf = (tree) => JSON.stringify(tree.toJSON());

async function renderBox(reply) {
  const calls = [];
  const invoke = async (key, payload) => { calls.push([key, payload]); return key === 'reviewState' ? reply : { ok: true }; };
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(ReviewBox, { invoke })); });
  return { tree, calls };
}

test('the review box asks for a review on a gated result and says why the author cannot give it', async () => {
  const { tree } = await renderBox({ ok: true, gated: true, gatePreview: { result: false, errorMessage: 'EU AI Act: AI-1 is HIGH-RISK.' }, status: { state: 'unreviewed' }, problem: { code: 'self_review', message: 'You saved this result, so someone else must review it.' } });
  const text = textOf(tree);
  assert.match(text, /Human review/);
  assert.match(text, /Needs review/);
  assert.match(text, /Next: ask a colleague to open this work item and press Mark reviewed\./);
  assert.match(text, /With the ActPath gate, Done stays blocked until this review is in place/);
  assert.match(text, /EU AI Act: AI-1 is HIGH-RISK\./, 'the words Jira would show');
  assert.match(text, /A preview of the rule, not a workflow transition: it blocks Done only where a Jira admin added the gate/);
  assert.match(text, /someone else must review it/);
  const button = tree.root.find((n) => n.type === 'Button');
  assert.equal(button.props.isDisabled, true);
});

test('a result that was changed outside ActPath is explained, also for a level the policy asks no review for', async () => {
  const words = 'EU AI Act: AI-1 was saved as HIGH-RISK, but that result was changed or removed outside ActPath.';
  const { tree } = await renderBox({ ok: true, gated: false, gatePreview: { result: false, errorMessage: words }, status: { state: 'unreviewed' } });
  assert.match(textOf(tree), /Done stays blocked/);
  assert.ok(textOf(tree).includes(words));
  const open = await renderBox({ ok: true, gated: false, gatePreview: { result: true }, status: { state: 'reviewed' }, review: { reviewer: 'acc-1', reviewedAt: '2026-12-14T14:00:00Z', independent: true } });
  assert.doesNotMatch(textOf(open.tree), /With the ActPath gate/, 'a gate that never asked for this review has nothing to say');
});

test('the review box shows who reviewed and whether it was independent, and hides when nothing is saved', async () => {
  const { tree } = await renderBox({ ok: true, gated: true, status: { state: 'reviewed' }, review: { reviewer: 'acc-1', reviewedAt: '2026-12-14T14:00:00Z', independent: true } });
  assert.equal(tree.root.find((n) => n.type === 'Lozenge').children[0], 'Reviewed');
  assert.match(textOf(tree), /reviewed this result on 14 Dec 2026\./);
  assert.match(textOf(tree), /Independent review: the reviewer neither reported this work item nor saved the result/);
  assert.equal(tree.root.find((n) => n.type === 'User').props.accountId, 'acc-1');
  const none = await renderBox({ ok: true, status: { state: 'none' } });
  assert.equal(none.tree.toJSON(), null);
});

test('Mark reviewed calls the resolver and reloads', async () => {
  const { tree, calls } = await renderBox({ ok: true, gated: true, status: { state: 'stale', reason: 'The description changed after the review.' }, problem: null });
  assert.match(textOf(tree), /Review out of date/);
  const button = tree.root.find((n) => n.type === 'Button');
  await act(async () => { await button.props.onClick(); });
  assert.deepEqual(calls.map((c) => c[0]), ['reviewState', 'markReviewed', 'reviewState']);
});

test('editorial edits (case, punctuation, spacing) keep a review; a changed word or number does not', async () => {
  const { fingerprint, isStale } = await import('../src/integrity.js');
  const text = 'CV ranker\n\nWe use a vendor AI that ranks job applicants (top 10).';
  const review = reviewRecord({ saved, reviewerId: 'colleague', reporterId: 'reporter', hash: fingerprint(text) });
  assert.equal(review.textKey, fingerprint(text).textKey);
  const status = (t) => reviewStatus({ saved, review, currentHash: fingerprint(t) }).state;
  assert.equal(status('cv ranker - we use a vendor AI, that ranks job applicants: top 10'), 'reviewed');
  assert.equal(status('CV ranker\n\nWe use a vendor AI that ranks job applicants (top 20).'), 'stale');
  assert.equal(status('CV ranker\n\nWe do not use a vendor AI that ranks job applicants (top 10).'), 'stale');
  // A record without a textKey (saved before this change) keeps the strict rule.
  assert.equal(isStale({ textHash: textHash(text) }, fingerprint(text.toLowerCase())), true);
  assert.equal(isStale({ textHash: textHash(text) }, textHash(text.toLowerCase())), true);
});

test('review storage distinguishes missing, denied and saved properties', async () => {
  const { readReview, writeReview } = await import('../src/review.js');
  const review = { independent: true };
  const key = 'AI-7';
  assert.equal(await readReview(key, async () => ({ status: 404 })), null);
  await assert.rejects(readReview(key, async () => ({ status: 503, ok: false })), /HTTP 503 reading/);
  assert.deepEqual(await readReview(key, async (id, method) => {
    assert.equal(id, key);
    assert.equal(method, 'GET');
    return { status: 200, ok: true, json: async () => ({ value: review }) };
  }), review);
  await assert.rejects(writeReview(key, review, async () => ({ status: 403, ok: false })), /HTTP 403 saving/);
  assert.equal(await writeReview(key, review, async (id, method, value) => {
    assert.equal(id, key);
    assert.equal(method, 'PUT');
    assert.deepEqual(value, review);
    return { status: 204, ok: true };
  }), review);
});
