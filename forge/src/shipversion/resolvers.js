// UI resolvers of "Find a version you can ship". Helpers are described in ../features/resolvers.js.
// Nothing that comes from the browser is trusted: the item is read again as the current user, the verdict is computed
// again, and a version is only ever named by its id, never by its text.
import { createHash } from 'node:crypto';
import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { ActPathError } from '../actpath.js';
import { asUserJira } from '../jira.js';
import { classifyForPlan } from '../plan.js';
import { versionCommentAdf } from './comment.js';
import { findVersions } from './search.js';

/** Forge stops a function after 25 seconds. Whatever is not checked by then is reported as unchecked. */
const SEARCH_ENDS_MS = 20000;
const LOCK_MINUTES = 10;

const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
/** What the person saw: if the item or its linked work changed since, this no longer matches. */
const seen = (before, version) => digest(before.verdict?.label, before.duty_count, version.id, version.text, version.result.verdict?.label, version.result.duty_count).slice(0, 32);

function within(work, ms) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new ActPathError('The checks took too long. Try again: the ones that finished are remembered.', 504, 'api_timeout')), Math.max(ms, 0)); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver */
export function defineShipVersionResolvers(resolver, { classify, buildRequest, userInputs, readIssue, readPage, panelIssueText, refusePlanItem, panelFailure }) {
  /** The text the panel's verdict was read from, read again as the current user, and what can be shipped instead. */
  async function search({ payload, context }, only) {
    const ends = Date.now() + SEARCH_ENDS_MS;
    const key = context?.extension?.issue?.key;
    const pageId = context?.extension?.content?.id;
    if (!key && !pageId) throw new ActPathError('Open a work item or page to look for a version.', 400);
    let item;
    let description;
    let snapshot;
    if (key) {
      item = await readIssue(key);
      refusePlanItem(item);
      // The linked work the panel used is kept for ten minutes. After that it is read again, and `snapshot` says so.
      const enriched = await panelIssueText(item, context, payload).catch((error) => {
        if (error?.code !== 'context_expired') throw error;
        return panelIssueText(item, context, { ...payload, graphSnapshot: undefined });
      });
      ({ description, graphSnapshot: snapshot } = enriched);
    } else {
      item = await readPage(pageId);
      description = item.text;
    }
    const request = buildRequest({ ...userInputs(payload), description });
    const first = await classify(request);
    // The usual answer lists twelve duties. A builder of a high-risk system has more, and all of them may go.
    const before = (first.duty_count ?? 0) > (first.duties ?? []).length ? await classifyForPlan(classify, request) : first;
    const title = item.summary ?? item.title;
    const found = await findVersions({
      title, description: request.description, result: before, request, only,
      budgetMs: ends - Date.now(), run: (one) => within(classify(one), ends - Date.now()),
    });
    return { item, before, found, snapshot };
  }

  resolver.define('shipVersions', async (req) => {
    try {
      const { before, found, snapshot } = await search(req);
      return {
        ok: true, ...found, ...(snapshot ? { snapshot } : {}),
        before: { status: before.status, verdict: { label: before.verdict?.label, plain_label: before.verdict?.plain_label }, duty_count: before.duty_count ?? 0, system: { role: before.system?.role ?? null } },
        versions: found.versions.map(({ request: _request, ...version }) => ({ ...version, seen: seen(before, version) })),
      };
    } catch (error) { return panelFailure(error); }
  });

  resolver.define('shipVersionSave', async (req) => {
    try {
      const { payload, context } = req;
      const key = context?.extension?.issue?.key;
      if (!key) throw new ActPathError('Open a work item to add a version to it.', 400);
      const id = String(payload?.id || 'none');
      const { item, before, found } = await search(req, id);
      const version = found.versions.find((one) => one.id === id);
      if (!version || seen(before, version) !== payload?.seen) throw new ActPathError('The work item or its linked work has changed since these versions were made. Look for versions again, then add one.', 409, 'ship_changed');
      return { ok: true, ...await comment(item, versionCommentAdf({ before, main: found.main, version, linked: found.linked }), version) };
    } catch (error) { return panelFailure(error, 'save'); }
  });
}

/** One comment per version and wording: a second click within ten minutes gets the first comment back. */
async function comment(issue, body, version) {
  const lock = `ship-version:${digest(issue.id, version.id, version.text)}`;
  const earlier = await kvs.get(lock);
  if (earlier?.commentId && earlier.until > Date.now()) return { commentId: earlier.commentId, issueKey: issue.key, already: true };
  if (earlier && earlier.until <= Date.now()) await kvs.delete(lock);
  const until = Date.now() + LOCK_MINUTES * 60_000;
  const ttl = { value: LOCK_MINUTES, unit: /** @type {const} */ ('MINUTES') };
  try { await kvs.set(lock, { until }, { keyPolicy: 'FAIL_IF_EXISTS', ttl }); } catch {
    throw new ActPathError('This version is already being added. Look at the comments of the work item before you try again.', 409, 'ship_adding');
  }
  let response;
  try {
    response = await asUserJira(route`/rest/api/3/issue/${issue.key}/comment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ body }),
    });
  } catch (error) {
    // The user has not allowed the app yet: nothing was sent, so the next click may try again.
    if (error?.name === 'NEEDS_AUTHENTICATION_ERR') { await kvs.delete(lock); throw error; }
    throw new ActPathError('Jira did not answer, so the comment may or may not be there. Look at the comments of the work item before you try again.', 503, 'ship_unsure');
  }
  if (!response.ok) {
    if (response.status >= 500) throw new ActPathError('Jira did not confirm the comment. Look at the comments of the work item before you try again.', 503, 'ship_unsure');
    await kvs.delete(lock);
    throw new ActPathError([401, 403, 404].includes(response.status)
      ? `You do not have permission to comment on ${issue.key}. Nothing was added.`
      : `Jira refused the comment on ${issue.key}. Nothing was added.`, response.status, [401, 403, 404].includes(response.status) ? 'forbidden' : 'ship_refused');
  }
  const commentId = (await response.json().catch(() => null))?.id ?? null;
  // A failed write here only means that the lock runs out without the comment's number.
  await kvs.set(lock, { until, commentId }, { ttl }).catch(() => {});
  return { commentId, issueKey: issue.key, already: false };
}
