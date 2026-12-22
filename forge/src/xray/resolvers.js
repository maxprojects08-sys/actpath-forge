// UI resolvers of "X-ray my backlog". Helpers are described in ../features/resolvers.js.
// Three calls, so the person sees progress and no call gets near Forge's 25 seconds: xrayStart searches, xrayCheck runs
// the law on a handful of work items, xraySave writes the results the person asked for.
import { ActPathError } from '../actpath.js';
import { readSavedResult, saveResult } from '../jira.js';
import { classifyForPlan } from '../plan.js';
import { checkWorkItem } from './check.js';
import { oneWriter } from './oneWriter.js';
import { cleanKeys, countWorkItems, findCandidates, readWorkItems } from './search.js';

const CHECKS_PER_CALL = 12;
const SAVES_PER_CALL = 6;
const AT_ONCE = 6;
// Saving writes three times per work item, so it is kinder to Jira to do few at a time.
const SAVES_AT_ONCE = 3;
const CHECK_BUDGET_MS = 20000;

/** Run `work` over `list`, at most `width` at once, keeping the order of the list. */
export async function inParallel(list, width, work) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, list.length) }, async () => {
    while (next < list.length) { const at = next; next += 1; out[at] = await work(list[at]); }
  }));
  return out;
}

/** One slow answer must not cost the others: Forge would stop the whole call. */
function within(ms, promise) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new ActPathError('The check took too long.', 504, 'api_timeout')), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver @param {any} helpers */
export function defineXrayResolvers(resolver, { classify, buildRequest, readIssue, panelIssueText, refusePlanItem, panelFailure }) {
  resolver.define('xrayStart', async ({ payload }) => {
    try {
      const nextPageToken = payload?.nextPageToken ?? null;
      const [total, found] = await Promise.all([nextPageToken ? null : countWorkItems(), findCandidates({ nextPageToken })]);
      return { ok: true, total, ...found };
    } catch (error) { return panelFailure(error); }
  });

  resolver.define('xrayCheck', async ({ payload }) => {
    const startedAt = Date.now();
    try {
      const keys = cleanKeys(payload?.keys, CHECKS_PER_CALL);
      if (!keys.length) throw new ActPathError('There is no work item to check.', 400);
      // An answer belongs to one work item, so facts only count when one is asked for.
      const facts = keys.length === 1 && payload?.facts && typeof payload.facts === 'object' ? payload.facts : {};
      const items = await readWorkItems(keys);
      const results = await inParallel(keys, AT_ONCE, async (key) => {
        const item = items.get(key);
        if (!item) return { key, outcome: 'unreadable' };
        if (item.own || item.checked) return { key, outcome: 'skipped' };
        try {
          return { key, ...await within(CHECK_BUDGET_MS - (Date.now() - startedAt), checkWorkItem(item, { classify, buildRequest }, facts)) };
        } catch (error) {
          // Too many checks in a short time: the browser waits a moment and asks for this one again.
          if (error?.status === 429) return { key, outcome: 'busy' };
          const { error: reason, code } = panelFailure(error);
          return { key, outcome: 'failed', reason, code };
        }
      });
      return { ok: true, results };
    } catch (error) { return panelFailure(error); }
  });

  /** Save one finding like the panel does: read again with its linked work, check again, and only then write as the user. */
  async function saveOne({ key, facts, expected }, context) {
    try {
      const issue = await readIssue(key);
      refusePlanItem(issue);
      const outcome = await oneWriter(issue.id, async () => {
        if (await readSavedResult(key)) return { outcome: 'already' };
        const { description } = await panelIssueText(issue, context, {});
        const request = buildRequest({ description, answers: facts });
        const result = await classifyForPlan(classify, request);
        if (result.status !== 'classified') return { outcome: 'open', reason: result.question?.question ?? null };
        // The person agreed to one verdict. If the text changed since, or linked work changes it, they see the new one first.
        if (result.verdict?.label !== expected) return { outcome: 'changed', label: result.verdict?.label ?? null };
        await saveResult(issue, result, request, { savedBy: context?.accountId ?? null });
        return { outcome: 'saved' };
      });
      return { key, ...(outcome ?? { outcome: 'failed', reason: 'Somebody else is adding it right now. Reload the page to see the result.' }) };
    } catch (error) {
      const { error: reason } = panelFailure(error, 'save');
      // The result is written before the label and the comment: say so when only those two failed.
      const kept = await readSavedResult(key).catch(() => null);
      return { key, outcome: kept ? 'saved' : 'failed', reason };
    }
  }

  resolver.define('xraySave', async ({ payload, context }) => {
    try {
      const wanted = new Map((Array.isArray(payload?.items) ? payload.items : []).map((item) => [String(item?.key ?? '').toUpperCase(), item]));
      const keys = cleanKeys([...wanted.keys()], SAVES_PER_CALL);
      if (!keys.length) throw new ActPathError('Choose the work items to add to the register.', 400);
      const results = await inParallel(keys, SAVES_AT_ONCE, (key) => {
        const { facts, expected } = wanted.get(key);
        return saveOne({ key, facts, expected }, context);
      });
      return { ok: true, results };
    } catch (error) { return panelFailure(error, 'save'); }
  });
}
