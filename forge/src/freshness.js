// Auto re-check on edit: when someone edits a work item or page that carries a saved ActPath result, the result
// is marked stale (it was for an earlier text) and the new text is checked again with the facts already confirmed.
// The saved verdict, its label and any review stay as they were until a person saves again: the app never
// changes a recorded decision on its own, it only says that the decision may be out of date.
import { buildRequest, classify, classifySaved } from './actpath.js';
import { fingerprint, isStale, textHash } from './integrity.js';
import { asAppJira, readIssue, readReviewRecord, readSavedResult, writeSavedResult } from './jira.js';
import { reviewIndex } from './review.js';
import { readPage } from './confluence.js';
import { readPageProperty, writePageProperty } from './confluenceSave.js';
import api from '@forge/api';
import { recordDecision } from './decisions.js';

/** Jira fields whose change can change the verdict: the text ActPath reads. */
const TEXT_FIELDS = new Set(['summary', 'description']);

/** True when a Jira changelog touched the summary or description (or there is no changelog to tell). */
export function textChanged(changelog) {
  const items = changelog?.items;
  if (!Array.isArray(items) || !items.length) return true;
  return items.some((item) => TEXT_FIELDS.has(String(item.fieldId ?? item.field ?? '').toLowerCase()));
}

/**
 * Check the new text with the facts the saved result was based on (role, Annex III points, answers), so the re-check
 * answers the same question. It reads the item's own text only: Teamwork Graph context needs a user, and triggers
 * run as the app. Never throws: a failed re-check still leaves the result marked stale.
 */
export async function recheck(text, saved, hash, { classifyFn = classify, today = new Date() } = {}) {
  const at = today.toISOString();
  try {
    const facts = saved?.request ?? {};
    const request = buildRequest({ description: text, role: facts.role, annexIiiPoints: facts.annex_iii_points, answers: facts.answers });
    const result = await classifySaved(request, classifyFn);
    if (result?.status !== 'classified') return { textHash: hash, at, status: result?.status ?? 'unknown', riskLabel: null, plainLabel: null, changed: null };
    const riskLabel = result.verdict?.label ?? null;
    return { textHash: hash, at, status: 'classified', riskLabel, plainLabel: result.verdict?.plain_label ?? null, changed: riskLabel !== saved?.riskLabel };
  } catch {
    return { textHash: hash, at, status: 'error', riskLabel: null, plainLabel: null, changed: null };
  }
}

/**
 * The saved value after an edit, or null when nothing needs writing. Pure, so the Jira and Confluence triggers
 * share it and the tests cover it without Forge.
 */
export async function nextSavedValue(saved, text, deps = {}) {
  if (!saved?.riskLabel || !saved.textHash) return null; // nothing saved, or saved before fingerprints existed
  const hash = textHash(text);
  // An edit of case, punctuation or spacing only (same textKey) is editorial: the result and its review still count.
  if (!isStale(saved, fingerprint(text))) {
    // Edited back to the saved text: the result counts again.
    if (!saved.stale) return null;
    return { ...saved, stale: false, freshness: 'current', staleSince: null, recheck: null };
  }
  if (saved.stale && saved.recheck?.textHash === hash) return null; // this text was re-checked already
  const now = deps.today ?? new Date();
  return {
    ...saved,
    stale: true,
    freshness: 'stale',
    staleSince: saved.staleSince ?? now.toISOString(),
    recheck: await recheck(text, saved, hash, deps),
  };
}

/** The log entry for an edit: what the re-check of the new text said, or that the edit was undone. */
export function editDecision(next) {
  if (!next.stale) return { action: 'edit-reverted', riskLabel: next.riskLabel, plainLabel: next.plainLabel, textHash: next.textHash };
  const r = next.recheck ?? {};
  const note = r.status === 'classified' ? `Re-check of the new text: ${r.riskLabel}${r.changed ? ' (differs from the saved result)' : ''}` : 'Re-check of the new text needs the panel';
  return { action: 'edited', riskLabel: r.riskLabel ?? null, plainLabel: r.plainLabel ?? null, textHash: r.textHash ?? null, note };
}

/** Trigger handler for avi:jira:updated:issue. */
export async function onIssueUpdated(event, deps = {}) {
  try {
    const key = event?.issue?.key;
    if (!key || !textChanged(event?.changelog)) return { done: false, reason: 'no text change' };
    const request = deps.request ?? asAppJira;
    const saved = await readSavedResult(key, request);
    if (!saved) return { done: false, reason: 'no saved result' };
    const issue = await readIssue(key, request);
    let next = await nextSavedValue(saved, issue.text, deps);
    if (!next) return { done: false, reason: 'up to date' };
    // Keep the searchable review state (aiActReview) in step: an edit makes a review stale, undoing it restores it.
    next = { ...next, reviewState: reviewIndex(next, await readReviewRecord(key, request), fingerprint(issue.text)) };
    await writeSavedResult(key, next, request);
    await recordDecision('issue', issue.id ?? event.issue.id, editDecision(next));
    return { done: true, key, stale: next.stale, recheck: next.recheck };
  } catch (error) {
    console.error('ActPath edit trigger (Jira) failed', error?.message ?? error);
    return { done: false, reason: 'error' };
  }
}

const asAppConfluence = (path, init) => api.asApp().requestConfluence(path, init);

/** Trigger handler for avi:confluence:updated:page. */
export async function onPageUpdated(event, deps = {}) {
  try {
    const id = event?.content?.id;
    if (!id) return { done: false, reason: 'no page' };
    const request = deps.request ?? asAppConfluence;
    const existing = await readPageProperty(id, request);
    if (!existing?.value) return { done: false, reason: 'no saved result' };
    const page = await readPage(id, request);
    const next = await nextSavedValue(existing.value, page.text, deps);
    if (!next) return { done: false, reason: 'up to date' };
    await writePageProperty(id, existing, next, request);
    await recordDecision('page', String(id), editDecision(next));
    return { done: true, pageId: String(id), stale: next.stale, recheck: next.recheck };
  } catch (error) {
    console.error('ActPath edit trigger (Confluence) failed', error?.message ?? error);
    return { done: false, reason: 'error' };
  }
}

/** For the panels: is the saved result still about the current text? */
export function freshnessFor(saved, text) {
  if (!saved?.riskLabel) return null;
  const hash = textHash(text);
  const stale = isStale(saved, fingerprint(text));
  return { stale, staleSince: stale ? (saved.staleSince ?? null) : null, recheck: stale && saved.recheck?.textHash === hash ? saved.recheck : null };
}
