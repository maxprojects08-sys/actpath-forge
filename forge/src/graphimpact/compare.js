// What the linked work changed, found by running the same check again: with all of it, without each linked item and
// with only that item. Nothing here guesses from wording. Pure functions: no Forge, no React, no network.
import { displayLabel } from '../frontend/components/model.js';

// From what a person names first to what they only see when they read on. Two answers are compared level by level.
const LEVELS = ['verdict', 'uses', 'duties'];

/** The answer for a text that does not describe an AI system: like the panel, the comparison stops there. */
export const NO_AI = { status: 'no_ai' };

/**
 * What a person would call the outcome of a check: the verdict (or that a question is still open, or that there is
 * nothing to check), then the Annex III points, then the role and the duties. Each level includes the one before it.
 * Null when the check did not finish.
 * @param {any} result a result of POST /api/forge/classify, or NO_AI
 */
export function outcomeOf(result) {
  if (['needs_input', NO_AI.status].includes(result?.status)) return { verdict: result.status, uses: result.status, duties: result.status };
  if (result?.status !== 'classified') return null;
  const verdict = String(displayLabel(result.verdict?.label, result.verdict?.plain_label));
  const points = (result.system?.annex_iii_points ?? []).map((point) => point.point_code).sort();
  const uses = JSON.stringify([verdict, points]);
  return { verdict, uses, duties: JSON.stringify([uses, result.system?.role ?? null, [...(result.duty_ids ?? [])].sort()]) };
}

/** The first level at which two outcomes differ, or null when a person would call them the same. */
export function firstDifference(before, after) {
  return LEVELS.find((level) => before[level] !== after[level]) ?? null;
}

/**
 * What one linked item (or one group of them) did, from four outcomes: the work item alone, with all its linked work,
 * with all of it but this item, and with only this item. The item is a cause when the answer falls back without it
 * (`needed`) or when it is enough to reach the answer by itself (`enough`). Null: no effect. Undefined: not checked.
 * One of the last two outcomes can be missing. What the other one shows still counts, but "no effect" takes both.
 * @returns {{ level: string, needed: boolean, enough: boolean } | null | undefined}
 */
export function effectOf({ alone, all, without, only }) {
  for (const level of LEVELS) {
    if (alone[level] === all[level]) continue; // The linked work as a whole changed nothing here.
    const needed = Boolean(without) && without[level] !== all[level];
    const enough = Boolean(only) && only[level] === all[level];
    if (needed || enough) return { level, needed, enough };
    if (!without || !only) return undefined;
  }
  return null;
}

/**
 * How the causes work together at the level where the outcome changed: `one` item did it, `any` of several is enough,
 * it takes several `together`, `several` in another way, or `none` of them by itself (as when any two of three will do).
 * @param {string | null} change from firstDifference(alone, all)
 * @param {({ level: string, needed: boolean, enough: boolean } | null | undefined)[]} effects
 * @param {boolean} complete whether the causes reach the outcome without the other linked items
 */
export function storyOf(change, effects, complete) {
  if (!change) return 'same';
  const causes = effects.filter((effect) => effect?.level === change);
  if (!causes.length) return 'none';
  if (causes.length === 1) return 'one';
  if (causes.every((effect) => effect.enough)) return 'any';
  return complete && causes.every((effect) => effect.needed) ? 'together' : 'several';
}
