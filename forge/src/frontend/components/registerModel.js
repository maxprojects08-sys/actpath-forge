// Pure helpers of the AI Act register page: one list for both products, the figures above it, the filters, and what to
// say about a product that could not be read. No React and no Forge imports, so they are unit-tested directly.
import { gatePolicyFor } from '../../gatePolicy.js';
import {
  displayLabel, formatDate, isProhibited, plural, productSearchUrl, registerTimeline, riskRank, riskStyle, surfaceError, timelineAsOf,
} from './model.js';

/** How many results the resolver reads per product at once (listClassified in jira.js, listClassifiedPages in confluenceSave.js). */
export const READ_LIMIT = { jira: 50, confluence: 25 };

const PRODUCTS = [
  { id: 'jira', name: 'Jira', list: 'issues', title: 'Jira work items', one: 'work item', kind: 'issue' },
  { id: 'confluence', name: 'Confluence', list: 'pages', title: 'Confluence pages', one: 'page', kind: 'page' },
];
const queryOf = (data, product) => (product.id === 'jira' ? data?.jira?.jql : data?.confluence?.cql);
const itemsOf = (data, product) => (data?.[product.id]?.ok ? data[product.id][product.list] ?? [] : []);

/** The resolver reads one page of results per product: a full page means there may be more behind it. */
function isCut(data, product) {
  const source = data?.[product.id];
  return Boolean(source?.ok) && (source.more ?? itemsOf(data, product).length >= READ_LIMIT[product.id]);
}

/** Whether some saved results may be missing from the loaded register because a list was cut at its limit. */
export const registerIsCut = (data) => PRODUCTS.some((product) => isCut(data, product));

const DAY_MS = 86_400_000;
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''));
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/**
 * Every checked system of both products as one list, most serious first and then by the nearest date. A row says what
 * it is, where it opens and why it needs attention:
 * - `reasons`: 'prohibited' or 'possibly' (Article 5), 'passed' (its saved next date is behind us), and 'edited' (its
 *   text changed after the check) or 'changed' (it did, and the new text gets another verdict);
 * - `again`: what the automatic re-check of an edited text said (freshness.js), as { label, changed }. The saved verdict
 *   stays the record until a person saves again;
 * - `waiting`: the review gate asks for a person's review that is missing or out of date (Jira work items only).
 * @param {any} data the answer of `registerList` @param {string} today yyyy-mm-dd
 */
export function registerRows(data, today) {
  const settings = data?.gateSettings;
  const common = (item) => {
    const label = displayLabel(item.riskLabel ? String(item.riskLabel).toUpperCase() : null, item.plainLabel);
    const next = isDate(item.nextDeadline) ? item.nextDeadline : null;
    const dates = [...(Array.isArray(item.dutyDates) ? item.dutyDates.map(({ date }) => date) : []), next].filter((date) => isDate(date) && date >= today);
    const passed = next !== null && next < today;
    const edited = item.stale === true;
    const again = edited && item.recheck?.status === 'classified' && item.recheck.riskLabel
      ? { label: displayLabel(String(item.recheck.riskLabel).toUpperCase(), item.recheck.plainLabel), changed: item.recheck.changed === true } : null;
    const gated = settings?.gateEnabled !== false && gatePolicyFor(settings, item.riskLabel).review;
    const review = item.review?.state ?? null;
    return {
      label, next, passed, edited, again, review,
      role: item.role ?? null,
      days: next ? daysBetween(today, next) : null,
      // The nearest date still ahead, also when the one saved as "next" is behind us.
      upcoming: dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : null,
      dutyDates: Array.isArray(item.dutyDates) ? item.dutyDates : null,
      checkedOn: item.classifiedOn ?? null,
      // Worth a line only when the law was read as of another day than the check itself.
      rulesAsOf: item.evaluatedAsOf && item.evaluatedAsOf !== item.classifiedOn ? item.evaluatedAsOf : null,
      waiting: gated && (review === 'unreviewed' || review === 'stale'),
      reasons: [
        isProhibited(label) && (label === 'PROHIBITED' ? 'prohibited' : 'possibly'),
        passed && 'passed',
        edited && (again?.changed ? 'changed' : 'edited'),
      ].filter(Boolean),
    };
  };
  const [jira, confluence] = PRODUCTS;
  return bySeriousness([
    ...itemsOf(data, jira).map((item) => ({
      id: `jira:${item.key}`, kind: 'issue', name: [item.key, item.summary].filter(Boolean).join(' '), short: item.key,
      href: `/browse/${item.key}`, status: item.status ?? null, ...common(item),
    })),
    ...itemsOf(data, confluence).map((item) => {
      const name = item.title || `Page ${item.id}`;
      return { id: `page:${item.id}`, kind: 'page', name, short: name, href: item.url ?? null, status: null, ...common(item) };
    }),
  ]);
}

