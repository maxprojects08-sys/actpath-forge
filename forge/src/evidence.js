// One-click evidence export from the AI Act register: one CSV row per checked AI system (Jira work item or
// Confluence page) with the verdict, articles, duties, dates, whether the text changed since, the text fingerprint
// and the state of its decision log. The CSV is built as the current user (so it lists only what they can see),
// returned directly to the requesting user in the local listing twin, or kept in app storage for 10 minutes
// under a random token and served by a web trigger in the judged app.
import { randomBytes } from 'node:crypto';
import { ENGINE_MODE } from './engine/mode.js';
import * as forgeApi from '@forge/api';
import { kvs } from '@forge/kvs';
import { readDecisions, verifyDecisions } from './decisions.js';
import { loadKey, signExport, UNSIGNED_TRAILER } from './signing.js';

export const EXPORT_TTL_MINUTES = 10;
const TOKEN = /^[0-9a-f]{48}$/;

let store = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value, { ttl: { value: EXPORT_TTL_MINUTES, unit: 'MINUTES' } }),
};
/** Replace the store (tests). */
export function setExportStore(next) { store = next; }

const LOG_STATE = { intact: 'Verified', mismatch: 'Saved result differs from the log', broken: 'Log altered', empty: 'No entries' };

export const COLUMNS = [
  'Source', 'Key or page id', 'Name', 'Link', 'Risk level', 'Verdict', 'Role', 'Annex III points', 'Articles',
  'Duties', 'Next duties start', 'Checked on', 'Edited since saved', 'Re-check of the new text',
  'Human review', 'Reviewed on', 'Independent reviewer', 'Text fingerprint (SHA-256)', 'Decision log entries', 'Decision log check', 'Latest log hash',
  'Decision log (JSON)',
];

