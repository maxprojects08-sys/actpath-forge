#!/usr/bin/env node
// Put the demo site back in its "before the take" state, so the video can be recorded again.
//
//   node scripts/reset-demo.mjs --site one-atlas-swun.atlassian.net                          # dry run: what would change
//   node scripts/reset-demo.mjs --site one-atlas-swun.atlassian.net --send                   # reset
//   node scripts/reset-demo.mjs --site one-atlas-swun.atlassian.net --send --delete-takes    # also delete items made during takes
//
// It removes what "Save to work item" and "Save to page" added during a take (the ActPath property, the aiact-*
// labels, the ActPath comment and any human review) from the work items and pages the video saves on, and checks that the items
// that must stay saved for the JQL, CQL and register scenes still are. With --delete-takes it also deletes the work
// items created in the "Create" scene (exact summary, newer than the seeded items, without the actpath-demo label).
// Uses ATLASSIAN_EMAIL / ATLASSIAN_API_TOKEN (or FORGE_EMAIL / FORGE_API_TOKEN). The token is never printed.
// QA leftovers in the demo project are listed by default and deleted only with --send. Drafts are reported, never removed.
// Teamwork Graph findings and Rovo chats are not touched: withdraw a finding through the agent.

export const JIRA_PROPERTY = 'actpath-classification';
export const PAGE_PROPERTY = 'actpath_classification';
export const COMMENT_MARK = 'EU AI Act check (ActPath)';
export const REVIEW_PROPERTY = 'actpath-review';

/** The demo site as the video needs it before a take (see forge/demo/DEMO_KIT.md). */
export const DEMO = {
  // Saved during the video, so they must start unsaved.
  cleanIssues: ['PLAT-33510', 'PLAT-33511', 'PLAT-33512', 'PLAT-33513', 'PLAT-33514', 'PLAT-33516', 'PLAT-33517', 'PLAT-33518', 'PLAT-33519', 'PLAT-33520', 'PLAT-33521'],
  cleanPages: ['4030465', '4096001', '4128769', '4030487'],
  // Must stay saved: the JQL, CQL and register scenes show them next to what the take saves.
  keepIssues: { 'PLAT-33515': 'HIGH-RISK' },
  keepPages: { '4063233': 'HIGH-RISK', '4161537': 'HIGH-RISK' },
  // Work items made live in the "Create" scene.
  takeSummaries: ['Customer support chatbot'],
  lastSeededIssue: 'PLAT-33521',
};

const ADF_TEXT = (node) => (!node ? '' : node.type === 'text' ? node.text ?? '' : (node.content ?? []).map(ADF_TEXT).join(' '));

/** True for a comment that ActPath's "Save to work item" wrote (its first words are fixed). */
export function isActPathComment(comment) {
  const text = typeof comment?.body === 'string' ? comment.body : ADF_TEXT(comment?.body);
  return text.trimStart().startsWith(COMMENT_MARK);
}

const issueNumber = (key) => Number(String(key).split('-')[1]);

/** What to undo on one work item: {labels: [to remove], comments: [ids], property: bool}. */
export function issueResetPlan({ labels = [], comments = [], hasProperty = false, hasReview = false }) {
  return {
    review: Boolean(hasReview),
    labels: labels.filter((l) => l.startsWith('aiact-')),
    comments: comments.filter(isActPathComment).map((c) => c.id),
    property: Boolean(hasProperty),
  };
}

/** What to undo on one page: {labels: [to remove], propertyId: id or null}. */
export function pageResetPlan({ labels = [], property = null }) {
  return { labels: labels.filter((l) => l.startsWith('aiact-')), propertyId: property?.id ?? null };
}

export const isEmptyPlan = (plan) => !plan.labels.length && !(plan.comments?.length) && !plan.property && !plan.review && !plan.propertyId;

/** A work item created during a take: same project, newer than the seed, a take summary, not a seeded demo item. */
export function isTakeItem(issue, demo = DEMO) {
  const [project] = demo.lastSeededIssue.split('-');
  return String(issue.key).startsWith(`${project}-`)
    && issueNumber(issue.key) > issueNumber(demo.lastSeededIssue)
    && demo.takeSummaries.includes(String(issue.fields?.summary ?? '').trim())
    && !(issue.fields?.labels ?? []).includes('actpath-demo');
}

/** Only post-seed QA items in the demo project, never a seed or explicitly kept item. */
export function isQaItem(issue, demo = DEMO) {
  const [project] = demo.lastSeededIssue.split('-');
  const key = String(issue?.key ?? '');
  const labels = issue?.fields?.labels ?? [];
  return new RegExp(`^${project}-[0-9]+$`).test(key)
    && issueNumber(key) > issueNumber(demo.lastSeededIssue)
    && !demo.cleanIssues.includes(key) && !Object.hasOwn(demo.keepIssues, key)
    && !labels.includes('actpath-demo')
    && (/\bQA fil\b/.test(String(issue?.fields?.summary ?? '')) || labels.includes('actpath-qa'));
}