const bySeriousness = (rows) => [...rows].sort((a, b) => riskRank(a.label) - riskRank(b.label)
  || String(a.next ?? '9999').localeCompare(String(b.next ?? '9999')) || a.name.localeCompare(b.name));

/** The rows already read plus the rows of one risk level that were asked for later, each system once. */
export function mergeRows(rows, more) {
  const known = new Set(rows.map((row) => row.id));
  return bySeriousness([...rows, ...more.filter((row) => !known.has(row.id))]);
}

/** The nearest date on which duties start, and how many systems it is for; null when no saved result has one ahead. */
export function nextDuties(rows, today) {
  const date = rows.reduce((first, { upcoming }) => (upcoming && (!first || upcoming < first) ? upcoming : first), null);
  return date ? { date, days: daysBetween(today, date), count: rows.filter((row) => row.upcoming === date).length } : null;
}

/** Whether the law may forbid a system as saved, or as its edited text reads now. */
const mayBeForbidden = (row) => isProhibited(row.label) || Boolean(row.again?.changed && isProhibited(row.again.label));

/** "1 prohibited, 1 edited since": each reason once, with how many systems it holds for. */
function reasonWords(rows) {
  const count = (reason) => rows.filter((row) => row.reasons.includes(reason)).length;
  return [
    [count('prohibited'), 'prohibited'],
    [count('possibly'), 'possibly prohibited'],
    [count('passed'), 'past a saved date'],
    [count('changed'), 'with a new verdict after an edit'],
    [count('edited'), 'edited since'],
  ].filter(([n]) => n > 0).map(([n, words]) => `${n} ${words}`).join(', ');
}

/**
 * The figures at the top of the register, ready to show: each with what it counts, its number and a few words on what
 * it means. `filter` is the filter it stands for in the table (null when there is nothing to show), `tone` colours it.
 * A count over a list that was cut ends in "+", because the systems that were not read are not in it.
 * @param {any} data @param {any[]} rows from registerRows @param {string} today
 */
export function registerFigures(data, rows, today) {
  const plus = registerIsCut(data) ? '+' : '';
  const number = (n) => (n ? `${n}${plus}` : '0');
  const [jira] = PRODUCTS;
  const read = PRODUCTS.filter((product) => data?.[product.id]?.ok);
  const places = [
    ...read.map((product) => `${itemsOf(data, product).length}${isCut(data, product) ? '+' : ''} in ${product.name}`),
    ...PRODUCTS.filter((product) => data?.[product.id] && !data[product.id].ok).map((product) => `${product.name} not included`),
  ];
  // A product that did not answer, or a list that was cut, may hold one that needs action.
  const someUnread = registerIsCut(data) || PRODUCTS.some((product) => data?.[product.id] && !data[product.id].ok);
  const urgent = rows.filter((row) => row.reasons.length);
  const high = rows.filter((row) => row.label === 'HIGH-RISK').length;
  const next = nextDuties(rows, today);
  const waiting = rows.filter((row) => row.waiting);
  const outOfDate = waiting.filter((row) => row.review === 'stale').length;
  const gateOff = data?.gateSettings?.gateEnabled === false;
  /** @type {{ id: string, label: string, value: string, note: string, filter: string | null, tone: 'danger' | 'warning' | null }[]} */
  const figures = [
    { id: 'all', label: 'AI systems checked', value: number(rows.length), note: places.join(', '), filter: null, tone: null },
    {
      id: 'action', label: 'Need action now', value: number(urgent.length),
      note: urgent.length ? reasonWords(urgent) : someUnread ? 'No result read here is prohibited or out of date' : 'Nothing is prohibited or out of date',
      filter: urgent.length ? 'action' : null,
      tone: !urgent.length ? null : urgent.some(mayBeForbidden) ? 'danger' : 'warning',
    },
    { id: 'high', label: 'High-risk', value: number(high), note: 'Strict duties apply', filter: high ? 'HIGH-RISK' : null, tone: null },
    next
      ? {
        id: 'next', label: next.days > 1 ? 'Next duties start in' : 'Next duties start',
        value: next.days > 1 ? `${next.days} days` : next.days === 1 ? 'Tomorrow' : 'Today',
        note: `${formatDate(next.date)}, ${plural(next.count, 'system')}`, filter: 'next', tone: null,
      }
      : { id: 'next', label: 'Next duties start', value: 'No date', note: 'No later date in the saved results', filter: null, tone: null },
  ];
  // Confluence pages carry no review, so there is nothing to count when Jira was not read.
  if (data?.jira?.ok && itemsOf(data, jira).length) {
    figures.push({
      id: 'review', label: 'Waiting for review', value: gateOff ? 'Off' : number(waiting.length),
      note: gateOff ? 'The review gate is off in ActPath settings'
        : !waiting.length ? 'No work item waits for a person'
          : outOfDate === waiting.length ? 'Reviewed, then changed'
            : outOfDate ? `${waiting.length - outOfDate} not reviewed, ${outOfDate} changed after review` : 'Not signed off yet',
      filter: waiting.length ? 'review' : null, tone: null,
    });
  }
  return figures;
}

