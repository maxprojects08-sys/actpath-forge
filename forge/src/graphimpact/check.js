// Runs the comparison behind "What the Teamwork Graph changed": the same rules on the same work item, alone, with all
// its linked work, without each linked item, and with only that item. The caller passes `check(text, extra)`.
import { effectOf, firstDifference, outcomeOf, storyOf } from './compare.js';
import { newWords, quoteOf, textWith } from './items.js';

/** Linked items tested one by one. Each needs two checks; with more items than this, the rest is tested as one group. */
export const MAX_ONE_BY_ONE = 6;
/** Checks running at the same time. */
export const AT_ONCE = 6;
/** No new check starts after this long. Items that were not reached are reported as not checked. */
export const TIME_LIMIT_MS = 9000;

/** The part of a result the screen needs, in the shape of a result (so verdictLine and displayLabel read it). */
export function outcomeForScreen(result) {
  if (!result) return null;
  return {
    status: result.status,
    verdict: result.verdict ? { label: result.verdict.label, plain_label: result.verdict.plain_label } : null,
    duty_count: result.duty_count ?? 0,
    system: {
      role: result.system?.role ?? null,
      annex_iii_points: (result.system?.annex_iii_points ?? []).map(({ point_code, area }) => ({ point_code, area })),
    },
    question: result.question ? { id: result.question.id, question: result.question.question } : null,
  };
}

/**
 * Which linked items to test one by one: all of them when they are few, otherwise those that hold words the rules
 * matched and the work item itself lacks, in reading order. The others are tested together, as one group.
 */
export function splitItems(items, base, all, max = MAX_ONE_BY_ONE) {
  if (items.length <= max) return { single: items, rest: [] };
  const weight = (item) => newWords(item, base, [all]).reduce((sum, word) => sum + (word.provision ? 3 : 1), 0);
  const ranked = items.map((item, index) => ({ item, index, weight: weight(item) })).sort((a, b) => b.weight - a.weight || a.index - b.index);
  const chosen = new Set(ranked.slice(0, max - 1).map(({ item }) => item));
  return { single: items.filter((item) => chosen.has(item)), rest: items.filter((item) => !chosen.has(item)) };
}

/**
 * @param {{ base: string, items: any[], check: (text: string, extra?: { role?: string }) => Promise<any>, now?: () => number, timeLimitMs?: number }} input
 *   `check` classifies one text with the answers the person gave; it throws when it fails.
 */
export async function compareWithLinkedWork({ base, items, check, now = Date.now, timeLimitMs = TIME_LIMIT_MS }) {
  const end = now() + timeLimitMs;
  const answers = new Map();
  const ask = async (text, role) => {
    const key = JSON.stringify([text, role ?? null]);
    if (!answers.has(key)) answers.set(key, null);
    answers.set(key, await check(text, role ? { role } : undefined));
  };
  const answer = (text, role) => answers.get(JSON.stringify([text, role ?? null])) ?? null;

  // The two sides of the comparison: without either of them there is nothing to show, so a failure ends it here.
  const full = textWith(base, items);
  await Promise.all([ask(base), ask(full)]);
  const alone = answer(base);
  const all = answer(full);
  const change = firstDifference(outcomeOf(alone), outcomeOf(all));
  const sides = { alone: outcomeForScreen(alone), all: outcomeForScreen(all), change };
  if (!change) return { ...sides, answered: null, story: 'same', items: [], rest: null, checks: answers.size };

  const { single, rest } = splitItems(items, base, all);
  const groups = [...single.map((item) => [item]), ...(rest.length ? [rest] : [])];
  const without = (group) => textWith(base, items.filter((item) => !group.includes(item)));
  // When the work item alone only raises the role question, also answer it the way the linked work does: that shows
  // whether the linked work merely answered a question or changed the verdict itself.
  const role = alone.question?.id === 'role' ? all.system?.role ?? undefined : undefined;
  const todo = new Map([[JSON.stringify([base, role ?? null]), [base, role]]]);
  for (const group of groups) for (const text of [textWith(base, group), without(group)]) todo.set(JSON.stringify([text, null]), [text]);
  const jobs = [...todo].filter(([key]) => !answers.has(key)).map(([, job]) => job);
  const worker = async () => {
    while (jobs.length && now() < end) {
      const [text, asRole] = jobs.shift();
      // One failed check leaves one item "not checked"; the comparison itself stands.
      try { await ask(text, asRole); } catch { /* reported as not checked */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, worker));

  const outcomes = { alone: outcomeOf(alone), all: outcomeOf(all) };
  const effects = groups.map((group) => effectOf({ ...outcomes, without: outcomeOf(answer(without(group))), only: outcomeOf(answer(textWith(base, group))) }));
  const describe = (item, index) => {
    const effect = effects[index];
    const words = effect ? newWords(item, base, [all, answer(textWith(base, [item]))]) : [];
    return { ...item, effect, words, quote: words.length ? quoteOf(item.text, words.map(({ phrase }) => phrase)) : null };
  };
  const answered = role ? answer(base, role) : null;
  return {
    ...sides,
    answered: answered?.status === 'classified' ? { ...outcomeForScreen(answered), same: !firstDifference(outcomeOf(answered), outcomes.all) } : null,
    story: storyOf(change, effects),
    items: single.map(describe),
    rest: rest.length ? { count: rest.length, effect: effects.at(-1) } : null,
    checks: [...answers.values()].filter(Boolean).length,
  };
}
