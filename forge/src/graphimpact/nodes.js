// How a linked item is named on screen: its type, its key or title, where it opens, and the words that matter in it.
import { route } from '@forge/api';
import { asUserJira } from '../jira.js';
import { quoteOf } from './items.js';

const KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
const TYPES_TIMEOUT_MS = 3000;

/**
 * Type and parent of linked work items, read as the current user: { [key]: { type, parentKey } }. The Teamwork Graph
 * answer has neither. Empty when Jira does not answer in time: the screen then says "work item" instead of "epic".
 */
export async function workItemTypes(keys, { request = asUserJira, timeoutMs = TYPES_TIMEOUT_MS } = {}) {
  const wanted = keys.filter((key) => KEY.test(key));
  if (!wanted.length) return {};
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve({}), timeoutMs); });
  const read = async () => {
    const response = await request(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jql: `key in (${wanted.join(', ')})`, fields: ['issuetype', 'parent'], maxResults: wanted.length }),
    });
    if (!response.ok) return {};
    const { issues = [] } = await response.json();
    return Object.fromEntries(issues.map(({ key, fields }) => [key, { type: fields?.issuetype?.name ?? null, parentKey: fields?.parent?.key ?? null }]));
  };
  try { return await Promise.race([read(), late]); } catch { return {}; } finally { clearTimeout(timer); }
}

// Which provisions a verdict rests on. Words that led to other provisions (a notice duty next to a ban) are left out.
const BASIS = { PROHIBITED: /^Article 5\(/, 'HIGH-RISK': /^(Annex III|Article 6\()/, TRANSPARENCY: /^Article 50\(/, GPAI: /^Article 53/ };
const isBasis = (result, provision) => Boolean(BASIS[result.verdict?.label]?.test(String(provision ?? '')));

/** The part of a result this screen needs, in the shape of a result, so verdictLine and displayLabel can read it. */
export function forScreen(result) {
  if (!result) return null;
  const { status, verdict, duty_count, system, question } = result;
  return {
    status,
    verdict: verdict ? { label: verdict.label, plain_label: verdict.plain_label } : null,
    duty_count: duty_count ?? 0,
    system: { role: system?.role ?? null, annex_iii_points: (system?.annex_iii_points ?? []).map(({ point_code }) => ({ point_code })) },
    basis: (verdict?.triggers ?? []).map(({ provision }) => provision).filter((provision) => isBasis(result, provision)),
    question: question ? { id: question.id, question: question.question } : null,
  };
}

const web = (url) => (/^https?:\/\//i.test(String(url ?? '')) ? url : null);
const TITLED = { goals: 'goal', pullRequests: 'pullRequest', linkedConfluencePages: 'page' };

/**
 * One linked item for the screen. `words` keeps what a reader needs to follow the verdict: the provisions the rules
 * found through this item, and who builds the AI when that was the open question. An item without an effect has them
 * only when the causes are not the whole story (`complete`, see check.js).
 * @param {any} item from findCauses
 * @param {{ issue: any, types: any, all: any, question?: string | null, complete?: boolean }} about
 */
export function nodeOf(item, { issue, types, all, question = null, complete = true }) {
  const { source, ref, effect = undefined } = item;
  const found = item.words ?? [];
  const [title, ...body] = source === 'comments' ? [null, item.text] : item.text.split(' — ');
  const text = body.join(' — ');
  const words = effect || !complete ? [
    ...found.filter(({ provision }) => isBasis(all, provision)),
    ...found.filter(({ fact }) => question === 'role' && /^You (build|use) /.test(fact ?? '')),
  ] : [];
  const phrasesOf = (list) => list.map(({ phrase }) => phrase);
  const node = {
    id: item.id, title, effect, ...(effect ? { without: forScreen(item.without) } : {}),
    words,
    // The title is on screen already, so the quote comes from the description. Without a matched phrase in it (the rules
    // can also match by meaning), its first words are quoted. Marked are the words that `words` explains.
    quote: effect && text ? quoteOf(text, phrasesOf(found), phrasesOf(words)) ?? [{ text: firstWords(text, 140), match: false }] : null,
    marks: effect && title ? quoteOf(title, phrasesOf(words), undefined, 200) : null,
  };
  if (source === 'comments') {
    const comment = /(\d+)$/.exec(ref)?.[1];
    return { ...node, kind: 'comment', title: firstWords(item.text), marks: null, url: comment ? `/browse/${issue.key}?focusedCommentId=${comment}` : null };
  }
  if (TITLED[source]) return { ...node, kind: TITLED[source], url: web(item.url) };
  const known = types[ref];
  const relation = ref === issue.parentKey ? 'parent' : known?.parentKey === issue.key ? 'child' : 'linked';
  return { ...node, kind: 'workItem', key: ref, type: known?.type ?? null, relation, url: KEY.test(ref) ? `/browse/${ref}` : web(item.url) };
}

/** The first words of a text, up to `max` characters. A comment has no title of its own and is named by them. */
function firstWords(text, max = 44) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).replace(/[\s,;:.]+$/, '')}…`;
}