/** The risk level the resolver knows for a level shown on screen: it stores a hedged verdict as PROHIBITED. */
export const storedLevel = (label) => (label === 'POSSIBLY PROHIBITED' ? 'PROHIBITED' : label);

/** The name of a risk level where the saved level decides, as in a search or an export: it does not tell a hedged verdict apart. */
export const levelName = (label) => (storedLevel(label) === 'PROHIBITED' ? 'Prohibited or possibly prohibited' : riskStyle(label).short);

/** The risk level a filter stands for, or null for the filters that are not a risk level. */
export const levelOf = (filter) => (filter && !['all', 'action', 'next', 'review'].includes(filter) ? filter : null);

/** The rows a filter and a search leave. `next` is the date from `nextDuties`. */
export function filterRows(rows, { filter = 'all', search = '', next = null } = {}) {
  const text = search.trim().toLowerCase();
  const keep = {
    all: () => true,
    action: (row) => row.reasons.length > 0,
    review: (row) => row.waiting,
    next: (row) => next !== null && row.upcoming === next,
  }[filter] ?? ((row) => (row.label ?? 'UNKNOWN') === filter);
  return rows.filter((row) => keep(row) && (!text || row.name.toLowerCase().includes(text)));
}

/** What the table shows now, in words: the colour of a pressed button is never the only sign of a filter. */
export function filterWords({ filter = 'all', search = '', shown, total, next = null, cut = false }) {
  const level = levelOf(filter);
  const parts = [
    level ? (level === 'UNKNOWN' ? 'no recorded verdict' : riskStyle(level).short)
      : { action: 'need action now', review: 'waiting for review', next: `duties start on ${formatDate(next)}` }[filter],
    search.trim() ? `name contains “${search.trim()}”` : null,
  ].filter(Boolean).join(', ');
  if (!parts) return cut ? `Showing the ${total} systems that were read.` : total === 1 ? 'Showing 1 system.' : `Showing all ${total} systems.`;
  return shown ? `Showing ${shown} of ${cut ? `the ${total} systems that were read` : plural(total, 'system')}: ${parts}.` : `No system matches: ${parts}.`;
}

/**
 * One short line for every gap in the register: a product that lives in the other product's register, a product that
 * could not be read, and lists of which only the first results were read. The rows that were read stay on screen.
 * @returns {{ id: string, kind: string, text: string, links: { href: string, text: string }[], retry: boolean }[]} `kind`: elsewhere, failed or cut
 */
export function sourceNotes(data) {
  const notes = [];
  for (const product of PRODUCTS) {
    const source = data?.[product.id];
    if (!source || source.ok) continue;
    if (source.code === 'other_product') {
      notes.push({
        id: product.id, kind: 'elsewhere', text: `${product.title} are listed in the ${product.name} version of this register.`,
        links: source.link ? [{ href: source.link, text: `Open the register in ${product.name}` }] : [], retry: false,
      });
      continue;
    }
    const problem = surfaceError(source, '');
    const retry = problem.retryable !== false;
    // The button next to the line already says "Try again": only a reason that says more than that is worth a sentence.
    const reason = retry && problem.code === 'site_error' ? '' : problem.message;
    notes.push({
      id: product.id, kind: 'failed', text: [`${product.title} could not be loaded, so they are missing here.`, reason].filter(Boolean).join(' '),
      links: [], retry,
    });
  }
  const cut = PRODUCTS.filter((product) => isCut(data, product));
  if (cut.length) {
    notes.push({
      id: 'cut', kind: 'cut',
      text: `Only the first ${cut.map((product) => `${itemsOf(data, product).length} ${product.title}`).join(' and ')} were read, so there may be more. Choose a risk level to read its own list.`,
      links: cut.map((product) => ({ href: productSearchUrl(product.kind, queryOf(data, product)), text: `See all in ${product.name} search` })).filter(({ href }) => href),
      retry: false,
    });
  }
  return notes;
}

