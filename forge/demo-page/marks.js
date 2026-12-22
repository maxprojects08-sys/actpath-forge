// The words of a ticket that decided its verdict, as the service quotes them.

const escape = (words) => words.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
function find(text, words) {
  if (!words?.trim()) return null;
  const match = new RegExp(escape(words), 'iu').exec(text);
  return match ? [match.index, match.index + match[0].length] : null;
}

// The service quotes two words either side of the phrase it matched: "that ranks job applicants for our". Words that only
// join it to the rest of the sentence say nothing by themselves.
const JOINS = 'and|or|but|so|because|as|if|than|of|for|from|by|with|without|in|on|at|into|about|through|during|against|that|which|who|whose';
const POINTS = 'a|an|the|our|their|your|my|its|his|her|to';
const LEADING = new RegExp(`^(?:(?:${JOINS}|${POINTS}|we|they|it|can|could|will|would|much|such)\\s+)+`, 'i');
const TRAILING = new RegExp(`^[^\\s,;:.!?()"“”]*(?:\\s+(?!(?:${JOINS}|how|when|where|while)\\b)[^\\s,;:.!?()"“”]+)*`, 'i');
const LEFT_OVER = new RegExp(`(?:\\s+(?:${POINTS}|each|every|all|any|based))+$`, 'i');
/** The words that decided a verdict, short enough to say: "ranks job applicants", where the phrase alone is "job applicants". */
export function decidingWords({ quote, phrase }) {
  const at = find(quote ?? '', phrase);
  if (!at) return phrase ?? quote;
  const before = quote.slice(0, at[0]).replace(/^.*[,;:.!?()"“”]\s*/s, '').replace(LEADING, '');
  return `${before}${quote.slice(...at)}${TRAILING.exec(quote.slice(at[1]))[0].replace(LEFT_OVER, '')}`;
}

/**
 * Cuts a text into pieces: `level` is 0 for plain text, 1 for quoted words, 2 for the phrase that decided. Words that are
 * not in the text (a quote can also come from the title) leave no mark. A piece is `added` where the text is new.
 * @param {string} text
 * @param {{ quote?: string, phrase?: string }[]} [triggers]
 * @param {Uint8Array} [added] 1 for each letter that is new
 */
export function markedPieces(text, triggers = [], added = new Uint8Array(text.length)) {
  const levels = new Uint8Array(text.length);
  for (const { quote, phrase } of triggers) {
    const around = find(text, quote);
    if (around) levels.forEach((level, i) => { if (i >= around[0] && i < around[1]) levels[i] = Math.max(level, 1); });
    const [from, to] = around ?? [0, text.length];
    const exact = find(text.slice(from, to), phrase);
    if (exact) levels.fill(2, from + exact[0], from + exact[1]);
  }
  const pieces = [];
  for (let start = 0; start < text.length;) {
    let end = start + 1;
    while (end < text.length && levels[end] === levels[start] && added[end] === added[start]) end++;
    pieces.push({ text: text.slice(start, end), level: levels[start], ...(added[start] ? { added: true } : {}) });
    start = end;
  }
  return pieces;
}

/** The same pieces as groups, so that one mark covers a quote and the phrase inside it. */
export function markedGroups(text, triggers, added) {
  const groups = [];
  for (const piece of markedPieces(text, triggers, added)) {
    const last = groups.at(-1);
    if (last && last.marked === piece.level > 0) last.pieces.push(piece); else groups.push({ marked: piece.level > 0, pieces: [piece] });
  }
  return groups;
}