/** A CSV cell: quoted when needed, and text that a spreadsheet would run as a formula is prefixed with '. */
export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let text = Array.isArray(value) ? value.join('; ') : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows) {
  // A byte-order mark so Excel opens UTF-8 (em dashes, accents) correctly; CRLF line ends as RFC 4180 asks.
  return `﻿${[COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

const REVIEW_STATE = { reviewed: 'Reviewed', stale: 'Out of date', unreviewed: 'Not reviewed', unknown: 'Could not be checked', none: 'n/a' };

/** Human review columns: state, day, and whether the reviewer was independent (no names). Pages have no review. */
export function reviewCells(review) {
  if (!review) return ['n/a', '', ''];
  const independent = review.independent === true ? 'Yes' : review.independent === false ? 'No' : '';
  return [REVIEW_STATE[review.state] ?? review.state, review.reviewedAt ? String(review.reviewedAt).slice(0, 10) : '', review.state === 'unreviewed' ? '' : independent];
}

/**
 * The log columns. The full chain goes in as JSON (anchor and entries: times, actions, verdicts, fingerprints and
 * hashes, no names), so `node scripts/verify-evidence.mjs <file>.csv` can re-check it without Jira or this app.
 */
function logSummary(log, saved) {
  const check = verifyDecisions(log, saved, null);
  const chain = log?.entries?.length ? JSON.stringify({ anchor: log.anchor ?? null, entries: log.entries }) : '';
  return [check.count, LOG_STATE[check.status] ?? check.status, check.head, chain];
}

/** Rows for every item in a register load ({ jira, confluence } as registerList returns them). */
export async function evidenceRows({ jira, confluence }, { siteUrl = '', readLog = readDecisions } = {}) {
  const base = String(siteUrl ?? '').replace(/\/$/, '');
  const recheckText = (item) => (item.stale && item.recheck?.status === 'classified' ? item.recheck.riskLabel : '');
  const read = async (kind, id) => { try { return id ? await readLog(kind, id) : null; } catch { return null; } };
  const issues = jira?.ok ? jira.issues ?? [] : [];
  const pages = confluence?.ok ? confluence.pages ?? [] : [];
  return Promise.all([
    ...issues.map(async (issue) => [
      'Jira', issue.key, issue.summary ?? '', `${base}/browse/${issue.key}`, issue.riskLabel, issue.plainLabel, issue.role,
      issue.annexIiiPoints, issue.articles, issue.dutyCount, issue.nextDeadline, issue.classifiedOn,
      issue.stale ? 'Yes' : 'No', recheckText(issue), ...reviewCells(issue.review), issue.textHash, ...logSummary(await read('issue', issue.id), issue),
    ]),
    ...pages.map(async (page) => [
      'Confluence', page.id, page.title ?? '', page.url ? `${base}${page.url}` : '', page.riskLabel, page.plainLabel, page.role,
      page.annexIiiPoints, page.articles, page.dutyCount, page.nextDeadline, page.classifiedOn,
      page.stale ? 'Yes' : 'No', recheckText(page), ...reviewCells(null), page.textHash, ...logSummary(await read('page', page.id), page),
    ]),
  ]);
}

export function exportFilename(now = new Date(), riskLabel = null) {
  const level = riskLabel ? `-${String(riskLabel).toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '';
  return `actpath-ai-act-evidence${level}-${now.toISOString().slice(0, 10)}.csv`;
}

/** Append exactly the same signature trailer for either delivery mechanism. */
export function signedCsv(csv) {
  const key = loadKey();
  const rows = csv.endsWith('\n') ? csv : `${csv}\r\n`;
  const trailer = key ? signExport(rows, key) : UNSIGNED_TRAILER;
  return `${rows}${trailer}\r\n`;
}

/** Store a CSV for download and return its token. */
export async function stashExport(csv, filename, { token = randomBytes(24).toString('hex'), now = Date.now() } = {}) {
  await store.set(`export:${token}`, {
    csv: signedCsv(csv), filename, expires: now + EXPORT_TTL_MINUTES * 60 * 1000,
  });
  return token;
}

// What one export may weigh: a direct answer must fit Forge's 5 MB response limit, a stored one the 240 KiB of a
// storage value. Both leave room for the envelope and the signature.
// https://developer.atlassian.com/platform/forge/limits-invocation/ and /platform/forge/limits-kvs-ce/
const MAX_EXPORT_BYTES = ENGINE_MODE === 'local' ? 4_500_000 : 235_000;

/** One signed CSV, two delivery mechanisms. Only the build-time mode chooses. */
export async function prepareExport(rows, filename) {
  const csv = toCsv(rows);
  if (Buffer.byteLength(JSON.stringify(csv), 'utf8') > MAX_EXPORT_BYTES) {
    return { ok: false, code: 'invalid_input', retryable: false, error: 'This CSV is too large to return in one export. Choose a narrower risk filter and try again.' };
  }
  if (ENGINE_MODE === 'local') return { ok: true, csv: signedCsv(csv), filename, rows: rows.length };
  const token = await stashExport(csv, filename);
  return { ok: true, url: await exportUrl(token), filename, rows: rows.length, minutes: EXPORT_TTL_MINUTES };
}

export const WEBTRIGGER_KEY = 'actpath-evidence-download';

/** The download link for a stashed export: this installation's web trigger URL plus the token. */
export async function exportUrl(token, getUrl = (key) => /** @type {any} */ (forgeApi).webTrigger.getUrl(key)) {
  const url = new URL(await getUrl(WEBTRIGGER_KEY));
  url.searchParams.set('t', token);
  return url.toString();
}

const text = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': ['text/plain; charset=utf-8'], 'Cache-Control': ['no-store'] }, body });

/** Web trigger handler: GET ?t=<token> answers with the CSV as a file download. */
export async function serveExport(request, { now = Date.now() } = {}) {
  const token = request?.queryParameters?.t?.[0] ?? '';
  if (!TOKEN.test(token)) return text(400, 'This download link is not valid. Export again from the AI Act register.');
  let entry = null;
  try { entry = await store.get(`export:${token}`); } catch { entry = null; }
  if (!entry || (entry.expires && entry.expires < now)) {
    return text(404, `This download link has expired (links last ${EXPORT_TTL_MINUTES} minutes). Export again from the AI Act register.`);
  }
  return {
    statusCode: 200,
    headers: {
      'Content-Type': ['text/csv; charset=utf-8'],
      'Content-Disposition': [`attachment; filename="${entry.filename}"`],
      'Cache-Control': ['no-store'],
      'X-Content-Type-Options': ['nosniff'],
    },
    body: entry.csv,
  };
}
