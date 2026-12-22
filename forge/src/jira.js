// Read Jira work items and write ActPath results back to them.
import api, { route } from '@forge/api';
import * as storage from '@forge/kvs';
import { adfToText, describeWithLimit } from './text.js';
import { ActPathError, commentAdf, issueProperty, labelFor } from './actpath.js';
import { textHash, textKey } from './integrity.js';
import { REVIEW_PROPERTY, reviewIndex, reviewStatus } from './review.js';
import { recordDecision, recordSaver } from './decisions.js';
import { confirmedReview } from './independentReviews.js';
import { refuseIncidentItem } from './incident-guard.js';

export const PROPERTY_KEY = 'actpath-classification';
const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
/** Jira calls as the current user (panels, actions); triggers pass asApp, since no user is present. */
export const asUserJira = (path, init) => api.asUser().requestJira(path, init);
export const asAppJira = (path, init) => api.asApp().requestJira(path, init);

function checkKey(issueKey) {
  const key = String(issueKey ?? '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) throw new ActPathError(`"${issueKey ?? ''}" is not a Jira work item key such as AI-12.`, 400);
  return key;
}

async function json(response, what) {
  if (response.status === 404) throw new ActPathError(`${what} was not found, or you do not have permission to see it.`, 404);
  if (response.status === 403 || response.status === 401) throw new ActPathError(`You do not have permission to ${what.toLowerCase()}.`, 403);
  if (!response.ok) throw new ActPathError(`Jira returned HTTP ${response.status} for ${what.toLowerCase()}.`, response.status);
  if (response.status === 204) return null;
  // Some writes (issue property PUT: 200/201) answer with an empty body, so parse only what is there.
  if (typeof response.text !== 'function') return response.json();
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/**
 * Summary, description and labels of a work item, as the current user sees it. With `property`, what ActPath stored
 * under that key comes along in the same answer, as `stored` (see storedOn).
 */
export async function readIssue(issueKey, request = asUserJira, { property = null } = {}) {
  const key = checkKey(issueKey);
  const response = await request(
    property
      ? route`/rest/api/3/issue/${key}?fields=summary,description,labels,issuetype,project,reporter,parent,subtasks&properties=${property}`
      : route`/rest/api/3/issue/${key}?fields=summary,description,labels,issuetype,project,reporter,parent,subtasks`,
    { headers: { Accept: 'application/json' } },
  );
  const issue = await json(response, `Work item ${key}`);
  refuseIncidentItem({ labels: issue.fields?.labels });
  const summary = issue.fields?.summary ?? '';
  const body = adfToText(issue.fields?.description);
  return {
    key,
    id: issue.id ? String(issue.id) : null,
    summary,
    body,
    labels: issue.fields?.labels ?? [],
    projectKey: issue.fields?.project?.key ?? null,
    isSubtask: issue.fields?.issuetype?.subtask === true,
    hierarchyLevel: issue.fields?.issuetype?.hierarchyLevel ?? null,
    parentKey: issue.fields?.parent?.key ?? null,
    ...(issue.fields?.subtasks ? { subtasks: issue.fields.subtasks.map(({ key: child, fields }) => ({ key: child, summary: fields?.summary ?? '' })) } : {}),
    reporterId: issue.fields?.reporter?.accountId ?? null,
    ...(property && issue.properties ? { stored: issue.properties } : {}),
    ...describeWithLimit(summary, body),
  };
}

export async function readSavedResult(issueKey, request = asUserJira) {
  const key = checkKey(issueKey);
  const response = await request(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, {
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) return null;
  const data = await json(response, `The saved result of ${key}`);
  return data?.value ?? null;
}

/** The human review stored on the work item (see review.js), or null. Never fails a save. */
export async function readReviewRecord(issueKey, request = asUserJira) {
  try {
    const response = await request(route`/rest/api/3/issue/${checkKey(issueKey)}/properties/${REVIEW_PROPERTY}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return (await response.json())?.value ?? null;
  } catch { return null; }
}

/** Replace the saved property as is (the edit trigger marks it stale or current again). */
export async function writeSavedResult(issueKey, value, request = asAppJira) {
  const key = checkKey(issueKey);
  await json(await request(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(value),
  }), `Update the saved result of ${key}`);
}

// Jira's search can be seconds, sometimes minutes behind. The register opens right after samples or results were saved,
// so it names the work items saved in the last minutes and Jira checks those ones as they are now (reconcileIssues).
const SAVED_NOW = 'saved-now:';
const SAVED_NOW_MINUTES = 10;

async function rememberSave(issueId) {
  try { await storage.kvs.set(SAVED_NOW + issueId, Date.now(), { ttl: { value: SAVED_NOW_MINUTES, unit: 'MINUTES' } }); } catch { /* the search finds it by itself, later */ }
}

/** The ids of the work items saved last, newest first, at most the 50 Jira accepts. */
async function savedNow() {
  try {
    const { results } = await storage.kvs.query().where('key', storage.WhereConditions.beginsWith(SAVED_NOW)).limit(100).getMany();
    return results.filter(({ value }) => Date.now() - value < SAVED_NOW_MINUTES * 60_000).sort((a, b) => b.value - a.value)
      .slice(0, 50).map(({ key }) => Number(key.slice(SAVED_NOW.length)));
  } catch { return []; }
}

/**
 * Store the result on the work item: searchable property, verdict label (old ActPath labels replaced) and a comment.
 * A project can refuse the label (no Labels field on its edit screen) or the comment after the result is saved. That is
 * an error, unless `partly` allows it: then the answer names only what was written.
 */
export async function saveResult(issue, result, request, { savedBy = null, partly = false } = {}) {
  refuseIncidentItem(issue);
  if (result.status !== 'classified') throw new ActPathError('Answer the open question before saving a result.', 400);
  const key = issue.key;
  // textHash: which text this result is for, so an edit afterwards marks it stale (see freshness.js).
  const value = { ...issueProperty(result, request), textHash: textHash(issue.text), textKey: textKey(issue.text), freshness: 'current' };
  const duties = result.duties ?? [];
  value.datedDuties = duties.filter(({ applies_from }) => applies_from).map((duty) => ({
    id: duty.id, article: duty.article, date: duty.applies_from, source: duty.eurlex_url ?? null,
  }));
  value.dateDetailsComplete = duties.length >= (result.duty_count ?? duties.length);
  // Who saved it: the human review must come from someone else (separation of duties, see review.js).
  if (savedBy) value.savedBy = savedBy;
  // Searchable review state (aiActReview): a review of the same verdict and text still counts after a re-save.
  const review = issue.stored ? issue.stored[REVIEW_PROPERTY] ?? null : await readReviewRecord(key);
  value.reviewState = reviewIndex(value, review, { textHash: value.textHash, textKey: value.textKey });
  await json(await api.asUser().requestJira(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(value),
  }), `Save the result on ${key}`);
  // Logged as soon as it is saved: the gate compares the two, so a refused label or comment must not part them.
  const [decision] = await Promise.all([
    recordDecision('issue', issue.id, { action: 'saved', riskLabel: value.riskLabel, plainLabel: value.plainLabel, textHash: value.textHash, savedBy }),
    issue.id ? rememberSave(issue.id) : null,
  ]);

  // The result is saved from here on, so one refusal does not stop the next write.
  let refused = null;
  const alsoWrite = async (what, path, method, body) => {
    try {
      const response = await api.asUser().requestJira(path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
      return { data: await json(response, what) };
    } catch (error) {
      refused ??= error;
      return null;
    }
  };
  const label = labelFor(result.verdict?.label);
  const labelOps = (issue.labels ?? []).filter((l) => l.startsWith('aiact-') && l !== label).map((l) => ({ remove: l }));
  if (label && !(issue.labels ?? []).includes(label)) labelOps.push({ add: label });
  const labelled = !labelOps.length || await alsoWrite(`Update the labels of ${key}`, route`/rest/api/3/issue/${key}`, 'PUT', { update: { labels: labelOps } });
  const comment = (await alsoWrite(`Comment on ${key}`, route`/rest/api/3/issue/${key}/comment`, 'POST',
    { body: commentAdf(result, { ownText: issue.text, sentText: request?.description }) }))?.data;
  // An action may arrive without an account id. Jira then says who saved it: the author of the comment.
  if (!savedBy && comment?.author?.accountId) {
    value.savedBy = comment.author.accountId;
    await writeSavedResult(key, value, asUserJira);
    await recordSaver('issue', issue.id, value.savedBy);
  }

  if (refused && !partly) throw refused;
  if (refused) console.error('ActPath saved the result, but not everything with it', refused?.message);
  return { issueKey: key, label: labelled ? label : null, property: value, commentId: comment?.id ?? null, decision: decision ? { seq: decision.seq, hash: decision.hash } : null };
}

/**
 * Review state of a saved result without reading the text: the current fingerprint is the saved one, or, once the
 * edit trigger marked the result stale, the fingerprint of the edited text it re-checked.
 */
export function reviewSummary(saved, review) {
  if (!saved?.riskLabel) return null;
  const currentHash = saved.stale ? (saved.recheck?.textHash ?? 'edited') : (saved.textHash ?? null);
  const { state } = reviewStatus({ saved, review, currentHash });
  return { state, reviewedAt: review?.reviewedAt ?? null, independent: typeof review?.independent === 'boolean' ? review.independent : null };
}

/**
 * The review of a listed work item, under the gate's rule. A storage failure is reported, not shown as unreviewed, and
 * so is a review the work item claims when the app's own copy is in Jira's storage and this runs in Confluence.
 */
async function listedReview(issue, saved, reviewsInJira) {
  const unknown = { state: 'unknown', reviewedAt: null, independent: null };
  const claimed = issue.properties?.[REVIEW_PROPERTY];
  try {
    const confirmed = await confirmedReview(issue.id, claimed);
    return reviewsInJira && !confirmed && claimed?.reviewer ? unknown : reviewSummary(saved, confirmed);
  } catch (error) {
    console.error('ActPath could not check a recorded review', error?.message);
    return unknown;
  }
}

const RISK_LABELS = new Set(['PROHIBITED', 'HIGH-RISK', 'TRANSPARENCY', 'GPAI', 'NOT HIGH-RISK', 'MINIMAL', 'OUT OF SCOPE']);

/**
 * Work items that carry a saved ActPath result, found with the property's JQL alias. `current` also finds the ones saved
 * a moment ago, which the search may not know yet.
 */
export async function listClassified({ projectKey, riskLabel, issueKey } = {}, { portfolio = false, nextPageToken, reviewsInJira = false, current = false } = {}) {
  const clauses = ['aiActRisk IS NOT EMPTY'];
  if (issueKey) {
    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey)) throw new ActPathError('Choose a Jira work item from the register.', 400);
    clauses.push(`key = "${issueKey}"`);
  }
  if (projectKey && String(projectKey).trim()) {
    const project = String(projectKey).trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]+$/.test(project)) throw new ActPathError(`"${projectKey}" is not a Jira project key.`, 400);
    clauses.push(`project = "${project}"`);
  }
  if (riskLabel && String(riskLabel).trim()) {
    const label = String(riskLabel).trim().toUpperCase();
    if (!RISK_LABELS.has(label)) throw new ActPathError(`riskLabel must be one of ${[...RISK_LABELS].join(', ')}.`, 400);
    clauses.push(`aiActRisk = "${label}"`);
  }
  const jql = `${clauses.join(' AND ')} ORDER BY aiActNextDeadline ASC, updated DESC`;
  const search = (reconcileIssues) => api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql, maxResults: 50, fields: ['summary', 'status'], properties: [PROPERTY_KEY, REVIEW_PROPERTY], nextPageToken, reconcileIssues }),
  });
  const recent = current ? await savedNow() : [];
  let response = await search(recent.length ? recent : undefined);
  // The ids only make the list more current: one Jira does not accept, such as a deleted work item, must not empty it.
  if (recent.length && response.status === 400) response = await search();
  const data = await json(response, 'Search work items');
  const issues = await Promise.all((data.issues ?? []).map(async (issue) => {
    const saved = issue.properties?.[PROPERTY_KEY] ?? {};
    return {
      key: issue.key,
      id: issue.id ? String(issue.id) : null,
      summary: issue.fields?.summary,
      status: issue.fields?.status?.name,
      riskLabel: saved.riskLabel ?? null,
      plainLabel: saved.plainLabel ?? null,
      role: saved.role ?? null,
      annexIiiPoints: saved.annexIiiPoints ?? null,
      nextDeadline: saved.nextDeadline ?? null,
      dutyDates: Array.isArray(saved.dutyDates) ? saved.dutyDates : null,
      classifiedOn: saved.classifiedOn ?? null,
      evaluatedAsOf: saved.evaluatedAsOf ?? null,
      stale: saved.stale === true,
      recheck: saved.recheck ?? null,
      articles: saved.articles ?? [],
      dutyCount: saved.dutyCount ?? null,
      textHash: saved.textHash ?? null,
      reviewState: saved.reviewState ?? null,
      // The human review's state for exports (never the reviewer's account id): same rules as the workflow gate.
      review: await listedReview(issue, saved, reviewsInJira),
      ...(portfolio ? {
        graphVersion: saved.graphVersion ?? null,
        datedDuties: Array.isArray(saved.datedDuties) ? saved.datedDuties : [],
        dateDetailsComplete: saved.dateDetailsComplete === true,
      } : {}),
    };
  }));
  const counts = {};
  for (const issue of issues) counts[issue.riskLabel ?? 'unknown'] = (counts[issue.riskLabel ?? 'unknown'] ?? 0) + 1;
  return { jql, total: issues.length, counts, issues, ...(portfolio ? { nextPageToken: data.nextPageToken ?? null } : {}) };
}