/** What to say when the register itself could not be loaded: the words of a check that timed out do not fit here. */
export function loadProblem(answer) {
  const problem = surfaceError(answer, 'Try again in a moment.');
  const own = { forge_timeout: 'Reading the saved checks took too long. Try again.', forge_error: 'Reload the page and try again.' }[problem.code];
  return own ? { ...problem, message: own } : problem;
}

/** Which lists were read and turned out empty, for the first-run text: 'both', 'jira', 'confluence' or null. */
export function emptyRegister(data) {
  const read = PRODUCTS.filter((product) => data?.[product.id]?.ok);
  if (!read.length || read.some((product) => itemsOf(data, product).length)) return null;
  return read.length === PRODUCTS.length ? 'both' : read[0].id;
}

/**
 * The searches that list the saved results in Jira and Confluence. They follow the chosen risk level; the other filters
 * and the search box have no counterpart there, so `label` always says which systems a search finds.
 */
export function savedSearches(data, filter = 'all') {
  const level = levelOf(filter) === 'UNKNOWN' ? null : levelOf(filter);
  const what = level ? `${levelName(level)} systems` : 'All checked systems';
  return PRODUCTS.flatMap((product) => {
    const query = queryOf(data, product);
    if (!query || !itemsOf(data, product).length) return [];
    const narrowed = !level ? query
      : product.id === 'jira' ? query.replace('aiActRisk IS NOT EMPTY', `aiActRisk = "${storedLevel(level)}"`)
        : `actpathRisk = "${storedLevel(level)}"`;
    return [{ id: product.id, label: `${what} in ${product.name}`, query: narrowed, href: productSearchUrl(product.kind, narrowed), text: `Open in ${product.name} search` }];
  });
}

/** How many duties of one system start on a day (or have started by it); null when its saved result has no count. */
function dutiesOf(row, test) {
  if (!row.dutyDates) return null;
  return row.dutyDates.filter(({ date }) => test(date)).reduce((sum, { count }) => sum + (Number(count) || 0), 0);
}

/**
 * The law timeline: one step for every date on which duties of the saved systems start, and one for today, in order.
 * Each step has how many systems and duties start then, those systems (`starting`; for today, every system with duties
 * that already apply) and how the whole register stands on that day (`applies`: systems, duties, the next change).
 * `partial` says that some results were saved without their full list of dates and only know the next one.
 * @param {any[]} rows from registerRows @param {string} today
 */
export function lawTimeline(rows, today) {
  // The shared helpers name systems; ids keep two pages with the same title apart.
  const timeline = registerTimeline({ ok: true, issues: rows.map((row) => ({ key: row.id, nextDeadline: row.next, dutyDates: row.dutyDates })) }, null, today);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const listed = (ids, test) => ids.map((id) => ({ row: byId.get(id), duties: dutiesOf(byId.get(id), test) }));
  const days = timeline.dates.some(({ date }) => date === today) || !timeline.dates.length ? timeline.dates
    : [...timeline.dates, { date: today, days: 0, systems: [], duties: 0, dutiesKnown: true }].sort((a, b) => a.date.localeCompare(b.date));
  const appliedBy = (day) => [...new Set(timeline.dates.filter(({ date }) => date <= day).flatMap(({ systems }) => systems))];
  return {
    partial: timeline.partial,
    systems: timeline.systems,
    steps: days.map(({ date, days: away, systems, duties, dutiesKnown }) => ({
      date, days: away, isToday: date === today, isAhead: date > today, duties, dutiesKnown, systems: systems.length,
      starting: date === today && !systems.length ? listed(appliedBy(date), (day) => day <= date) : listed(systems, (day) => day === date),
      applies: timelineAsOf(timeline, date),
    })),
  };
}
