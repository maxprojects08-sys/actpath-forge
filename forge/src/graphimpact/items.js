// The linked items inside the text that was checked, and the words in them that the rules matched. Pure functions.
import { GRAPH_CONTEXT_HEADING } from '../frontend/components/model.js';

/**
 * Split a text that describeWithContext (../twg/context.js) built back into its linked items. `used` lists their
 * sources and references in the same order. Null when the text and the list do not match line for line: a line is
 * never credited to the wrong item.
 * @param {string} baseText the work item's own text
 * @param {string} description the text with its linked work, as it was checked
 * @param {{ id: string, label: string, refs: string[], urls?: (string | null)[] }[]} used
 */
export function linkedItems(baseText, description, used) {
  const base = String(baseText ?? '').trim();
  const head = textWith(base, [{ line: '' }]);
  const text = String(description ?? '');
  if (!text.startsWith(head)) return null;
  const lines = text.slice(head.length).split('\n');
  const items = (used ?? []).flatMap((source) => (source.refs ?? []).map((ref, index) => ({
    id: `${source.id}-${index}`, source: source.id, ref: String(ref ?? ''), url: source.urls?.[index] ?? null, prefix: `- ${source.label}: `,
  })));
  if (!items.length || items.length !== lines.length || !items.every((item, index) => lines[index].startsWith(item.prefix))) return null;
  return { base, items: items.map(({ prefix, ...item }, index) => ({ ...item, line: lines[index], text: lines[index].slice(prefix.length) })) };
}

/** The work item's own text with only these linked items, written exactly as describeWithContext writes it. */
export function textWith(base, items) {
  if (!items.length) return base;
  return `${base ? `${base}\n\n` : ''}${[GRAPH_CONTEXT_HEADING, ...items.map((item) => item.line)].join('\n')}`;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wholeWords = (phrase) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(phrase).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');

/**
 * What the rules matched in this linked item and nowhere in the work item itself, first the provisions behind the
 * verdict (`verdict.triggers`), then the other facts (`system.understood`): [{ phrase, provision?, fact? }].
 * @param {{ text: string }} item
 * @param {string} base the work item's own text
 * @param {any[]} results classified results that included this item, the one on screen first
 */
export function newWords(item, base, results) {
  const own = base.replace(/\s+/g, ' ').toLowerCase();
  const found = new Map();
  const add = (phrase, about) => {
    const words = String(phrase ?? '').trim().toLowerCase();
    // A match by similarity quotes a rule, not the text ("similar to: ..."), so it is never found here.
    const written = words && !own.includes(words) ? item.text.match(wholeWords(words))?.[0] : null;
    const [kind, value] = Object.entries(about)[0];
    if (!written || !value || found.has(`${kind}:${value}`)) return;
    // "Hiring" at the start of a title reads better as "hiring" in a sentence; "CVs" and "HR" stay as written.
    found.set(`${kind}:${value}`, { phrase: /\p{Lu}/u.test(written.slice(1)) ? written : words, ...about });
  };
  for (const result of results) for (const trigger of result?.verdict?.triggers ?? []) add(trigger.phrase, { provision: trigger.provision });
  for (const result of results) for (const known of result?.system?.understood ?? []) add(known.phrase, { fact: known.fact });
  return [...found.values()];
}

/**
 * What to quote from a linked item: the sentence with most of the matched words (`phrases`). The ones around it come
 * along when they hold another word to mark and the quote stays within `max` characters. In parts, so the screen can
 * mark the words it explains (`marked`): [{ text, match }]. Null when none of the phrases is in the text.
 * @param {string} text @param {string[]} phrases @param {string[]} [marked]
 */
export function quoteOf(text, phrases, marked = phrases, max = 180) {
  const cuts = [...text.matchAll(/(?<=[.!?])\s+|\s+—\s+/g)];
  const starts = [0, ...cuts.map((cut) => cut.index + cut[0].length)];
  const ends = [...cuts.map((cut) => cut.index), text.length];
  const counts = starts.map((start, index) => places(text.slice(start, ends[index]), phrases).length);
  const best = counts.indexOf(Math.max(...counts));
  if (!counts[best]) return null;
  const wanted = marked.filter((phrase) => places(text, [phrase]).length);
  const whole = starts.slice(0, best + 1).flatMap((start) => ends.slice(best).map((end) => text.slice(start, end)))
    .filter((run) => run.length <= max && wanted.every((phrase) => places(run, [phrase]).length))
    .sort((one, other) => one.length - other.length)[0];
  const sentence = text.slice(starts[best], ends[best]);
  const quote = whole ?? shorten(sentence, places(sentence, marked)[0] ?? places(sentence, phrases)[0], max);
  const parts = [];
  let at = 0;
  for (const [start, end] of places(quote, marked)) {
    if (start > at) parts.push({ text: quote.slice(at, start), match: false });
    parts.push({ text: quote.slice(start, end), match: true });
    at = end;
  }
  if (at < quote.length) parts.push({ text: quote.slice(at), match: false });
  return parts;
}

/** Where these phrases are in a text, in order and without overlaps: [[start, end]]. */
function places(text, phrases) {
  return phrases.flatMap((phrase) => [...text.matchAll(wholeWords(phrase))].map((found) => [found.index, found.index + found[0].length]))
    .sort((a, b) => a[0] - b[0] || b[1] - a[1])
    .filter(([start], index, all) => !all.slice(0, index).some(([, end]) => start < end));
}

/** Cut a long sentence at word boundaries, keeping the first matched words in view. */
function shorten(sentence, [first, last], max) {
  if (sentence.length <= max) return sentence;
  const from = last <= max ? 0 : Math.max(0, first - 40);
  const start = from === 0 ? 0 : sentence.indexOf(' ', from) + 1;
  const cut = sentence.slice(start, start + max);
  const end = start + max >= sentence.length ? cut : cut.slice(0, Math.max(cut.lastIndexOf(' '), last - start)).replace(/[\s,;:]+$/, '');
  return `${start ? '…' : ''}${end}${start + max >= sentence.length ? '' : '…'}`;
}
