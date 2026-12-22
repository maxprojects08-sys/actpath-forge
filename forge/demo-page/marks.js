// The words of a ticket that decided its verdict, as the service quotes them.

const escape = (words) => words.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
function find(text, words) {
  if (!words?.trim()) return null;
  const match = new RegExp(escape(words), 'iu').exec(text);
  return match ? [match.index, match.index + match[0].length] : null;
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