/** Inspect every page of post-seed work items, re-read each candidate before a deletion. */
export async function resetQaItems(call, { send = false, log = console.log, demo = DEMO } = {}) {
  const [project] = demo.lastSeededIssue.split('-');
  const jql = `project = ${project} AND key > ${demo.lastSeededIssue} ORDER BY key`;
  const found = new Map();
  let next;
  const seen = new Set();
  do {
    const params = new URLSearchParams({ jql, fields: 'summary,labels', maxResults: '50' });
    if (next) params.set('nextPageToken', next);
    const page = await call(`/rest/api/3/search/jql?${params}`);
    for (const issue of page.issues ?? []) if (isQaItem(issue, demo)) found.set(issue.key, issue);
    next = page.nextPageToken;
    if (next && seen.has(next)) throw new Error('Jira search repeated a page token; no QA deletions performed.');
    if (next) seen.add(next);
    if (page.isLast === false && !next) throw new Error('Jira search returned an incomplete page; no QA deletions performed.');
  } while (next);
  let count = 0;
  for (const issue of found.values()) {
    if (send) {
      const current = await call(`/rest/api/3/issue/${issue.key}?fields=summary,labels`, {}, { allow404: true });
      if (!current || current.key !== issue.key || !isQaItem(current, demo)) {
        log(`CHECK    ${issue.key}: QA marker changed or item missing; not deleted.`);
        continue;
      }
      await call(`/rest/api/3/issue/${issue.key}`, { method: 'DELETE' });
    }
    count += 1;
    log(`${send ? 'deleted' : 'would delete'} ${issue.key} (${issue.fields.summary}, QA leftover)`);
  }
  return count;
}

/** Report drafts on the known demo pages; the Jira editor's unsaved changes aren't exposed by issue REST. */
export async function reportDrafts(call, { log = console.log, demo = DEMO } = {}) {
  log('CHECK    PLAT-33512: reported unsaved description; open the Jira editor and inspect it manually. Jira issue REST cannot see browser-local drafts.');
  const pageIds = new Set([...demo.cleanPages, ...Object.keys(demo.keepPages), '3899393']);
  for (const id of pageIds) {
    try {
      // Confluence REST API v2 Get page by id: get-draft returns an available unpublished draft.
      const draft = await call(`/wiki/api/v2/pages/${id}?get-draft=true&status=draft`, {}, { allow404: true });
      if (draft?.status === 'draft') log(`CHECK    page ${id}: unpublished draft (${draft.title ?? 'untitled'}); review manually.`);
      else log(`draft    page ${id}: no accessible draft returned.`);
    } catch (error) {
      log(`CHECK    page ${id}: could not check for draft; check manually (${error.message}).`);
    }
  }
}

/** Problems with the items that must stay saved, as readable lines (empty when all is well). */
export function keepProblems(found, wanted) {
  return Object.entries(wanted)
    .filter(([id, label]) => found[id] !== label)
    .map(([id, label]) => `${id} should be saved as ${label} but is ${found[id] ?? 'not saved'}: open it and click Save.`);
}

