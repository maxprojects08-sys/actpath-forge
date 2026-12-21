// Runs the comparison behind "What the Teamwork Graph changed": the same rules on the same work item, alone, with all
// its linked work, without each linked item, and with only that item. The caller passes `check(text, extra)`, which
// classifies one text with the answers the person gave and throws when it fails.
import { effectOf, firstDifference, outcomeOf, storyOf } from './compare.js';
import { newWords, textWith } from './items.js';

/** Linked items tested one by one. Each needs two checks; with more items than this, the rest is tested as one group. */
export const MAX_ONE_BY_ONE = 6;
/** Checks running at the same time. */
export const AT_ONCE = 6;
/** The item tests get this long. What has no answer by then is reported as not checked; the two sides always show. */
export const TIME_LIMIT_MS = 8000;

/**
 * The work item alone and with all its linked work. Both answers are needed, so a failure of either one is thrown.
 * `change` is the first level at which they differ (see compare.js), or null when the linked work changed nothing.
 */
export async function compareSides({ base, items, check }) {
  const [alone, all] = await Promise.all([check(base), check(textWith(base, items))]);
  return { alone, all, change: firstDifference(outcomeOf(alone), outcomeOf(all)) };
}

/**
 * Which linked items to test one by one: all of them when they are few, otherwise those with words the rules matched
 * and the work item itself lacks. The others are tested together, as one group.
 */
export function splitItems(items, base, all, max = MAX_ONE_BY_ONE) {
  if (items.length <= max) return { single: items, rest: [] };
  const weight = (item) => newWords(item, base, [all]).reduce((sum, word) => sum + (word.provision ? 3 : 1), 0);
  const ranked = items.map((item, index) => ({ item, index, weight: weight(item) })).sort((a, b) => b.weight - a.weight || a.index - b.index);
  const chosen = new Set(ranked.slice(0, max - 1).map(({ item }) => item));
  return { single: items.filter((item) => chosen.has(item)), rest: items.filter((item) => !chosen.has(item)) };
}

/**
 * Which linked items made the difference between `alone` and `all`. Texts that several tests share are checked once.
 * @param {{ base: string, items: any[], alone: any, all: any, change: string, check: (text: string, extra?: { role: string }) => Promise<any>,
 *   timeLimitMs?: number }} input
 */
export async function findCauses({ base, items, alone, all, change, check, timeLimitMs = TIME_LIMIT_MS }) {
  const { single, rest } = splitItems(items, base, all);
  const groups = [...single.map((item) => [item]), ...(rest.length ? [rest] : [])];
  const only = (group) => textWith(base, group);
  const without = (group) => textWith(base, items.filter((item) => !group.includes(item)));
  const answers = new Map([[base, alone], [textWith(base, items), all]]);

  // When the work item alone only leaves the role open, it is also checked with the role its linked work gives. That
  // tells apart linked work that answered a question from linked work that changed the verdict itself.
  const role = alone.question?.id === 'role' ? all.system?.role : null;
  let answered = null;
  const jobs = [...new Set(groups.flatMap((group) => [only(group), without(group)]))].filter((text) => !answers.has(text))
    .map((text) => async () => { answers.set(text, await check(text)); });
  if (role) jobs.unshift(async () => { answered = await check(base, { role }); });

  let done = 2;
  let timer;
  let isLate = false;
  const late = new Promise((resolve) => { timer = setTimeout(() => { isLate = true; resolve(); }, timeLimitMs); });
  const worker = async () => {
    while (jobs.length && !isLate) {
      // One failed check leaves one item "not checked"; the comparison itself stands.
      try { await jobs.shift()(); done += 1; } catch { /* reported as not checked */ }
    }
  };
  await Promise.race([Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, worker)), late]);
  clearTimeout(timer);

  const known = (text) => outcomeOf(answers.get(text));
  const effects = groups.map((group) => effectOf({ alone: known(base), all: outcomeOf(all), without: known(without(group)), only: known(only(group)) }));
  return {
    answered: answered?.status === 'classified' ? answered : null,
    story: storyOf(change, effects),
    items: single.map((item, index) => ({
      ...item, effect: effects[index], without: answers.get(without([item])) ?? null, words: newWords(item, base, [all, answers.get(only([item]))]),
    })),
    rest: rest.length ? { count: rest.length, effect: effects.at(-1) } : null,
    checks: done,
  };
}
