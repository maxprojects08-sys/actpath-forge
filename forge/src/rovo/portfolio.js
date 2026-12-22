import { ActPathError } from '../actpath.js';
import { listClassified } from '../jira.js';

const LIMIT = 50;
const MAX_PAGES = 4;
const LEGAL_NOTICE = 'Legal information, not legal advice. Dates and review states are from the saved checks.';

function isoDate(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ActPathError(`${field} must be a calendar date in YYYY-MM-DD format.`, 400);
  }
  return value;
}

function asBoolean(value) {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false' || value == null) return false;
  throw new ActPathError('unreviewedOnly must be true or false.', 400);
}

function portfolioEntry(issue, dateMatches) {
  return {
    key: issue.key,
    summary: issue.summary,
    riskLevel: issue.riskLabel,
    reviewState: issue.review?.state ?? issue.reviewState,
    stale: issue.stale,
    evaluatedAsOf: issue.evaluatedAsOf,
    dateSource: 'Saved ActPath legal graph' + (issue.graphVersion ? ` (${issue.graphVersion})` : ''),
    duties: (issue.datedDuties ?? []).filter(({ date }) => dateMatches(date)),
    savedDateTotals: (issue.dutyDates ?? []).filter(({ date }) => dateMatches(date)),
    dateDetailsComplete: issue.dateDetailsComplete,
  };
}

/** One line of the plain list: what a person asks about, without the hashes and re-check data the app keeps. */
function listEntry({ key, summary, status, riskLabel, plainLabel, role, annexIiiPoints, nextDeadline, dutyCount, articles, classifiedOn, stale, review, reviewState }) {
  return { key, summary, status, riskLabel, plainLabel, role, annexIiiPoints, nextDeadline, dutyCount, articles, classifiedOn, stale, reviewState: review?.state ?? reviewState };
}

export async function listPortfolio(payload = {}, search = listClassified) {
  // riskLevel is the input's former name; callers of an older version may still send it.
  const { projectKey, riskLabel, riskLevel } = payload;
  if (payload.dueBefore == null && payload.changesOn == null && riskLevel == null && payload.unreviewedOnly == null) {
    const { jql, total, counts, issues, nextPageToken } = await search({ projectKey, riskLabel }, { portfolio: true });
    return { status: 'listed', jql, total, counts, issues: issues.map(listEntry), truncated: Boolean(nextPageToken), disclaimer: LEGAL_NOTICE };
  }
  const dueBefore = isoDate(payload.dueBefore, 'dueBefore');
  const changesOn = isoDate(payload.changesOn, 'changesOn');
  const unreviewedOnly = asBoolean(payload.unreviewedOnly);
  const dateMatches = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && (!dueBefore || date < dueBefore) && (!changesOn || date === changesOn);
  const dateFilter = Boolean(dueBefore || changesOn);
  const issues = [];
  let withoutSavedDates = 0;
  let nextPageToken;
  let truncated = false;
  let jql;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await search({ projectKey, riskLabel: riskLevel ?? riskLabel }, { portfolio: true, nextPageToken });
    jql = result.jql;
    for (const issue of result.issues) {
      const entry = portfolioEntry(issue, dateMatches);
      if (unreviewedOnly && ['reviewed', 'current'].includes(entry.reviewState)) continue;
      if (dateFilter && !entry.duties.length && !entry.savedDateTotals.length) {
        if (!entry.dateDetailsComplete && !issue.dutyDates?.length && !issue.datedDuties?.length) withoutSavedDates++;
        continue;
      }
      if (issues.length === LIMIT) { truncated = true; break; }
      issues.push(entry);
    }
    nextPageToken = result.nextPageToken;
    if (truncated || !nextPageToken) break;
  }
  return {
    status: 'listed', jql, total: issues.length, issues, withoutSavedDates,
    truncated: truncated || Boolean(nextPageToken), disclaimer: LEGAL_NOTICE,
  };
}
