// Forge glue for the Teamwork Graph integration. Everything with logic lives in context.js and findings.js, which are
// unit tested; this file only binds them to Forge APIs.
//
// Two directions:
//   1. Read: before classifying a work item, ActPath pulls its parent/child/linked work items, recent comments,
//      goals, linked pull requests and (with a persisted query) linked Confluence pages from Teamwork Graph,
//      as the current user sees them, and adds them to the description it screens. Linked work and comments the
//      graph does not have yet are read from Jira (jira-fallback.js).
//   2. Write: a saved classification is published as an `atlassian:document` through the app's graph:connector,
//      associated with the work item, so the finding is in the graph for search, Rovo and other apps.

import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';
import { ActPathError, buildRequest, classify } from '../actpath.js';
import { forRovo } from '../rovo/answer.js';
import { callerCloudId, needsConsent, runsInConfluence } from '../rovo/caller.js';
import { readIssue } from '../jira.js';
import { refusePlanItem } from '../plan.js';
import { describeWithContext, gatherWorkItemContext, summariseUsed, workItemAri } from './context.js';
import { publishFinding, recordConnectionChange, withdrawFinding } from './findings.js';
import { jiraFallback } from './jira-fallback.js';
import { PERSISTED_QUERIES } from './queries.js';

const store = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value),
};

const twgRequest = (query, variables) => api.asUser().requestTeamworkGraph(query, variables);

/** Persisted query keys come from Forge variables (`forge variables set TWG_QUERY_KEY_LINKED_PAGES <key>`). */
function queryKeys() {
  const keys = {};
  for (const q of PERSISTED_QUERIES) if (process.env[q.envVar]) keys[q.id] = process.env[q.envVar];
  return keys;
}

