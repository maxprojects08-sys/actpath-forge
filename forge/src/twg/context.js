// Gather the Teamwork Graph context around a Jira work item and turn it into extra description text for ActPath.
//
// A work item's summary and description rarely hold every fact the EU AI Act screening needs. The facts that decide
// a classification (who the system affects, whether a person takes the final decision, whether the team builds the
// system or buys it) are often in the parent epic, a comment, a goal or a linked Confluence spec. Teamwork Graph
// returns all of these through one API, as the current user sees them.
//
// This module is pure: the caller passes a `request(query, variables)` function, so it runs in unit tests without
// Forge. In the app, `request` wraps `api.asUser().requestTeamworkGraph` (see ./index.js).

import {
  CUSTOM_QUERY,
  PAGE_SIZE,
  PERSISTED_QUERIES,
  WORK_ITEM_COMMENTS,
  WORK_ITEM_DEV_ARTIFACTS,
  WORK_ITEM_GOALS,
  WORK_ITEM_HIERARCHY,
} from './queries.js';

/** Characters of graph context added to the description. ActPath accepts 10,000 characters in total. */
export const MAX_CONTEXT_CHARS = 6000;
/** ActPath's own limit on the description it screens (see buildRequest in ../actpath.js). */
export const ACTPATH_MAX_CHARS = 10000;
/** Items per source, so one busy source (25 linked work items) cannot crowd out comments or pages. */
export const MAX_ITEMS_PER_SOURCE = 6;
/** Per-query time limit: graph context is a bonus and must never push the action past Forge's time limit. */
export const QUERY_TIMEOUT_MS = 4000;
/**
 * All sources together must finish within this, retries included. A source that times out or fails on a
 * transient error is tried once more inside what is left, so one slow answer does not drop the context (which
 * can turn a High-risk verdict into a role question).
 */
export const CONTEXT_DEADLINE_MS = 8000;
const MIN_RETRY_MS = 1500;
// Atlassian reports some of its own outages as an ordinary answer: HTTP 200 with "... temporarily unavailable".
const transient = (error) => error?.code === 'TIMEOUT' || (typeof error?.status === 'number' && (error.status >= 500 || error.status === 429))
  || /temporarily unavailable/i.test(error?.message ?? '');
const MAX_ITEM_CHARS = 600;
const COMMENT_WINDOW = 'P90D';

export class TeamworkGraphError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'TeamworkGraphError';
    this.status = status;
    this.code = code;
  }
}

const CLOUD_ID = /^[0-9a-f-]{36}$/i;
const NUMERIC_ID = /^\d+$/;

/** ARI of a Jira work item: ari:cloud:jira:<cloudId>:issue/<numeric issue id>. Curated queries take ARIs, not keys. */
export function workItemAri(cloudId, issueId) {
  const cloud = String(cloudId ?? '').trim();
  const id = String(issueId ?? '').trim();
  if (!CLOUD_ID.test(cloud)) throw new TeamworkGraphError('A Jira cloud ID is needed to address the work item in Teamwork Graph.');
  if (!NUMERIC_ID.test(id)) throw new TeamworkGraphError('A numeric Jira issue ID is needed to address the work item in Teamwork Graph.');
  return `ari:cloud:jira:${cloud}:issue/${id}`;
}

