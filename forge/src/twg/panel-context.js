// A short-lived, per-user snapshot of the exact linked text shown in an issue check.
// Never accept linked text or source summaries from the browser; it only holds an opaque token.
import { randomUUID, createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { ActPathError } from '../actpath.js';
import { issueTextWithGraph } from './index.js';

export const SNAPSHOT_TTL_MINUTES = 10;
const prefix = 'twg-panel-v1:';
const tokenPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const issueHash = (issue) => createHash('sha256').update(JSON.stringify([issue.id, issue.key, issue.text, issue.parentKey])).digest('hex');
const owner = (context) => context?.accountId && context?.cloudId ? [context.accountId, context.cloudId] : null;
const expired = () => new ActPathError('The linked context has expired or the work item changed. Check again to read the current context.', 409, 'context_expired');

/**
 * Resolve the panel context, after the caller has re-read the work item as the current user.
 * Only explicit fresh checks may replace the context; an invalid token is never silently replaced.
 */
export async function panelIssueText(issue, context, payload, { store = kvs, gather = issueTextWithGraph, now = Date.now } = {}) {
  const who = owner(context);
  const token = payload?.graphSnapshot;
  if (token !== undefined && token !== null) {
    if (!who || typeof token !== 'string' || !tokenPattern.test(token)) throw expired();
    let entry;
    try { entry = await store.get(prefix + token); } catch { throw expired(); }
    if (!entry || entry.expires <= now() || JSON.stringify(entry.owner) !== JSON.stringify(who) || entry.issueHash !== issueHash(issue)) throw expired();
    return { ...entry.enriched, graphSnapshot: token };
  }
  const enriched = await gather(issue, context?.cloudId, context?.siteUrl, { panelOnly: true });
  // A real Jira panel has accountId and cloudId. Legacy/non-panel callers cannot mint a transferable snapshot.
  if (!who) return enriched;
  const graphSnapshot = randomUUID();
  try {
    await store.set(prefix + graphSnapshot, {
      owner: who, issueHash: issueHash(issue), expires: now() + SNAPSHOT_TTL_MINUTES * 60_000, enriched,
    }, { ttl: { value: SNAPSHOT_TTL_MINUTES, unit: 'MINUTES' } });
    return { ...enriched, graphSnapshot };
  } catch {
    // The graph read succeeded. Do not lose that evidence just because the
    // short-lived snapshot could not be written. Never return an unusable token.
    return enriched;
  }
}

/** The graph strip must render the context actually used, even when every query failed. */
export function graphForPanel(graphContext, graphSnapshot) {
  return {
    summary: graphContext.summary,
    used: graphContext.used.length,
    ...(graphSnapshot ? { snapshot: graphSnapshot } : {}),
    context: {
      status: graphContext.sources.length ? 'ok' : 'error',
      ...(graphContext.sources.length ? {} : { error: 'The linked sources could not be read.' }),
      summary: graphContext.summary,
      used: graphContext.used,
      sources: [
        ...graphContext.sources.map(({ id, label, status, via }) => ({ id, label, status, ...(via ? { via } : {}) })),
        ...(graphContext.sources.length && !graphContext.sources.some(({ id }) => id === 'linkedConfluencePages')
          ? [{ id: 'linkedConfluencePages', label: 'Linked Confluence pages', status: 'unconfigured' }] : []),
      ],
    },
  };
}
