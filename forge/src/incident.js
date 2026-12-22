// Article 73 incident tracking: Jira-only, no notification is sent to any authority.
import { createHash } from 'node:crypto';
import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { ActPathError } from './actpath.js';
import { asUserJira, readIssue, readSavedResult } from './jira.js';
import {
  INCIDENT_LABEL, PRACTICE_LABEL, INCIDENT_TYPES, INCIDENT_DISCLAIMER,
  dayNumber, dueDate, incidentEligibility, dutyApplication,
} from './legal/incident-clock.js';
import { INCIDENT_QUOTES } from './legal/article-73.js';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const today = () => new Date().toISOString().slice(0, 10);
const error = (text, status = 400) => new ActPathError(text, status);
const safeKey = (key) => { if (!KEY.test(String(key ?? ''))) throw error('Open a Jira work item first.'); return key; };

async function jiraJson(request, path, init = {}) {
  const response = await request(path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json' } });
  if (!response.ok) throw error(`Jira refused the incident operation (HTTP ${response.status}). Check the project permissions, work type and due date field.`, response.status);
  if (response.status === 204) return null;
  if (typeof response.text !== 'function') return response.json();
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

function reportView(issue) {
  return { key: issue.key, dueDate: issue.fields?.duedate ?? null, done: issue.fields?.status?.statusCategory?.key === 'done',
    practice: (issue.fields?.labels ?? []).includes(PRACTICE_LABEL) };
}

async function search(request, jql, fields) {
  const out = [];
  let next;
  const seen = new Set();
  do {
    const page = await jiraJson(request, route`/rest/api/3/search/jql`, { method: 'POST', body: JSON.stringify({ jql, fields, maxResults: 100, ...(next ? { nextPageToken: next } : {}) }) });
    out.push(...(page?.issues ?? []));
    next = page?.nextPageToken;
    if (next && seen.has(next)) throw error('Jira returned an incomplete incident list. Try again.', 503);
    if (next) seen.add(next);
    if (page?.isLast === false && !next) throw error('Jira returned an incomplete incident list. Try again.', 503);
  } while (next);
  return out;
}

export async function listIncidents(issue, request = asUserJira) {
  const key = safeKey(issue.key);
  // No link name: it can be translated or renamed, and Jira answers an unknown one with an empty list, not an error.
  const items = await search(request, `issue in linkedIssues("${key}") AND labels = "${INCIDENT_LABEL}" ORDER BY duedate ASC`, ['duedate', 'status', 'labels']);
  return items.filter((item) => KEY.test(item.key) && item.key !== key && item.key.startsWith(`${issue.projectKey}-`) && item.fields?.labels?.includes(INCIDENT_LABEL)).map(reportView);
}

export function incidentDescription({ issue, awareness, type, due, appliesFrom, practice }) {
  const text = (value, url) => ({ type: 'text', text: String(value), ...(url ? { marks: [{ type: 'link', attrs: { href: url } }] } : {}) });
  const p = (...content) => ({ type: 'paragraph', content });
  return { type: 'doc', version: 1, content: [
    p(text(`System: ${issue.key}. Awareness date: ${awareness}. Legal maximum date: ${due}.`)),
    p(text(practice ? `Practice run, the duty applies from ${appliesFrom}.` : 'Report promptly; the due date is the outer legal maximum, not a waiting period.')),
    p(text('Article 73(1) — official text: ', INCIDENT_QUOTES['1'].url), text(INCIDENT_QUOTES['1'].text)),
    p(text(`Article 73(${type.paragraph}) — official text: `, type.url), text(type.text)),
    p(text('Check sector-specific reporting rules in '), text('Article 73(9)–(10)', INCIDENT_QUOTES['1'].url), text('. This Jira item tracks the report; it does not notify any authority.')),
    p(text(INCIDENT_DISCLAIMER)),
  ] };
}

async function ensureRelated(request, parentKey, reportKey) {
  // Jira's Create issue link endpoint is idempotent for a duplicate link with no comment.
  const link = (type) => jiraJson(request, route`/rest/api/3/issueLink`, { method: 'POST', body: JSON.stringify({
    type, inwardIssue: { key: parentKey }, outwardIssue: { key: reportKey },
  }) });
  try { await link({ name: 'Relates' }); }
  catch (failure) {
    if (failure?.status !== 404) throw failure;
    // This site has no link type of that name. "Relates" is the one that reads the same in both directions.
    const types = (await jiraJson(request, route`/rest/api/3/issueLinkType`))?.issueLinkTypes ?? [];
    const type = types.find(({ inward, outward }) => inward && inward === outward);
    if (!type) throw failure;
    await link({ id: type.id });
  }
}

async function reportType(request, project) {
  const page = await jiraJson(request, route`/rest/api/3/issue/createmeta/${project}/issuetypes`);
  const types = (page?.issueTypes ?? page?.values ?? []).filter((item) => !item.subtask && (item.hierarchyLevel === undefined || item.hierarchyLevel === 0));
  const type = types.find((item) => /^task$/i.test(item.name)) ?? types[0];
  if (!type?.id) throw error('This project has no standard work type for an incident report.');
  return type;
}

export async function createIncident(issue, saved, payload, { request = asUserJira, store = kvs, now = today, accountId } = {}) {
  safeKey(issue.key);
  if (incidentEligibility(saved) !== 'provider') throw error('Only a saved high-risk provider system can start this incident clock.', 403);
  const appliesFrom = dutyApplication(saved);
  if (!appliesFrom) throw error('The saved result has no dated Article 73 duty. Check and save the system again first.');
  if (!accountId || typeof payload?.requestId !== 'string' || !UUID.test(payload.requestId)) throw error('Open the incident form again before submitting.');
  const awareness = payload.awarenessDate;
  const currentDay = now();
  const type = INCIDENT_TYPES.find((item) => item.id === payload.type);
  const due = dueDate(awareness, payload.type);
  if (!due || dayNumber(awareness) > dayNumber(currentDay)) throw error('Choose a valid incident type and awareness date on or before today.');
  const practice = appliesFrom > currentDay || appliesFrom > awareness;
  const project = String(issue.projectKey ?? '');
  if (!/^[A-Z][A-Z0-9_]+$/.test(project) || !issue.key.startsWith(`${project}-`)) throw error('The work item must be in a Jira project.');

  // A restricted system's summary should never be copied into an ordinary project issue.
  const parent = await jiraJson(request, route`/rest/api/3/issue/${issue.key}?fields=security`);
  if (!Object.hasOwn(parent?.fields ?? {}, 'security') || parent.fields.security) throw error('This system has restricted visibility. Use your project’s restricted incident reporting process.', 403);
  const digest = createHash('sha256').update(JSON.stringify([issue.key, accountId, payload.requestId])).digest('hex');
  const marker = `actpath-incident-request-${digest.slice(0, 32)}`;
  const storeKey = `incident-request:${digest}`;
  const fingerprint = JSON.stringify([awareness, type.id, due, practice, appliesFrom]);
  let previous = await store.get(storeKey);
  if (previous && previous.fingerprint !== fingerprint) throw error('This submission was already used. Start a new form for a different incident.');
  let key = previous?.key;
  if (!key) {
    // Recovery from an uncertain create response or failed KVS write (Jira search may be eventually consistent).
    const matches = await search(request, `project = "${project}" AND labels = "${INCIDENT_LABEL}" AND labels = "${marker}"`, ['labels', 'duedate']);
    const existing = matches.find((item) => KEY.test(item.key) && item.key.startsWith(`${project}-`) && item.fields?.labels?.includes(marker) && item.fields?.duedate === due);
    key = existing?.key;
    if (!key) {
      if (previous) throw error('An earlier submission may still be creating the report. Wait and check Jira before retrying.', 503);
      const workType = await reportType(request, project);
      // Lock the submission before creating; two concurrent clicks cannot both create it.
      try {
        await store.set(storeKey, { fingerprint }, { keyPolicy: 'FAIL_IF_EXISTS', ttl: { value: 10, unit: 'MINUTES' } });
      } catch {
        throw error('This submission may already be in progress. Try again after checking Jira.', 503);
      }
      const fields = {
        project: { key: project }, issuetype: { id: workType.id },
        summary: `Serious incident report: ${issue.summary}`.slice(0, 255),
        labels: [INCIDENT_LABEL, marker, ...(practice ? [PRACTICE_LABEL] : [])],
        duedate: due, description: incidentDescription({ issue, awareness, type, due, appliesFrom, practice }),
      };
      try {
        const created = await jiraJson(request, route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) });
        key = created?.key;
        if (!KEY.test(String(key ?? '')) || !key.startsWith(`${project}-`)) throw error('Jira did not return the created report key. Check Jira before retrying.', 503);
      } catch (failure) {
        // A 4xx rejection is unambiguous. For ambiguous failures, keep the lock to avoid immediate duplicate writes.
        if (failure instanceof ActPathError && failure.status >= 400 && failure.status < 500) await store.delete(storeKey);
        throw failure;
      }
    }
    await store.set(storeKey, { fingerprint, key }, { ttl: { value: 7, unit: 'DAYS' } });
  }
  safeKey(key);
  // Re-read the known key as the current user; never link arbitrary caller-provided keys.
  const report = await jiraJson(request, route`/rest/api/3/issue/${key}?fields=labels,duedate,status`);
  if (report?.key !== key || !key.startsWith(`${project}-`) || !report.fields?.labels?.includes(INCIDENT_LABEL) || !report.fields.labels.includes(marker)) throw error('The existing incident report is not accessible or no longer has the expected markers.', 403);
  try { await ensureRelated(request, issue.key, key); }
  catch { throw error(`Report ${key} was created but could not be linked. Retry this same form to link it, not to create another report.`, 503); }
  return reportView(report);
}

async function systemFrom(context) {
  const key = safeKey(context?.extension?.issue?.key);
  return Promise.all([readIssue(key), readSavedResult(key)]);
}
export async function incidentState({ context }) {
  const [issue, saved] = await systemFrom(context);
  const eligibility = incidentEligibility(saved);
  const reports = eligibility === 'provider' ? await listIncidents(issue) : [];
  return { ok: true, eligibility, appliesFrom: dutyApplication(saved), today: today(), reports };
}
export async function incidentSubmit({ context, payload }) {
  const [issue, saved] = await systemFrom(context);
  const report = await createIncident(issue, saved, payload, { accountId: context?.accountId });
  return { ok: true, report };
}
