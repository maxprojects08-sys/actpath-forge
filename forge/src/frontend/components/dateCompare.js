import { displayLabel, formatDate, plural, riskStyle } from './model.js';

/**
 * How many of a result's duties are in force on its own date. The panel gets at most twelve duties, so a longer list is
 * counted from the total and what is still to come; `exact` is false when that is not possible.
 */
export function inForce(result) {
  const duties = result?.duties ?? [];
  const total = Math.max(Number(result?.duty_count) || 0, duties.length);
  const listed = duties.filter((duty) => duty.in_force).length;
  if (total === duties.length) return { count: listed, total, exact: true };
  const next = result?.next_deadline ?? null;
  const open = duties.filter((duty) => !duty.in_force);
  if (!next) return open.length ? { count: listed, total, exact: false } : { count: total, total, exact: true };
  const oneDate = open.every((duty) => duty.applies_from === next.date);
  return oneDate && Number(next.duty_count) >= open.length
    ? { count: Math.max(total - next.duty_count, listed), total, exact: true }
    : { count: listed, total, exact: false };
}

/** The days on which duties of this result start, still ahead of the day it was evaluated on. */
export function upcomingDates(result, limit = 3) {
  const from = result?.provenance?.as_of ?? new Date().toISOString().slice(0, 10);
  const dates = new Set((result?.duties ?? []).map((duty) => duty.applies_from).filter((date) => date && date > from));
  if (result?.next_deadline?.date > from) dates.add(result.next_deadline.date);
  return [...dates].sort().slice(0, limit);
}

const verdictName = (result) => riskStyle(displayLabel(result?.verdict?.label, result?.verdict?.plain_label)).short;

/**
 * What differs between the check on screen and the same check on another day: the duties in one plain sentence, the
 * verdict in another, the counts, and the duties that are in force on only one of the two days.
 */
export function compareDates(before, after) {
  const was = inForce(before);
  const will = inForce(after);
  const day = after?.provenance?.as_of ?? null;
  const beforeIds = new Set((before?.duties ?? []).filter((duty) => duty.in_force).map((duty) => duty.id));
  const afterIds = new Set((after?.duties ?? []).filter((duty) => duty.in_force).map((duty) => duty.id));
  const added = (after?.duties ?? []).filter((duty) => duty.in_force && !beforeIds.has(duty.id));
  const removed = (before?.duties ?? []).filter((duty) => duty.in_force && !afterIds.has(duty.id));
  const sameVerdict = verdictName(before) === verdictName(after);
  const exact = was.exact && will.exact;
  const difference = will.count - was.count;
  const verdictLine = sameVerdict ? `The verdict stays ${verdictName(after)}.` : `The verdict changes from ${verdictName(before)} to ${verdictName(after)}.`;
  const on = `On ${formatDate(day) ?? day}`;
  const alike = !difference && !added.length && !removed.length;
  const sentence = !exact ? `${on}, ${alike ? 'the duties listed here are the same as today' : 'the duties in force are not the same as today'}.`
    : difference > 0 ? `${on}, ${plural(difference, 'more duty is', 'more duties are')} in force than today.`
      : difference < 0 ? `${on}, ${plural(-difference, 'duty fewer is', 'duties fewer are')} in force than today.`
        : alike ? `${on}, the same duties are in force as today.` : `${on}, other duties are in force than today.`;
  return { day, was, will, added, removed, sameVerdict, difference, sentence, verdictLine };
}