/** Run one GraphQL document and return `data`, or throw with the first GraphQL error. */
export async function runQuery(request, query, variables, { timeoutMs = QUERY_TIMEOUT_MS, withErrors = false } = {}) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new TeamworkGraphError(`Teamwork Graph did not answer within ${timeoutMs} ms.`, { code: 'TIMEOUT' })), timeoutMs);
  });
  const read = async () => {
    const response = await request(query, variables);
    if (response && typeof response.ok === 'boolean' && !response.ok) {
      throw new TeamworkGraphError(`Teamwork Graph returned HTTP ${response.status}.`, { status: response.status });
    }
    const body = typeof response?.json === 'function' ? await response.json() : response;
    const errors = Array.isArray(body?.errors) ? body.errors : [];
    const data = body?.data;
    const nothing = !data || Object.values(data).every((value) => value === null || value === undefined);
    if (errors.length && nothing) {
      const first = errors[0] ?? {};
      const code = first.extensions?.errorType ?? first.extensions?.code ?? first.extensions?.classification;
      throw new TeamworkGraphError(first.message ?? 'Teamwork Graph returned an error.', { code });
    }
    return withErrors ? { data: data ?? {}, errors } : data ?? {};
  };
  try {
    // The full response (including a slow body) must fit the source deadline.
    return await Promise.race([read(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Nodes of a curated-query connection, keeping only the typenames asked for. */
export function connectionNodes(connection, typenames) {
  const wanted = typenames ? new Set(typenames) : null;
  return (connection?.edges ?? [])
    .map((edge) => edge?.node)
    .filter((node) => node && (!wanted || wanted.has(node.__typename)));
}

/** Objects in a `customQuery` result. Each column value is a single node or a list node; both carry `data`. */
export function customQueryObjects(connection) {
  const objects = [];
  for (const edge of connection?.edges ?? []) {
    for (const column of edge?.node?.columns ?? []) {
      const value = column?.value;
      if (!value) continue;
      if (value.__typename === 'CypherQueryResultListNode') {
        for (const item of value.nodes ?? []) if (item?.data) objects.push(item.data);
      } else if (value.data) {
        objects.push(value.data);
      }
    }
  }
  return objects;
}

/** Text of a plain string or an Atlassian Document Format tree (comment bodies may arrive as either). */
export function plainText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('{') && trimmed.includes('"type"')) {
      try { return plainText(JSON.parse(trimmed)); } catch { return value; }
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(plainText).join(' ');
  if (typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (value.content !== undefined) return plainText(value.content);
    return '';
  }
  return String(value);
}

const clean = (value, max = MAX_ITEM_CHARS) => {
  const text = plainText(value).replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

// What ActPath wrote itself is not evidence. Its result comment repeats the last verdict, and its plan items, incident
// reports and draft pages describe the Act, not the system: read back, they kept a verdict after the text had changed
// and turned a general-purpose model into a high-risk system.
const isOwnComment = ({ content }) => /^\s*EU AI Act check \(ActPath\):/.test(plainText(content));
const isOwnWorkItem = ({ summary, description }) => {
  const mark = /^AI Act: .+\((?:Articles?|Annex) /.test(summary ?? '') ? /of Regulation \(EU\) 2024\/1689|From the ActPath check of /
    : /^Serious incident report: /.test(summary ?? '') ? /Article 73/ : null;
  if (!mark) return false;
  const text = plainText(description);
  return !text.trim() || mark.test(text);
};
const isOwnPage = ({ title }) => /^AI Act (?:dossier|FRIA|registration): /.test(title ?? '');

// Jira's own answer goes through the same two functions (see jira-fallback.js), so both read the same way.
const workItems = (nodes) => nodes.filter((n) => !isOwnWorkItem(n)).map((n) => ({
  ref: n.key ?? n.id,
  url: n.webUrl ?? null,
  text: [n.summary, n.description].map((p) => clean(p)).filter(Boolean).join(' — '),
}));
const comments = (nodes) => nodes.filter((n) => !isOwnComment(n)).map((n) => ({ ref: n.id, url: null, text: clean(n.content) }));

/**
 * The sources ActPath reads. Each runs on its own, so a missing scope, a Preview schema change or an empty
 * result in one source never stops the others or the classification itself.
 */
export function contextSources(queryKeys = {}) {
  const sources = [
    {
      id: 'relatedWorkItems',
      label: 'Related work items',
      query: WORK_ITEM_HIERARCHY,
      field: 'jiraWorkItemHierarchy',
      variables: (ari) => ({ id: ari, first: PAGE_SIZE }),
      items: workItems,
      read: (data) => workItems(connectionNodes(data.jiraWorkItemHierarchy, ['JiraWorkItem'])),
    },
    {
      id: 'comments',
      label: 'Comments',
      query: WORK_ITEM_COMMENTS,
      field: 'jiraWorkItemComments',
      variables: (ari) => ({ id: ari, since: COMMENT_WINDOW, first: PAGE_SIZE }),
      items: comments,
      read: (data) => comments(connectionNodes(data.jiraWorkItemComments, ['JiraWorkItemComment'])),
    },
    {
      id: 'goals',
      label: 'Goals',
      query: WORK_ITEM_GOALS,
      field: 'jiraWorkItemGoals',
      variables: (ari) => ({ id: ari, first: PAGE_SIZE }),
      read: (data) => connectionNodes(data.jiraWorkItemGoals, ['AtlassianGoal']).map((n) => ({
        ref: n.name ?? n.id,
        url: n.url ?? null,
        text: [n.name, n.description].map((p) => clean(p)).filter(Boolean).join(' — '),
      })),
    },
    {
      id: 'pullRequests',
      label: 'Linked pull requests',
      query: WORK_ITEM_DEV_ARTIFACTS,
      field: 'jiraWorkItemDevelopmentArtifacts',
      variables: (ari) => ({ id: ari, first: PAGE_SIZE }),
      read: (data) => connectionNodes(data.jiraWorkItemDevelopmentArtifacts, ['ExternalPullRequest']).map((n) => ({
        ref: n.title ?? n.id,
        url: n.url ?? null,
        text: [n.title, n.description].map((p) => clean(p)).filter(Boolean).join(' — '),
      })),
    },
  ];
  for (const persisted of PERSISTED_QUERIES) {
    const queryKey = queryKeys[persisted.id];
    if (!queryKey) continue;
    sources.push({
      id: persisted.id,
      label: 'Linked Confluence pages',
      query: CUSTOM_QUERY,
      field: 'customQuery',
      variables: (ari) => ({ queryKey, queryParams: { workItemAri: ari }, first: PAGE_SIZE }),
      read: (data) => customQueryObjects(data.customQuery)
        .filter((o) => o.__typename === 'ConfluencePage' && !isOwnPage(o))
        .map((o) => ({ ref: o.title ?? o.id, url: o.webUrl ?? null, text: clean(o.title) })),
    });
  }
  return sources;
}

const compareItems = (a, b) => {
  const left = JSON.stringify([a.ref, a.text, a.url]);
  const right = JSON.stringify([b.ref, b.text, b.url]);
  return left < right ? -1 : left > right ? 1 : 0;
};

/**
 * Read every source for one work item.
 * Returns { ari, sources: [{ id, label, status: 'ok' | 'empty' | 'partial' | 'error', items, error?, via? }] }.
 * `status: 'empty'` is also what a missing or ungranted scope looks like, so the panel says "nothing found or not
 * shared with ActPath" rather than "nothing exists".
 *
 * `fallback` ({ [source id]: async () => nodes }, see jira-fallback.js) is asked when the graph returned nothing for
 * a source, or not the work item's own parent. What it adds is marked `via: 'jira'`.
 */
export async function gatherWorkItemContext({ request, ari, queryKeys = {}, fallback = {}, skipRefs = [], firstRefs = [], deadlineMs = CONTEXT_DEADLINE_MS, timeoutMs = QUERY_TIMEOUT_MS, now = Date.now }) {
  if (typeof request !== 'function') throw new TeamworkGraphError('No Teamwork Graph request function was given.');
  const skip = new Set(skipRefs.filter(Boolean));
  const first = new Set(firstRefs.filter(Boolean));
  const end = now() + deadlineMs;
  const query = async (source) => {
    try {
      return await runQuery(request, source.query, source.variables(ari), { timeoutMs: Math.min(timeoutMs, end - now()), withErrors: true });
    } catch (error) {
      const left = end - now();
      if (!transient(error) || left < MIN_RETRY_MS) throw error;
      return runQuery(request, source.query, source.variables(ari), { timeoutMs: Math.min(timeoutMs, left), withErrors: true });
    }
  };
  // GraphQL edge order is not a classification input; sort before applying the per-source text cap. The parent
  // goes first: it usually says what the system is for, and six linked chores must not push it past the cap.
  const arrange = (items) => items.filter((item) => item.text && !skip.has(item.ref))
    .sort((a, b) => first.has(b.ref) - first.has(a.ref) || compareItems(a, b));
  const read = async (source) => {
    try {
      const { data, errors } = await query(source);
      if (data[source.field] == null) throw new TeamworkGraphError(`Teamwork Graph did not return ${source.label}.`);
      const items = arrange(source.read(data));
      const status = errors.length ? 'partial' : items.length ? 'ok' : 'empty';
      return { id: source.id, label: source.label, status, items, ...(errors.length ? { error: errors.map((e) => e.message).join('; ') } : {}) };
    } catch (error) {
      return { id: source.id, label: source.label, status: 'error', items: [], error: String(error?.message ?? error) };
    }
  };
  /** Add what Jira has and the graph did not return: everything for a source without items, else only the parent. */
  const complete = async (source, result) => {
    const known = new Set(result.items.map(({ ref }) => ref));
    const noParent = source.id === 'relatedWorkItems' && [...first].some((ref) => !known.has(ref));
    if (!fallback[source.id] || (known.size && !noParent)) return result;
    const nodes = await fallback[source.id]().catch(() => []);
    const added = source.items(nodes).filter((item) => !known.size || (first.has(item.ref) && !known.has(item.ref)))
      .map((item) => ({ ...item, via: 'jira' }));
    const items = arrange([...result.items, ...added]);
    if (items.length === known.size) return result;
    return { ...result, items, ...(known.size ? {} : { status: 'ok', via: 'jira' }) };
  };
  const results = await Promise.all(contextSources(queryKeys).map(async (source) => complete(source, await read(source))));
  return { ari, sources: results };
}

/**
 * Description text for ActPath: the work item's own text first, then a clearly marked block of graph context,
 * capped so the total stays inside ActPath's limit. Returns { description, used } where `used` lists what
 * actually went in, with each item's reference and link in the order of the lines, for the panel's "Context used"
 * line, its comparison with and without each item, and the agent's answer. `via: 'jira'` marks a source of which at
 * least one item was read from Jira because the graph did not have it yet.
 */
export function describeWithContext(baseText, context, { maxChars = MAX_CONTEXT_CHARS, perSource = MAX_ITEMS_PER_SOURCE } = {}) {
  const base = String(baseText ?? '').trim();
  const header = 'Context from Teamwork Graph (linked work, comments, goals and documents):';
  const used = [];
  const lines = [];
  // Whatever ActPath would cut off is not "used", so the budget is what is left after the work item's own text.
  let budget = Math.min(maxChars, ACTPATH_MAX_CHARS - base.length - header.length - 3);
  for (const source of context?.sources ?? []) {
    if (source.status !== 'ok' && source.status !== 'partial') continue;
    let count = 0;
    for (const item of source.items.slice(0, perSource)) {
      const line = `- ${source.label}: ${item.text}`;
      if (line.length + 1 > budget) break;
      lines.push(line);
      budget -= line.length + 1;
      count += 1;
    }
    const taken = source.items.slice(0, count);
    if (count) {
      used.push({
        id: source.id, label: source.label, count, refs: taken.map((i) => i.ref), urls: taken.map((i) => i.url ?? null),
        ...(taken.some((i) => i.via === 'jira') ? { via: 'jira' } : {}),
      });
    }
  }
  if (!lines.length) return { description: base, used };
  const block = [header, ...lines].join('\n');
  return { description: base ? `${base}\n\n${block}` : block, used };
}

/**
 * One-line human summary, e.g. "Used 3 comments, 1 related work item and 1 linked Confluence page from Teamwork Graph."
 * With the sources, a failed read is said too: "nothing found" and "could not be read" are different answers. So is
 * what came from Jira instead of the graph, and why.
 */
export function summariseUsed(used, sources = []) {
  const failed = sources.filter((source) => source.status === 'error').map((source) => source.label.toLowerCase());
  if (failed.length && failed.length === sources.length) return 'Teamwork Graph could not be read, so only the work item itself was screened.';
  const missing = failed.length ? ` Could not be read: ${failed.join(', ')}.` : '';
  if (!used?.length) return `No extra context was found in Teamwork Graph for this work item.${missing}`;
  const nouns = {
    relatedWorkItems: ['related work item', 'related work items'],
    comments: ['comment', 'comments'],
    goals: ['goal', 'goals'],
    pullRequests: ['linked pull request', 'linked pull requests'],
    linkedConfluencePages: ['linked Confluence page', 'linked Confluence pages'],
  };
  const list = (counts) => {
    const parts = counts.map(([u, count]) => {
      const [one, many] = nouns[u.id] ?? [u.label.toLowerCase(), u.label.toLowerCase()];
      return `${count} ${count === 1 ? one : many}`;
    });
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  };
  const fromJira = (u) => (sources.find(({ id }) => id === u.id)?.items ?? []).filter((item) => item.via === 'jira' && u.refs.includes(item.ref)).length;
  const jira = used.map((u) => [u, fromJira(u)]).filter(([, count]) => count);
  const graph = used.map((u) => [u, u.count - fromJira(u)]).filter(([, count]) => count);
  if (!jira.length) return `Used ${list(graph)} from Teamwork Graph.${missing}`;
  const outage = jira.some(([u]) => sources.some(({ id, error, via }) => id === u.id && via && error));
  const why = outage ? ', because Teamwork Graph could not be read.' : '. Teamwork Graph can take a while to show new work.';
  return `Used ${graph.length ? `${list(graph)} from Teamwork Graph, and ` : ''}${list(jira)} from Jira${why}${missing}`;
}
