import { randomBytes } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { ActPathError } from '../actpath.js';
import { listClassifiedPages } from '../confluenceSave.js';
import { evidenceRows, exportUrl, EXPORT_TTL_MINUTES } from '../evidence.js';
import { listClassified } from '../jira.js';
import { readPlanTasks } from '../plan.js';
import { loadKey } from '../signing.js';
import { buildAuditBinder } from './build.js';

const TTL = { ttl: { value: EXPORT_TTL_MINUTES, unit: 'MINUTES' } };
const TOKEN_PATTERN = /^[a-f0-9]{48}$/;
const CHUNK_SIZE = 120_000;
const PDF_LIMIT = 3_000_000;
const store = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value, TTL),
};

async function collect(load, itemsKey, cursorKey, identify, wanted) {
  const items = new Map();
  const cursors = new Set();
  let cursor;
  do {
    const page = await load(cursor);
    for (const item of page[itemsKey]) {
      const id = identify(item);
      if (item.riskLabel && (wanted == null || wanted === id)) items.set(id, item);
    }
    cursor = page[cursorKey];
    if (cursor && cursors.has(cursor)) throw new Error('The register search repeated a page.');
    cursors.add(cursor);
  } while (cursor && (!wanted || items.size === 0));
  return [...items.values()];
}

async function readPlanSummaries(issues, loadTasks) {
  const plans = new Map();
  for (let offset = 0; offset < issues.length; offset += 8) {
    await Promise.all(issues.slice(offset, offset + 8).map(async (issue) => {
      try {
        const tasks = await loadTasks(issue, { includeStatus: true });
        const done = tasks.filter(({ fields }) => fields?.status?.statusCategory?.key === 'done').length;
        plans.set(issue.key, tasks.length ? `${done} of ${tasks.length} visible compliance tasks complete` : 'No visible compliance tasks');
      } catch {
        plans.set(issue.key, 'Status unavailable');
      }
    }));
  }
  return plans;
}

export async function collectBinderEvidence(payload, {
  loadIssues = listClassified, loadPages = listClassifiedPages, loadTasks = readPlanTasks,
} = {}) {
  const selection = payload?.selection ?? 'portfolio';
  const issueKey = /^jira:([A-Z][A-Z0-9_]*-\d+)$/.exec(selection)?.[1];
  const pageId = /^page:(\d+)$/.exec(selection)?.[1];
  if (selection !== 'portfolio' && !issueKey && !pageId) throw new ActPathError('Choose a system from the register or the whole portfolio.', 400);
  const filters = payload?.riskLabel ? { riskLabel: payload.riskLabel } : {};
  const outcomes = await Promise.allSettled([
    pageId ? [] : collect((nextPageToken) => loadIssues({ ...filters, ...(issueKey ? { issueKey } : {}) },
      { portfolio: true, nextPageToken }), 'issues', 'nextPageToken', (issue) => issue.key, issueKey),
    issueKey ? [] : collect((cursor) => loadPages(filters, undefined, { paged: true, cursor }),
      'pages', 'nextCursor', (page) => page.id, pageId),
  ]);
  const [jira, confluence] = outcomes;
  const missingSources = ['Jira', 'Confluence'].filter((_, index) => outcomes[index].status === 'rejected');
  if (missingSources.length && (selection !== 'portfolio' || missingSources.length === outcomes.length)) {
    throw new ActPathError('ActPath could not load the chosen evidence. Open the register and try again.', 503);
  }
  const issues = jira.status === 'fulfilled' ? jira.value : [];
  const pages = confluence.status === 'fulfilled' ? confluence.value : [];
  if (!issues.length && !pages.length) throw new ActPathError('There are no accessible saved results for this export.', 400, 'empty_input');
  const plans = await readPlanSummaries(issues, loadTasks);
  return { register: { jira: { ok: true, issues }, confluence: { ok: true, pages } }, plans, missingSources };
}

export async function prepareAuditBinder(payload, { siteUrl, now = new Date(), loadEvidence = collectBinderEvidence,
  storage = store, signingKey = loadKey(), downloadUrl = exportUrl } = {}) {
  const site = String(siteUrl ?? '').replace(/\/$/, '');
  const { register, plans, missingSources } = await loadEvidence(payload);
  const rows = await evidenceRows(register, { siteUrl: site });
  const issuedOn = now.toISOString().slice(0, 10);
  const duties = new Map([...register.jira.issues, ...register.confluence.pages]
    .map((item) => [item.key ?? item.id, { dated: item.datedDuties ?? [], counts: item.dutyDates ?? [] }]));
  const { pdf } = buildAuditBinder(rows, { key: signingKey, issuedOn, siteUrl: site, plans, duties, missingSources });
  if (pdf.length > PDF_LIMIT) throw new ActPathError('The PDF is too large for a Forge download. Choose a risk level or export one system.', 400);

  const token = randomBytes(24).toString('hex');
  const filename = `actpath-audit-binder-${issuedOn}.pdf`;
  const expires = now.getTime() + EXPORT_TTL_MINUTES * 60_000;
  const parts = Math.ceil(pdf.length / CHUNK_SIZE);
  await Promise.all(Array.from({ length: parts }, (_, index) =>
    storage.set(`audit-binder:${token}:${index}`, pdf.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE))));
  await storage.set(`audit-binder:${token}`, { filename, expires, parts });
  const url = new URL(await downloadUrl(token));
  url.searchParams.set('format', 'pdf');
  return { url: url.toString(), filename, rows: rows.length, minutes: EXPORT_TTL_MINUTES, missingSources };
}

const expired = () => ({
  statusCode: 404,
  headers: { 'Content-Type': ['text/plain; charset=utf-8'], 'Cache-Control': ['no-store'] },
  body: 'This audit binder download is unavailable or has expired. Export the PDF again from the register.',
});

export async function serveAuditBinder(request, { now = Date.now(), storage = store } = {}) {
  const token = request?.queryParameters?.t?.[0] ?? '';
  if (!TOKEN_PATTERN.test(token)) return expired();
  try {
    const entry = await storage.get(`audit-binder:${token}`);
    if (!entry || entry.expires <= now) return expired();
    const parts = await Promise.all(Array.from({ length: entry.parts }, (_, index) => storage.get(`audit-binder:${token}:${index}`)));
    if (parts.some((part) => typeof part !== 'string')) return expired();
    return {
      statusCode: 200,
      headers: {
        'Content-Type': ['application/pdf'],
        'Content-Disposition': [`attachment; filename="${entry.filename}"`],
        'Cache-Control': ['no-store'],
        'X-Content-Type-Options': ['nosniff'],
      },
      body: parts.join(''),
    };
  } catch {
    return expired();
  }
}
