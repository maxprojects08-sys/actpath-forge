import { formatDate, plural, relativeDays } from './model.js';

const today = () => new Date().toISOString().slice(0, 10);
const DAY_MS = 86_400_000;

/** Whole days from one ISO day to another, or null when either is not a day. */
export function daysBetween(from, to) {
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
  return Number.isFinite(days) ? Math.round(days) : null;
}

/** What a plan creates: sub-tasks, or child work items below an epic, where Jira supports no sub-tasks. */
export const planNoun = (plan) => (plan?.childItems ? 'child work item' : 'sub-task');

/**
 * The work items of a compliance plan grouped by the day their duty starts, in date order, then duties without a date.
 * `title` counts them and says when; `note` says how far away the day is.
 */
export function planGroups(items, now = today(), noun = 'sub-task') {
  const byDate = new Map();
  const undated = [];
  for (const item of items ?? []) {
    if (item.appliesFrom) byDate.set(item.appliesFrom, [...(byDate.get(item.appliesFrom) ?? []), item]);
    else undated.push(item);
  }
  const groups = [...byDate.keys()].sort().map((date) => {
    const list = byDate.get(date);
    const count = plural(list.length, noun);
    const day = formatDate(date) ?? date;
    return date <= now
      ? { id: date, title: `${count} for ${list.length === 1 ? 'a duty' : 'duties'} in force since ${day}`, note: null, items: list }
      : { id: date, title: `${count} due ${day}`, note: relativeDays(daysBetween(now, date)), items: list };
  });
  if (undated.length) groups.push({ id: 'undated', title: `${plural(undated.length, noun)} without a date`, note: 'The Act sets no date for these duties.', items: undated });
  return groups;
}

/** The first `limit` rows across the groups, so a long plan opens short. Headings keep counting the whole group. */
export function firstRows(groups, limit) {
  let left = limit;
  const shown = [];
  for (const group of groups) {
    if (left <= 0) break;
    shown.push({ ...group, items: group.items.slice(0, left) });
    left -= group.items.length;
  }
  return shown;
}