async function jiraJson(path) {
  const response = await api.asUser().requestJira(path, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new ActPathError(`Jira returned HTTP ${response.status}.`, response.status);
  return response.json();
}

/**
 * What Teamwork Graph and the findings connector need about a work item, read as the current user (so a user who
 * cannot see the work item gets a 404 here): numeric id (graph ARIs use it), browser URL (the finding links to it)
 * and whether an issue security level restricts it (restricted work items are never published site-wide).
 */
async function issueIdentity(key, siteUrl) {
  const [issue, baseUrl] = await Promise.all([
    jiraJson(route`/rest/api/3/issue/${key}?fields=security`),
    siteUrl && /^https:\/\/[a-z0-9-]+\.atlassian\.net\/?$/i.test(siteUrl)
      ? Promise.resolve(siteUrl)
      : jiraJson(route`/rest/api/3/serverInfo`).then((server) => server.baseUrl),
  ]);
  return {
    key: issue.key ?? key,
    id: issue.id,
    url: `${String(baseUrl).replace(/\/$/, '')}/browse/${issue.key ?? key}`,
    restricted: Boolean(issue.fields?.security),
  };
}

/**
 * Publishing writes a site-wide document under the app's identity, so only people who administer the work item's
 * project may publish or withdraw its finding. Anyone who can see the work item can still read the context.
 */
async function assertCanPublish(key) {
  const data = await jiraJson(route`/rest/api/3/mypermissions?issueKey=${key}&permissions=ADMINISTER_PROJECTS`);
  if (!data?.permissions?.ADMINISTER_PROJECTS?.havePermission) {
    throw new ActPathError('Only a project admin can publish or withdraw this work item\'s finding in Teamwork Graph.', 403, 'graph_project_admin_required');
  }
}

const siteUrlFrom = (payload) => payload?.context?.siteUrl ?? payload?.siteUrl;
const issueKeyFrom = (payload) => payload?.issueKey || payload?.context?.jira?.issueKey || payload?.context?.jira?.issue?.key;

/**
 * Read a work item, enrich it with Teamwork Graph context, and classify it.
 * Graph trouble never blocks the classification: on any error ActPath screens the work item's own text and says so.
 */
export async function classifyIssueWithGraph(issueKey, cloudId, inputs = {}, siteUrl) {
  const issue = await readIssue(issueKey);
  refusePlanItem(issue);
  const { description, graphContext, identity } = await issueTextWithGraph(issue, cloudId, siteUrl);
  const request = buildRequest({ ...inputs, description });
  const result = await classify({ ...request, all_duties: true });
  return { issue: { ...issue, ...(identity ?? {}) }, request, result, graphContext };
}

/**
 * The work item's text plus its Teamwork Graph context (parent, links, comments, linked pages), as the current user.
 * The panel's main check and its save use this, so the headline verdict is the one with context. Graph trouble
 * never blocks: on any error the work item's own text is returned, and graphContext says so.
 */
export async function issueTextWithGraph(issue, cloudId, siteUrl, { panelOnly = false } = {}) {
  let identity = null;
  let description = issue.text;
  let graphContext = { summary: 'Teamwork Graph context was not read.', used: [], sources: [] };
  try {
    // The panel has just read this ID as the current user. Publication still needs
    // a separate, authoritative check of the issue's URL and security level.
    if (!panelOnly || !/^\d+$/.test(issue.id)) identity = await issueIdentity(issue.key, siteUrl);
    const ari = workItemAri(cloudId, identity ? identity.id : issue.id);
    const context = await gatherWorkItemContext({
      request: twgRequest, ari, queryKeys: queryKeys(), fallback: jiraFallback(issue, siteUrl), skipRefs: [issue.key], firstRefs: [issue.parentKey],
    });
    const enriched = describeWithContext(issue.text, context);
    description = enriched.description;
    graphContext = {
      summary: summariseUsed(enriched.used, context.sources),
      used: enriched.used,
      sources: context.sources.map(({ id, label, status, error, via }) => ({ id, label, status, error, ...(via ? { via } : {}) })),
    };
  } catch (error) {
    console.warn('Teamwork Graph context skipped', error?.message ?? error);
    graphContext.summary = 'Teamwork Graph context could not be read, so only the work item itself was screened.';
  }
  return { description, graphContext, identity };
}

/** Classify on the server and publish. Never takes a result or URL from the caller. */
async function classifyAndPublish(key, cloudId, inputs, siteUrl) {
  await assertCanPublish(key);
  const run = await classifyIssueWithGraph(key, cloudId, inputs, siteUrl);
  if (run.result.status !== 'classified') return { ...run, publication: null };
  const issue = run.issue.url ? run.issue : { ...run.issue, ...(await issueIdentity(run.issue.key, siteUrl)) };
  const publication = await publishFinding({ graph, store, result: run.result, issue });
  return { ...run, issue, publication };
}

function failure(error) {
  // Not allowed to act as this person yet: Atlassian shows its "Allow access" prompt only when this error gets out.
  if (needsConsent(error)) throw error;
  const known = error instanceof ActPathError || error?.name === 'FindingError' || error?.name === 'TeamworkGraphError';
  if (!known) console.error('ActPath Teamwork Graph action failed', error);
  return { status: 'error', error: known ? error.message : 'Something went wrong while reading Teamwork Graph. Try again in a moment.', ...(error?.code === 'graph_project_admin_required' ? { code: error.code } : {}) };
}

// ---- Rovo / MCP actions ---------------------------------------------------------------------------------------

/** Action: classify a work item using its Teamwork Graph context. */
export async function classifyJiraIssueWithContext(payload, context) {
  try {
    const key = issueKeyFrom(payload);
    if (!key) throw new ActPathError('Which work item? Give a key such as AI-12, or open the work item first.', 400);
    const { issue, result, graphContext } = await classifyIssueWithGraph(key, callerCloudId(payload, context), payload ?? {}, siteUrlFrom(payload));
    return { ...forRovo(result, { kind: 'jira', issueKey: issue.key, summary: issue.summary }, payload ?? {}, { text: issue.text }), teamworkGraph: graphContext };
  } catch (error) { return failure(error); }
}

/** Action: classify with graph context and publish the finding into Teamwork Graph. */
export async function publishFindingToGraph(payload, context) {
  try {
    const key = issueKeyFrom(payload);
    if (!key) throw new ActPathError('Which work item? Give a key such as AI-12, or open the work item first.', 400);
    const { issue, result, graphContext, publication: published } = await classifyAndPublish(key, callerCloudId(payload, context), payload ?? {}, siteUrlFrom(payload));
    // The connection is kept in Jira's storage, so from the Confluence installation it looks missing when it is not.
    const publication = published?.reason === 'not_connected' && runsInConfluence(context)
      ? { ...published, reason: 'publish_from_jira', note: `This ran in Confluence, where ActPath cannot see the findings connector. Publish it from EU AI Act check on ${issue.key} in Jira.` }
      : published;
    return {
      ...forRovo(result, { kind: 'jira', issueKey: issue.key, summary: issue.summary }, payload ?? {}, { text: issue.text }),
      teamworkGraph: { ...graphContext, publication },
    };
  } catch (error) { return failure(error); }
}

// ---- Connector ------------------------------------------------------------------------------------------------

/** graph:connector datasource.onConnectionChange */
export async function onConnectionChange(event) {
  const outcome = await recordConnectionChange(store, event);
  console.log(`Teamwork Graph connection ${outcome.action.toLowerCase()}; ${outcome.connections} active.`);
  return outcome;
}

// ---- Resolver helpers for the issue panel (the core resolver calls these with req.payload and req.context) ----
// Every helper re-reads the work item as the current user; nothing the browser sends is trusted beyond the key.

export async function panelGraphContext({ context, issueKey }) {
  try {
    const key = issueKey || context?.extension?.issue?.key;
    const [identity, own] = await Promise.all([
      issueIdentity(key, context?.siteUrl), jiraJson(route`/rest/api/3/issue/${key}?fields=parent`).catch(() => null),
    ]);
    const parentKey = own?.fields?.parent?.key ?? null;
    const ari = workItemAri(context?.cloudId, identity.id);
    const graphContext = await gatherWorkItemContext({
      request: twgRequest, ari, queryKeys: queryKeys(), fallback: jiraFallback({ key: identity.key, parentKey }, context?.siteUrl), skipRefs: [identity.key], firstRefs: [parentKey],
    });
    const { used } = describeWithContext('', graphContext);
    return { status: 'ok', summary: summariseUsed(used, graphContext.sources), used, sources: graphContext.sources.map(({ id, label, status, via }) => ({ id, label, status, ...(via ? { via } : {}) })) };
  } catch (error) { return failure(error); }
}

/**
 * Panel: classify this work item again with its Teamwork Graph context, so a person without Rovo sees what the
 * context changes. Takes the work item from the panel context only; returns a short verdict, never the context text.
 */
export async function panelClassifyWithGraph({ context, issueKey, answers }) {
  try {
    const key = issueKey || context?.extension?.issue?.key;
    if (!key) throw new ActPathError('Open a work item first.', 400);
    const inputs = answers && typeof answers === 'object' && !Array.isArray(answers) ? { answers } : {};
    const { result, graphContext } = await classifyIssueWithGraph(key, context?.cloudId, inputs, context?.siteUrl);
    return {
      status: result.status === 'classified' ? 'ok' : result.status,
      label: result.verdict?.label ?? null,
      plainLabel: result.verdict?.plain_label ?? null,
      dutyCount: typeof result.duty_count === 'number' ? result.duty_count : null,
      nextDeadline: result.next_deadline ?? null,
      question: result.status === 'needs_input' && typeof result.question?.question === 'string' ? result.question.question : null,
      summary: graphContext.summary,
    };
  } catch (error) { return failure(error); }
}

export async function panelPublishFinding({ context, issueKey, role, annexIiiPoints, answers, answersJson }) {
  try {
    const key = issueKey || context?.extension?.issue?.key;
    const { result, graphContext, publication } = await classifyAndPublish(key, context?.cloudId, { role, annexIiiPoints, answers, answersJson }, context?.siteUrl);
    return { status: result.status === 'classified' ? 'ok' : result.status, summary: graphContext.summary, publication };
  } catch (error) { return failure(error); }
}

export async function panelWithdrawFinding({ context, issueKey }) {
  try {
    const identity = await issueIdentity(issueKey || context?.extension?.issue?.key, context?.siteUrl);
    await assertCanPublish(identity.key);
    return { status: 'ok', ...(await withdrawFinding({ graph, store, issueKey: identity.key })) };
  } catch (error) { return failure(error); }
}
