// UI resolver of "What the Teamwork Graph changed". Helpers are described in ../features/resolvers.js.
import { ActPathError } from '../actpath.js';
import { compareSides, findCauses } from './check.js';
import { firstDifference, outcomeOf } from './compare.js';
import { linkedItems } from './items.js';
import { nodeOf, workItemTypes } from './nodes.js';

/**
 * @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver
 * @param {any} helpers
 */
export function defineGraphImpactResolvers(resolver, { classify, buildRequest, userInputs, readIssue, panelIssueText, refusePlanItem, panelFailure }) {
  resolver.define('graphImpact', async ({ payload, context }) => {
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

      const inputs = userInputs(payload);
      const check = (text, extra) => classify(buildRequest({ ...inputs, ...extra, description: text }));
      const sides = await compareSides({ ...linked, check });
      const reply = { ok: true, issueKey: key, alone: forScreen(sides.alone), all: forScreen(sides.all), change: sides.change };
      if (!sides.change) return { ...reply, story: 'same', items: [], checks: 2 };

      const keys = linked.items.filter(({ source }) => source === 'relatedWorkItems').map(({ ref }) => ref);
      const [causes, types] = await Promise.all([findCauses({ ...linked, ...sides, check }), workItemTypes(keys)]);
      const about = { issue, types, all: sides.all, question: sides.alone.question?.id ?? null };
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
        items: causes.items.map((item) => nodeOf(item, about)),
        rest: causes.rest,
        checks: causes.checks,
      };
    } catch (error) { return panelFailure(error); }
  });
}

/** The part of a result this screen needs, in the shape of a result, so verdictLine and displayLabel can read it. */
function forScreen({ status, verdict, duty_count, system, question }) {
  return {
    status,
    verdict: verdict ? { label: verdict.label, plain_label: verdict.plain_label } : null,
    duty_count: duty_count ?? 0,
    system: { role: system?.role ?? null, annex_iii_points: (system?.annex_iii_points ?? []).map(({ point_code, area }) => ({ point_code, area })) },
    question: question ? { id: question.id, question: question.question } : null,
  };
}
