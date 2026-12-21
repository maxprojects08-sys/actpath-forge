// UI resolver of "What the Teamwork Graph changed". Helpers are described in ../features/resolvers.js.
import { ActPathError } from '../actpath.js';
import { mentionsAiSystem, saysNoAi } from '../screening.js';
import { compareSides, findCauses, TIME_LIMIT_MS } from './check.js';
import { firstDifference, NO_AI, outcomeOf } from './compare.js';
import { linkedItems } from './items.js';
import { forScreen, nodeOf, workItemTypes } from './nodes.js';

/** Forge stops a resolver after 25 seconds. The item tests share what the two sides leave of this. */
const TOTAL_MS = 18000;

/** What the panel asks first of every text (screenForPanel in ../index.js): does it describe an AI system at all? */
const describesAi = (text) => mentionsAiSystem(text) && !saysNoAi(text);

/**
 * @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver
 * @param {any} helpers
 */
export function defineGraphImpactResolvers(resolver, { classify, buildRequest, userInputs, readIssue, panelIssueText, refusePlanItem, panelFailure }) {
  resolver.define('graphImpact', async ({ payload, context }) => {
    const started = Date.now();
    try {
      const key = context?.extension?.issue?.key;
      if (!key) throw new ActPathError('Open a work item to compare it with its linked work.', 400);
      // The comparison explains the verdict on screen, so it uses the text that verdict was read from (the snapshot),
      // and never reads the graph again.
      if (!payload?.graphSnapshot) throw new ActPathError('Check this work item again to compare it with its linked work.', 409, 'context_expired');
      const issue = await readIssue(key);
      refusePlanItem(issue);
      const { description, graphContext } = await panelIssueText(issue, context, payload);
      const linked = linkedItems(issue.text, description, graphContext?.used);
      if (!linked) throw new ActPathError('The linked work of this check could not be read item by item.', 409, 'context_expired');

      // Each text gets the answer the panel would give it. The panel stops at a text without AI unless the person chose
      // "Check anyway", and there is a verdict on a full text like that only if they did.
      const isForced = !describesAi(description);
      const inputs = userInputs(payload);
      const check = async (text, extra) => (isForced || describesAi(text) ? classify(buildRequest({ ...inputs, ...extra, description: text })) : NO_AI);
      const sides = await compareSides({ ...linked, check });
      const reply = { ok: true, issueKey: key, linked: linked.items.length, alone: forScreen(sides.alone), all: forScreen(sides.all), change: sides.change };
      if (!sides.change) return { ...reply, story: 'same', items: [], checks: 2 };

      const keys = linked.items.filter(({ source }) => source === 'relatedWorkItems').map(({ ref }) => ref);
      const timeLimitMs = Math.max(0, Math.min(TIME_LIMIT_MS, started + TOTAL_MS - Date.now()));
      const [causes, types] = await Promise.all([findCauses({ ...linked, ...sides, check, timeLimitMs }), workItemTypes(keys)]);
      const isRoleOpen = sides.alone.status === NO_AI.status || sides.alone.question?.id === 'role';
      const about = { issue, types, all: sides.all, isRoleOpen, complete: causes.complete };
      const role = sides.all.system?.role;
      return {
        ...reply,
        // The work item alone, once its role question is answered as the linked work answers it, with that option's words.
        answered: causes.answered ? {
          ...forScreen(causes.answered),
          same: !firstDifference(outcomeOf(causes.answered), outcomeOf(sides.all)),
          option: sides.alone.question.options?.find(({ facts }) => facts?.role === role && Object.keys(facts).length === 1)?.label ?? null,
        } : null,
        story: causes.story,
        complete: causes.complete,
        items: causes.items.map((item) => nodeOf(item, about)),
        // The items tested as one group share one effect.
        rest: causes.rest && { effect: causes.rest.effect, items: causes.rest.items.map((item) => nodeOf(item, about)) },
        checks: causes.checks,
      };
    } catch (error) { return panelFailure(error); }
  });
}
