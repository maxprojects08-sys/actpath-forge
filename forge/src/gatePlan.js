import { route } from '@forge/api';
import { PLAN_LABEL } from './plan.js';
import { adfToText } from './text.js';
import { isSectionBProduct } from './legal/section-b.js';

const WAIVED = 'actpath-waived';
const DAY_MS = 24 * 60 * 60 * 1000;

function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

async function jiraJson(request, path, init = {}) {
  const reply = await request(path, { headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, ...init });
  if (!reply.ok) throw new Error(`Jira returned HTTP ${reply.status}`);
  return reply.json();
}

async function readPlan(issueKey, request) {
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey)) throw new Error('Invalid Jira work item key');
  const jql = `parent = "${issueKey}" AND labels = "${PLAN_LABEL}"`;
  const fields = ['labels', 'status', 'duedate', 'description', 'summary'];
  const tasks = [];
  let nextPageToken;
  do {
    const page = await jiraJson(request, route`/rest/api/3/search/jql`, {
      method: 'POST',
      body: JSON.stringify({ jql, fields, maxResults: 100, nextPageToken }),
    });
    tasks.push(...page.issues.filter(({ fields }) => fields?.labels?.includes(PLAN_LABEL)));
    nextPageToken = page.nextPageToken;
  } while (nextPageToken);
  return tasks;
}

function dutyDetails({ fields, key }) {
  const description = adfToText(fields.description);
  const capturedDate = /^Applies from: (\d{4}-\d{2}-\d{2})\b/m.exec(description)?.[1];
  // Jira's due date is set to the legal date by the plan and refreshed when the law moves it.
  // Projects that omit the due-date field still have the date in the generated description.
  const date = isoDate(fields.duedate) ?? isoDate(capturedDate);
  const article = /^Legal basis: (.+?) of Regulation /m.exec(description)?.[1]
    ?? fields.summary?.match(/\s\(((?:Articles?|Annex) .+)\)$/)?.[1];
  return { key, date, article, fields };
}

async function hasWaiver({ key, fields }, request) {
  if (!fields.labels.includes(WAIVED)) return false;
  let startAt = 0;
  while (true) {
    const page = await jiraJson(request, route`/rest/api/3/issue/${key}/comment?startAt=${startAt}&maxResults=50`);
    if (page.comments.some(({ body }) => /^Waiver reason:[ \t]*\S/im.test(adfToText(body)))) return true;
    startAt += page.comments.length;
    if (!(startAt < page.total) || page.comments.length === 0) return false;
  }
}

/** Check the compliance plan after the existing human-review gate has passed. */
export async function planGateDecision(issueKey, saved, request, recorded = null) {
  // The app's own record counts first: anyone who can edit the work item can rewrite the saved headline over REST.
  if (isSectionBProduct((recorded ?? saved)?.plainLabel)) return { result: true };
  // Counted from today, or from the evaluation date when that is later. An early date on the work item, which anyone
  // who can edit it can write over REST, must not hide a duty that is due now.
  const today = new Date().toISOString().slice(0, 10);
  const evaluated = isoDate(saved.evaluatedAsOf) ?? isoDate(saved.classifiedOn) ?? today;
  const cutoff = Date.parse(evaluated > today ? evaluated : today) + 90 * DAY_MS;
  try {
    const tasks = await readPlan(issueKey, request);
    if (!tasks.length) return { result: false, errorMessage: 'Create the compliance plan first.' };

    const pending = tasks.map(dutyDetails).filter(({ date, fields }) =>
      date && Date.parse(date) <= cutoff && fields.status?.statusCategory?.key !== 'done');
    const waived = await Promise.all(pending.map((item) => hasWaiver(item, request)));
    const open = pending.filter((_, index) => !waived[index])
      .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key, 'en', { numeric: true }));
    if (!open.length) return { result: true };

    const examples = open.slice(0, 3).map(({ key, article, date }) => `${key} (${article ?? 'article unavailable'}, ${date})`);
    const remaining = open.length > examples.length ? ` and ${open.length - examples.length} more` : '';
    return { result: false, errorMessage: `Complete or waive the open AI Act duties: ${examples.join(', ')}${remaining}.` };
  } catch (error) {
    console.error('ActPath workflow gate could not read the compliance plan', issueKey, error?.message);
    return { result: false, errorMessage: 'ActPath could not check the compliance plan. Try the transition again.' };
  }
}