export function siteHost(site) {
  const host = String(site ?? '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9-]+\.atlassian\.net$/i.test(host)) throw new Error('--site must look like your-site.atlassian.net');
  return host;
}

const arg = (argv, name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };

async function main(argv) {
  const host = siteHost(arg(argv, '--site'));
  const send = argv.includes('--send');
  const deleteTakes = argv.includes('--delete-takes');
  const email = process.env.ATLASSIAN_EMAIL ?? process.env.FORGE_EMAIL;
  const token = process.env.ATLASSIAN_API_TOKEN ?? process.env.FORGE_API_TOKEN;
  if (!email || !token) throw new Error('Set ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN (or FORGE_EMAIL and FORGE_API_TOKEN).');
  const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
  const call = async (path, init = {}, { allow404 = false } = {}) => {
    const response = await fetch(`https://${host}${path}`, {
      ...init,
      headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    if (allow404 && response.status === 404) return null;
    const text = await response.text();
    if (!response.ok) throw new Error(`${init.method ?? 'GET'} ${path.split('?')[0]} -> HTTP ${response.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  };
  const verb = send ? 'removed' : 'would remove';
  let changes = 0;

  for (const key of DEMO.cleanIssues) {
    const issue = await call(`/rest/api/3/issue/${key}?fields=labels,comment`, {}, { allow404: true });
    if (!issue) { console.log(`missing  ${key}`); continue; }
    const property = await call(`/rest/api/3/issue/${key}/properties/${JIRA_PROPERTY}`, {}, { allow404: true });
    const review = await call(`/rest/api/3/issue/${key}/properties/${REVIEW_PROPERTY}`, {}, { allow404: true });
    const plan = issueResetPlan({ labels: issue.fields.labels, comments: issue.fields.comment?.comments, hasProperty: Boolean(property), hasReview: Boolean(review) });
    if (isEmptyPlan(plan)) { console.log(`clean    ${key}`); continue; }
    changes += 1;
    console.log(`${verb} ${key}: ${[plan.property && 'property', plan.review && 'review', ...plan.labels, plan.comments.length && `${plan.comments.length} comment(s)`].filter(Boolean).join(', ')}`);
    if (!send) continue;
    if (plan.property) await call(`/rest/api/3/issue/${key}/properties/${JIRA_PROPERTY}`, { method: 'DELETE' });
    if (plan.review) await call(`/rest/api/3/issue/${key}/properties/${REVIEW_PROPERTY}`, { method: 'DELETE' });
    if (plan.labels.length) {
      await call(`/rest/api/3/issue/${key}?notifyUsers=false`, { method: 'PUT', body: JSON.stringify({ update: { labels: plan.labels.map((l) => ({ remove: l })) } }) });
    }
    for (const id of plan.comments) await call(`/rest/api/3/issue/${key}/comment/${id}`, { method: 'DELETE' });
  }

  for (const id of DEMO.cleanPages) {
    const labels = await call(`/wiki/api/v2/pages/${id}/labels?limit=100`, {}, { allow404: true });
    if (!labels) { console.log(`missing  page ${id}`); continue; }
    const properties = await call(`/wiki/api/v2/pages/${id}/properties?key=${PAGE_PROPERTY}`);
    const plan = pageResetPlan({ labels: (labels.results ?? []).map((l) => l.name), property: properties.results?.[0] });
    if (isEmptyPlan(plan)) { console.log(`clean    page ${id}`); continue; }
    changes += 1;
    console.log(`${verb} page ${id}: ${[plan.propertyId && 'property', ...plan.labels].filter(Boolean).join(', ')}`);
    if (!send) continue;
    if (plan.propertyId) await call(`/wiki/api/v2/pages/${id}/properties/${plan.propertyId}`, { method: 'DELETE' });
    for (const label of plan.labels) await call(`/wiki/rest/api/content/${id}/label?name=${encodeURIComponent(label)}`, { method: 'DELETE' });
  }

  const [project] = DEMO.lastSeededIssue.split('-');
  const summaries = DEMO.takeSummaries.map((s) => `"${s.replace(/"/g, '\\"')}"`).join(', ');
  const jql = `project = ${project} AND key > ${DEMO.lastSeededIssue} AND summary ~ ${summaries.split(', ')[0]} ORDER BY key`;
  const found = await call(`/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=summary,labels&maxResults=50`);
  for (const issue of (found.issues ?? []).filter((i) => isTakeItem(i))) {
    changes += 1;
    if (send && deleteTakes) {
      await call(`/rest/api/3/issue/${issue.key}`, { method: 'DELETE' });
      console.log(`deleted  ${issue.key} (${issue.fields.summary}, made during a take)`);
    } else {
      console.log(`take item ${issue.key} (${issue.fields.summary})${deleteTakes ? ': would delete' : ': add --delete-takes to delete it'}`);
    }
  }

  changes += await resetQaItems(call, { send });
  await reportDrafts(call);

  const savedIssues = {};
  for (const key of Object.keys(DEMO.keepIssues)) {
    // Kept items keep their saved result, but a human review from an earlier take is cleared so the gate scene works.
    if (await call(`/rest/api/3/issue/${key}/properties/${REVIEW_PROPERTY}`, {}, { allow404: true })) {
      changes += 1;
      console.log(`${verb} ${key}: review`);
      if (send) await call(`/rest/api/3/issue/${key}/properties/${REVIEW_PROPERTY}`, { method: 'DELETE' });
    }
    const kept = (await call(`/rest/api/3/issue/${key}/properties/${JIRA_PROPERTY}`, {}, { allow404: true }))?.value;
    // With the review gone, the searchable review state (aiActReview) goes back to "needed".
    if (kept && ['current', 'stale'].includes(kept.reviewState)) {
      changes += 1;
      console.log(`${verb} ${key}: review state ${kept.reviewState}`);
      const reviewState = ['HIGH-RISK', 'PROHIBITED'].includes(kept.riskLabel) ? 'needed' : 'not-required';
      if (send) await call(`/rest/api/3/issue/${key}/properties/${JIRA_PROPERTY}`, { method: 'PUT', body: JSON.stringify({ ...kept, reviewState }) });
    }
    savedIssues[key] = kept?.riskLabel;
  }
  const savedPages = {};
  for (const id of Object.keys(DEMO.keepPages)) {
    savedPages[id] = (await call(`/wiki/api/v2/pages/${id}/properties?key=${PAGE_PROPERTY}`)).results?.[0]?.value?.riskLabel;
  }
  const problems = [...keepProblems(savedIssues, DEMO.keepIssues), ...keepProblems(savedPages, DEMO.keepPages)];
  for (const line of problems) console.log(`CHECK    ${line}`);
  console.log(problems.length ? 'Fix the CHECK lines before the take.' : `Saved items in place: ${[...Object.keys(DEMO.keepIssues), ...Object.keys(DEMO.keepPages).map((p) => `page ${p}`)].join(', ')}.`);
  console.log(send ? `Done: ${changes} item(s) reset.` : `Dry run: ${changes} item(s) to reset. Add --send to reset.`);
  if (problems.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exit(1); });
}
