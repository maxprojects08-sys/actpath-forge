// Finds the work items the backlog X-ray should read: everything in Jira that names AI, or describes a use the AI Act
// regulates, and has no saved result yet. Runs as the current user, so nobody learns about work they cannot see.
import { route } from '@forge/api';
import { ActPathError } from '../actpath.js';
import { asUserJira, PROPERTY_KEY } from '../jira.js';
import { INCIDENT_LABEL } from '../legal/incident-clock.js';
import { PLAN_LABEL } from '../plan.js';
import { adfToText, describeWithLimit } from '../text.js';
import { aiSignal, candidateJql } from './terms.js';

// The app's own compliance sub-tasks and incident reports describe duties, not AI systems.
export const OWN_LABELS = [PLAN_LABEL, INCIDENT_LABEL];
/** How many work items one run checks before it asks the person to go on, and how many when that finishes the job. */
export const RUN_SIZE = 60;
export const LONG_RUN = 80;
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
// Forge stops a resolver after 25 seconds; reading stops well before, and the next page waits for the next click.
const SEARCH_BUDGET_MS = 12000;
const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

async function post(request, path, body, what) {
  const response = await request(path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status === 401 || response.status === 403) throw new ActPathError(`You do not have permission to ${what}.`, 403);
  if (!response.ok) throw new ActPathError(`Jira could not ${what} (HTTP ${response.status}).`, response.status);
  return response.json();
}

const searchPage = (request, body, what) => post(request, route`/rest/api/3/search/jql`, {
  fields: ['summary', 'description', 'labels', 'updated'], properties: [PROPERTY_KEY], ...body,
}, what);

/** A found work item with the text the panel would classify, whether it already has a saved result, and its labels. */
function readFound({ key, fields, properties }) {
  const summary = fields?.summary ?? '';
  const body = adfToText(fields?.description);
  return {
    key, summary, body, updated: String(fields?.updated ?? '').slice(0, 10) || null,
    text: describeWithLimit(summary, body).text,
    own: (fields?.labels ?? []).some((label) => OWN_LABELS.includes(label)),
    checked: Boolean(properties?.[PROPERTY_KEY]?.riskLabel),
  };
}

/** How many work items the current user can see, by Jira's own quick estimate. Null when Jira cannot say. */
export async function countWorkItems(request = asUserJira, jql = 'project IS NOT EMPTY') {
  try {
    const { count } = await post(request, route`/rest/api/3/search/approximate-count`, { jql }, 'count the work items');
    return Number.isInteger(count) ? count : null;
  } catch { return null; }
}

/**
 * Candidates for the X-ray, newest first: { candidates: [{ key, summary, updated }], read, checked, nextPageToken, matches }.
 * Reads pages until one run is full. `read` counts what Jira returned, `checked` what already has a saved result, and
 * `matches` is Jira's estimate for the whole search, asked for only when there is more to read.
 * @param {{ request?: Function, nextPageToken?: string, now?: () => number }} [options]
 */
export async function findCandidates({ request = asUserJira, nextPageToken, now = Date.now } = {}) {
  const jql = candidateJql(OWN_LABELS);
  const stopAt = now() + SEARCH_BUDGET_MS;
  const candidates = [];
  let read = 0;
  let checked = 0;
  let token = typeof nextPageToken === 'string' && nextPageToken ? nextPageToken : undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const found = await searchPage(request, { jql, maxResults: PAGE_SIZE, ...(token ? { nextPageToken: token } : {}) }, 'search the work items');
    const issues = (found?.issues ?? []).filter(({ key }) => key).map(readFound);
    read += issues.length;
    checked += issues.filter((issue) => issue.checked).length;
    for (const issue of issues) {
      const signal = issue.own || issue.checked ? null : aiSignal(issue.text);
      if (signal) candidates.push({ key: issue.key, summary: issue.summary, updated: issue.updated });
    }
    token = found?.nextPageToken || undefined;
    if (!token || candidates.length >= LONG_RUN || now() >= stopAt) break;
  }
  return { candidates, read, checked, nextPageToken: token ?? null, matches: token ? await countWorkItems(request, jql) : null };
}

/** The keys a browser may ask for: real work item keys, each once, at most `max`. */
export function cleanKeys(keys, max) {
  const list = Array.isArray(keys) ? keys.map((key) => String(key ?? '').trim().toUpperCase()).filter((key) => ISSUE_KEY.test(key)) : [];
  return [...new Set(list)].slice(0, max);
}

/** Read the given work items again as the user, in one search. Keys Jira does not return are deleted or not visible. */
export async function readWorkItems(keys, request = asUserJira) {
  if (!keys.length) return new Map();
  const found = await searchPage(request, { jql: `key IN (${keys.join(', ')})`, maxResults: keys.length }, 'read the work items');
  return new Map((found?.issues ?? []).filter(({ key }) => key).map((issue) => [issue.key, readFound(issue)]));
}
