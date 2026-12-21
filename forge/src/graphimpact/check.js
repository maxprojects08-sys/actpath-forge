// Runs the comparison behind "What the Teamwork Graph changed": the same rules on the same work item, alone, with all
// its linked work, without each linked item, and with only that item. The caller passes `check(text, extra)`, which
// classifies one text with the answers the person gave and throws when it fails.
import { effectOf, firstDifference, outcomeOf, storyOf } from './compare.js';
import { newWords, textWith } from './items.js';

/** Linked items tested one by one, two checks each. The others are tested together, as one group. */
const MAX_ONE_BY_ONE = 5;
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
 * Which linked items to test one by one: those with words the rules matched and the work item itself lacks, the words
 * behind a provision first. The rules act on such words, so the other items are tested together. When no item has any
 * (the rules can also match by meaning), all are candidates.
 */
export function splitItems(items, base, all, max = MAX_ONE_BY_ONE) {
  const weigh = (item) => newWords(item, base, [all]).reduce((sum, word) => sum + (word.provision ? 3 : 1), 0);
  const weights = new Map(items.map((item) => [item, weigh(item)]));
  const matched = items.filter((item) => weights.get(item));
  const single = (matched.length ? matched : [...items]).sort((a, b) => weights.get(b) - weights.get(a)).slice(0, max);
  return { single: items.filter((item) => single.includes(item)), rest: items.filter((item) => !single.includes(item)) };
}

/**
 * Which linked items made the difference between `alone` and `all`. Each text is checked once, however many tests use it.
 * `complete` says that the causes reach the outcome without the other linked items, so those had no part in it.
 * @param {{ base: string, items: any[], alone: any, all: any, change: string, check: (text: string, extra?: { role: string }) => Promise<any>,
 *   timeLimitMs?: number }} input
 */
export async function findCauses({ base, items, alone, all, change, check, timeLimitMs = TIME_LIMIT_MS }) {
  const only = (group) => textWith(base, group);
  const without = (group) => textWith(base, items.filter((item) => !group.includes(item)));
  const answers = new Map([[base, alone], [textWith(base, items), all]]);
  const outcome = (text) => outcomeOf(answers.get(text));
  const effect = (group) => effectOf({ alone: outcome(base), all: outcomeOf(all), without: outcome(without(group)), only: outcome(only(group)) });
  const ask = (texts) => [...new Set(texts)].filter((text) => !answers.has(text)).map((text) => async () => { answers.set(text, await check(text)); });
  const test = (groups) => ask(groups.flatMap((group) => [only(group), without(group)]));

  let isLate = false;
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => { isLate = true; resolve(); }, timeLimitMs); });
  /** Run checks a few at a time until the time is up. One without an answer leaves its item "not checked". */
  const run = async (jobs) => {
    const worker = async () => {
      while (jobs.length && !isLate) try { await jobs.shift()(); } catch { /* no answer */ }
    };
    await Promise.race([Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, worker)), late]);
  };

  // When the work item alone only leaves the role open, it is also checked with the role its linked work gives. That
  // tells apart linked work that answered a question from linked work that changed the verdict itself.
  const role = alone.question?.id === 'role' ? all.system?.role : null;
  let answered = null;
  let { single, rest } = splitItems(items, base, all);
  await run([...(role ? [async () => { answered = await check(base, { role }); }] : []), ...test([...single.map((item) => [item]), rest])]);
  // One item is no group, and when something in a small group matters after all, each item in it is tested too.
  if (rest.length === 1 || (effect(rest) && items.length <= MAX_ONE_BY_ONE)) {
    [single, rest] = [items, []];
    await run(test(items.map((item) => [item])));
  }

  const groups = [...single.map((item) => [item]), ...(rest.length ? [rest] : [])];
  const effects = groups.map(effect);
  const isCause = (index) => effects[index]?.level === change;
  let complete = effects.some((found, index) => isCause(index) && found.enough);
  if (!complete) {
    // No cause is enough by itself. Are they together, or do the other items play a part?
    const causes = groups.filter((group, index) => isCause(index)).flat();
    const text = only(items.filter((item) => causes.includes(item)));
    await run(ask([text]));
    complete = outcome(text)?.[change] === outcomeOf(all)[change];
  }
  clearTimeout(timer);

  return {
    answered: answered?.status === 'classified' ? answered : null,
    story: storyOf(change, effects, complete),
    complete,
    items: single.map((item, index) => ({
      ...item, effect: effects[index], without: answers.get(without([item])) ?? null, words: newWords(item, base, [all, answers.get(only([item]))]),
    })),
    rest: rest.length ? { items: rest, effect: effects.at(-1) } : null,
    checks: answers.size + (answered ? 1 : 0),
  };
}
