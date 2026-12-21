// Pure helpers of the AI Act register page: one list for both products, the figures above it, the filters, and what to
// say about a product that could not be read. No React and no Forge imports, so they are unit-tested directly.
import { gatePolicyFor } from '../../gatePolicy.js';
import { displayLabel, formatDate, isProhibited, plural, productSearchUrl, registerDeadlines, riskRank, riskStyle, surfaceError } from './model.js';

/** How many results the resolver reads per product at once (listClassified in jira.js, listClassifiedPages in confluenceSave.js). */
export const READ_LIMIT = { jira: 50, confluence: 25 };

const PRODUCTS = [
  { id: 'jira', name: 'Jira', list: 'issues', title: 'Jira work items', one: 'work item', kind: 'issue' },
  { id: 'confluence', name: 'Confluence', list: 'pages', title: 'Confluence pages', one: 'page', kind: 'page' },
];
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
 * - `reasons`: 'prohibited' or 'possibly' (Article 5), 'passed' (its saved next date is behind us) and 'edited' (its
 *   text changed after the check);
 * - `waiting`: the review gate asks for a person's review that is missing or out of date (Jira work items only).
 * @param {any} data the answer of `registerList` @param {string} today yyyy-mm-dd
 */
export function registerRows(data, today) {
  const settings = data?.gateSettings;
  const common = (item) => {
    const label = displayLabel(item.riskLabel ? String(item.riskLabel).toUpperCase() : null, item.plainLabel);
    const next = isDate(item.nextDeadline) ? item.nextDeadline : null;
    const passed = next !== null && next < today;
    const edited = item.stale === true;
    const gated = settings?.gateEnabled !== false && gatePolicyFor(settings, item.riskLabel).review;
    const review = item.review?.state ?? null;
    return {
      label, next, passed, edited, review,
      role: item.role ?? null,
      days: next ? daysBetween(today, next) : null,
      checkedOn: item.classifiedOn ?? null,
      // Worth a line only when the law was read as of another day than the check itself.
      rulesAsOf: item.evaluatedAsOf && item.evaluatedAsOf !== item.classifiedOn ? item.evaluatedAsOf : null,
      waiting: gated && (review === 'unreviewed' || review === 'stale'),
      reasons: [
        isProhibited(label) && (label === 'PROHIBITED' ? 'prohibited' : 'possibly'),
        passed && 'passed',
        edited && 'edited',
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

/** "1 prohibited, 1 edited since its check": each reason once, with how many systems it holds for. */
function reasonWords(rows) {
  const count = (reason) => rows.filter((row) => row.reasons.includes(reason)).length;
  return [
    [count('prohibited'), 'prohibited'],
    [count('possibly'), 'possibly prohibited'],
    [count('passed'), 'past a saved date'],
    [count('edited'), 'edited since the check'],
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
  const places = PRODUCTS.filter((product) => data?.[product.id]).map((product) => (data[product.id].ok
    ? `${itemsOf(data, product).length}${isCut(data, product) ? '+' : ''} in ${product.name}` : `${product.name} not included`));
  const urgent = rows.filter((row) => row.reasons.length);
  const high = rows.filter((row) => row.label === 'HIGH-RISK').length;
  const next = registerDeadlines(data?.jira, data?.confluence, today).next;
  const waiting = rows.filter((row) => row.waiting);
  const outOfDate = waiting.filter((row) => row.review === 'stale').length;
  const gateOff = data?.gateSettings?.gateEnabled === false;
  /** @type {{ id: string, label: string, value: string, note: string, filter: string | null, tone: 'danger' | 'warning' | null }[]} */
  const figures = [
    { id: 'all', label: 'AI systems checked', value: number(rows.length), note: places.join(', '), filter: 'all', tone: null },
    {
      id: 'action', label: 'Need action now', value: number(urgent.length),
      note: urgent.length ? reasonWords(urgent) : 'None prohibited, past a saved date or edited',
      filter: urgent.length ? 'action' : null,
      tone: !urgent.length ? null : urgent.some((row) => isProhibited(row.label)) ? 'danger' : 'warning',
    },
    { id: 'high', label: 'High-risk', value: number(high), note: 'Strict duties before and during use', filter: high ? 'HIGH-RISK' : null, tone: null },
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
            : outOfDate ? `${waiting.length - outOfDate} not reviewed, ${outOfDate} changed after review` : 'No person has signed off yet',
      filter: waiting.length ? 'review' : null, tone: null,
    });
  }
  return figures;
}

/** The risk level the resolver knows for a level shown on screen: it stores a hedged verdict as PROHIBITED. */
export const storedLevel = (label) => (label === 'POSSIBLY PROHIBITED' ? 'PROHIBITED' : label);

/** The risk level a filter stands for, or null for the filters that are not a risk level. */
export const levelOf = (filter) => (filter && !['all', 'action', 'next', 'review'].includes(filter) ? filter : null);

/** The rows a filter and a search leave. `next` is the date of the "next duties" figure. */
export function filterRows(rows, { filter = 'all', search = '', next = null } = {}) {
  const text = search.trim().toLowerCase();
  const keep = {
    all: () => true,
    action: (row) => row.reasons.length > 0,
    review: (row) => row.waiting,
    next: (row) => next !== null && row.next === next,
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
  if (!parts) return cut ? `Showing the ${plural(total, 'system')} that were read.` : total === 1 ? 'Showing 1 system.' : `Showing all ${total} systems.`;
  return shown ? `Showing ${shown} of ${plural(total, 'system')}: ${parts}.` : `No system matches: ${parts}.`;
}

/**
 * One short line for every product whose list is missing or cut: it lives in the other product, it could not be read,
 * or only the first results were read. The rows of the other product stay on screen.
 * @returns {{ id: string, kind: string, text: string, link: { href: string, text: string } | null, retry: boolean }[]} `kind`: elsewhere, failed or cut
 */
export function sourceNotes(data) {
  const notes = [];
  for (const product of PRODUCTS) {
    const source = data?.[product.id];
    if (!source) continue;
    if (!source.ok && source.code === 'other_product') {
      notes.push({
        id: product.id, kind: 'elsewhere', text: `${product.title} are listed in the ${product.name} version of this register.`,
        link: source.link ? { href: source.link, text: `Open the register in ${product.name}` } : null, retry: false,
      });
    } else if (!source.ok) {
      const problem = surfaceError(source, 'Try again in a moment.');
      notes.push({
        id: product.id, kind: 'failed', text: `${product.title} could not be loaded, so they are missing here. ${problem.message}`,
        link: null, retry: problem.retryable !== false,
      });
    } else if (isCut(data, product)) {
      const href = productSearchUrl(product.kind, product.id === 'jira' ? source.jql : source.cql);
      notes.push({
        id: product.id, kind: 'cut',
        text: `Only the first ${itemsOf(data, product).length} ${product.title} were read, so there may be more. Choose a risk level to read its own list.`,
        link: href ? { href, text: `See them all in ${product.name} search` } : null, retry: false,
      });
    }
  }
  return notes;
}

/** Which lists were read and turned out empty, for the first-run text: 'both', 'jira', 'confluence' or null. */
export function emptyRegister(data) {
  const read = PRODUCTS.filter((product) => data?.[product.id]?.ok);
  if (!read.length || read.some((product) => itemsOf(data, product).length)) return null;
  return read.length === PRODUCTS.length ? 'both' : read[0].id;
}

/** The searches that list the same systems in Jira and Confluence, narrowed to the chosen risk level. */
export function savedSearches(data, filter = 'all') {
  const level = levelOf(filter);
  return PRODUCTS.flatMap((product) => {
    const source = data?.[product.id];
    const query = product.id === 'jira' ? source?.jql : source?.cql;
    if (!source?.ok || !query || !itemsOf(data, product).length) return [];
    const narrowed = !level || level === 'UNKNOWN' ? query
      : product.id === 'jira' ? query.replace('aiActRisk IS NOT EMPTY', `aiActRisk = "${storedLevel(level)}"`)
        : `actpathRisk = "${storedLevel(level)}"`;
    return [{ id: product.id, query: narrowed, href: productSearchUrl(product.kind, narrowed), text: `Open in ${product.name} search` }];
  });
}
