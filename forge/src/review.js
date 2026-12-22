// Human review of a saved ActPath result, with separation of duties, and the workflow gate that relies on it.
//
// A saved HIGH-RISK or PROHIBITED result is only a screening. Before such a work item may move on (for example to
// Done), a person must review it. By default that person must not be the item's reporter or the person who saved
// the result. The review is stored on the work item (issue property actpath-review) together with a hash of the
// description it was made on, so an edit after the review makes it stale.
// The per-item decision log lives in its own property (see the integrity and decision-log modules).
import { ActPathError } from './actpath.js';
import { isStale } from './integrity.js';
import { createHash } from 'node:crypto';
import { withDecision } from './decisions.js';
import { hasOwnSectorLaw } from './legal/penalties.js';
import { gatePolicyFor, normaliseGatePolicy, policySnapshot } from './gatePolicy.js';

export const REVIEW_PROPERTY = 'actpath-review';
export const SETTINGS_KEY = 'actpath-settings';

/** Verdicts the workflow gate holds until reviewed. */
export const GATED = new Set(['PROHIBITED', 'HIGH-RISK']);

export const DEFAULT_SETTINGS = Object.freeze({
  /** The workflow validator blocks unreviewed HIGH-RISK and PROHIBITED items (on the transitions an admin adds it to). */
  gateEnabled: true,
  /** The reviewer may not be the reporter or whoever saved the result. Small teams can switch it off. */
  requireIndependentReviewer: true,
  /** High-risk items need a plan and no open duties in the 90-day window. */
  requireCompliancePlan: true,
  /** The register offers the audit binder (PDF). */
  auditBinderEnabled: true,
  /** Confluence pages offer a draft for the EU database registration when it applies. */
  registrationDraftEnabled: true,
});

/** Settings with defaults for anything missing or of the wrong type. */
export function normaliseSettings(raw) {
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) if (typeof raw?.[key] === 'boolean') out[key] = raw[key];
  if (raw?.policy && typeof raw.policy === 'object') out.policy = normaliseGatePolicy(raw.policy, out);
  return out;
}

/** Why this person may not review this result now, or null when they may. */
export function reviewProblem({ saved, reviewerId, reporterId, settings }) {
  if (!saved?.riskLabel) return { code: 'not_saved', message: 'Save the result to the work item first, then review it.' };
  if (!reviewerId) return { code: 'no_user', message: 'Sign in to review this result.' };
  const s = normaliseSettings(settings);
  const rule = gatePolicyFor(s, saved.riskLabel);
  if (rule.independent && (reviewerId === reporterId || reviewerId === saved.savedBy)) {
    const who = reviewerId === saved.savedBy ? 'You saved this result' : 'You reported this work item';
    return {
      code: 'self_review',
      message: `${who}, so someone else must review it (separation of duties).`
        + (rule.reviewers === 2 ? ' This policy requires two independent reviewers.' : ' A Jira admin can allow self-review for small teams in Jira settings > Apps > ActPath settings.'),
    };
  }
  return null;
}

/** The review record stored on the work item. */
export function reviewRecord({ saved, reviewerId, reporterId, hash, at = new Date().toISOString(), note = null }) {
  return {
    reviewer: reviewerId,
    reviewedAt: at,
    riskLabel: saved.riskLabel,
    plainLabel: saved.plainLabel ?? null,
    classifiedOn: saved.classifiedOn ?? null,
    // hash: the reviewed text's fingerprint ({textHash, textKey}) or, from older callers, its hash alone.
    textHash: typeof hash === 'string' ? hash : hash?.textHash ?? null,
    textKey: typeof hash === 'string' ? null : hash?.textKey ?? null,
    independent: reviewerId !== reporterId && reviewerId !== saved.savedBy,
    note: note ? String(note).slice(0, 500) : null,
  };
}

/** Is the stored review still valid for this saved result and description? */
export function reviewStatus({ saved, review, currentHash }) {
  if (!saved?.riskLabel) return { state: 'none' };
  if (!review?.reviewedAt) return { state: 'unreviewed' };
  if (review.riskLabel !== saved.riskLabel) return { state: 'stale', reason: 'The saved verdict changed after the review.' };
  if (isStale(review, currentHash)) return { state: 'stale', reason: 'The description changed after the review.' };
  return { state: 'reviewed' };
}

/** Whether this site's policy asks for a person's review of a saved result. Without that, nothing says "needs review". */
export function asksForReview(settings, saved) {
  const s = normaliseSettings(settings);
  return Boolean(saved?.riskLabel) && s.gateEnabled && gatePolicyFor(s, saved.riskLabel).review;
}

export function currentIndependentReviews(saved, records, currentHash, reporterId) {
  const current = records.filter((record) => record?.reviewer && record.independent === true
    && record.reviewer !== saved.savedBy && record.reviewer !== reporterId
    && reviewStatus({ saved, review: record, currentHash }).state === 'reviewed');
  return [...new Map(current.map((record) => [record.reviewer, record])).values()];
}

/**
 * The review state as stored on the saved result for JQL (aiActReview): current (a valid review), stale (reviewed,
 * then the text or verdict changed), needed (HIGH-RISK or PROHIBITED, not reviewed) or not-required.
 */
export function reviewIndex(saved, review, currentHash) {
  if (!saved?.riskLabel) return null;
  const { state } = reviewStatus({ saved, review, currentHash });
  if (state === 'reviewed') return 'current';
  if (state === 'stale') return 'stale';
  return GATED.has(String(saved.riskLabel).toUpperCase()) ? 'needed' : 'not-required';
}

const ARTICLES = {
  PROHIBITED: 'Article 5 bans this practice unless a narrow exception applies',
  'HIGH-RISK': 'Articles 14 and 26 require human oversight while it is in use',
};

const shownLabel = (label, plainLabel) => (label === 'PROHIBITED' && /potential|possibl|\bmay\b/i.test(String(plainLabel ?? '')) ? 'POSSIBLY PROHIBITED' : label);

/**
 * Anyone who can edit a work item can rewrite or delete its saved result over REST. When the decision log, which only
 * the app writes, last recorded a verdict this policy holds, the gate waits until the result is saved again. Null
 * when the result on the work item is the recorded one, or the policy does not hold the recorded one.
 */
export function changedResultDecision({ saved, recorded, settings, issueKey = 'This work item' }) {
  if (!recorded?.riskLabel || recorded.riskLabel === saved?.riskLabel) return null;
  const s = normaliseSettings(settings);
  const rule = gatePolicyFor(s, recorded.riskLabel);
  if (!s.gateEnabled || !(rule.review || rule.plan)) return null;
  return {
    result: false,
    errorMessage: `EU AI Act: ${issueKey} was saved as ${shownLabel(recorded.riskLabel, recorded.plainLabel)}, but that result was changed or removed outside ActPath. Open EU AI Act check and save it again.`,
  };
}

/** The workflow validator's answer: {result, errorMessage}. */
export function gateDecision({ saved, review, currentHash, settings, independentReviews = [], reporterId, issueKey = 'This work item' }) {
  const s = normaliseSettings(settings);
  const label = String(saved?.riskLabel ?? '').toUpperCase();
  const rule = gatePolicyFor(s, label);
  if (!s.gateEnabled || !rule.review) return { result: true };
  if (rule.reviewers === 2) {
    const count = currentIndependentReviews(saved, independentReviews, currentHash, reporterId).length;
    if (count >= 2) return { result: true };
    return {
      result: false,
      errorMessage: `${issueKey} needs two independent reviews under the ActPath policy (${count}/2 complete). Open EU AI Act check and click Mark reviewed.`,
    };
  }
  const status = reviewStatus({ saved, review, currentHash });
  if (status.state === 'reviewed' && (review.independent || !rule.independent)) return { result: true };
  const shown = shownLabel(label, saved.plainLabel);
  const why = status.state === 'stale' ? `${status.reason} ` : status.state === 'reviewed' ? 'The review was not independent. ' : '';
  return {
    result: false,
    errorMessage: `EU AI Act: ${issueKey} is ${shown}. ${why}${(!hasOwnSectorLaw(saved.plainLabel) && ARTICLES[label]) || 'Your site policy requires a human review'}. ${rule.independent ? 'Someone other than its reporter must' : 'Someone must'} review it first: EU AI Act check > Mark reviewed.`,
  };
}

/** Read the review property of a work item, or null. */
export async function readReview(issueKey, request) {
  const response = await request(issueKey, 'GET');
  if (response.status === 404) return null;
  if (!response.ok) throw new ActPathError(`Jira returned HTTP ${response.status} reading the review of ${issueKey}.`, response.status);
  const data = await response.json();
  return data?.value ?? null;
}

/** Write the review property. */
export async function writeReview(issueKey, value, request) {
  const response = await request(issueKey, 'PUT', value);
  if (!response.ok) throw new ActPathError(`Jira returned HTTP ${response.status} saving the review of ${issueKey}.`, response.status);
  return value;
}

function publicSettings(raw) {
  const settings = normaliseSettings(raw);
  const change = raw?.policyLog?.entries?.at(-1);
  return change?.action === 'gate-policy'
    ? { ...settings, policyUpdatedBy: change.note, policyUpdatedAt: change.at }
    : settings;
}

/** Read settings from app storage; defaults when nothing is stored or storage fails. */
export async function readSettings(store) {
  try { return (await readSettingsState(store)).settings; } catch { return { ...DEFAULT_SETTINGS }; }
}

/** The settings screen distinguishes configured defaults from a storage error. */
export async function readSettingsState(store) {
  const raw = await store.get(SETTINGS_KEY);
  return { settings: publicSettings(raw), configured: raw != null };
}

export async function writeSettings(store, raw, accountId) {
  const previous = await store.get(SETTINGS_KEY);
  const settings = normaliseSettings({ ...normaliseSettings(previous), ...raw });
  let policyLog = previous?.policyLog;
  const snapshot = policySnapshot(settings);
  if (accountId && snapshot !== policySnapshot(normaliseSettings(previous))) {
    const textHash = createHash('sha256').update(snapshot).digest('hex');
    ({ log: policyLog } = withDecision(policyLog, { action: 'gate-policy', note: accountId, textHash }));
  }
  // Store the active rules and their author in one app-storage write.
  const value = policyLog ? { ...settings, policyLog } : settings;
  await store.set(SETTINGS_KEY, value);
  return publicSettings(value);
}
