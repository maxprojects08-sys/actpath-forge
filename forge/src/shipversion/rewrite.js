// Rewriting a description, one sentence at a time. Pure: no Forge, no React, no engine.
// The sentences that made a provision apply go, the redesign's sentence takes their place, and every other word stays
// exactly as the author wrote it. The list of kept, removed and added pieces is the diff the screen shows, so the diff
// can never say anything else than what was classified.

/** Abbreviations whose full stop does not end a sentence. */
const ABBREVIATION = /(?:\b(?:e\.g|i\.e|etc|vs|approx|incl|no|nr|art|dr|mr|mrs|ms|prof|inc|ltd|st)|\b[A-Z])\.$/i;

/**
 * The sentences of a text, in order. A line break always ends one, so a summary, a heading or a list item is a piece
 * of its own. `gap` is the white space that followed it, so joining text and gap gives back the original.
 * @param {string} text
 * @returns {{ start: number, end: number, text: string, gap: string }[]}
 */
export function sentences(text) {
  const source = String(text ?? '');
  const out = [];
  let start = 0;
  const push = (end, next) => {
    const piece = source.slice(start, end);
    if (piece.trim()) out.push({ start, end, text: piece, gap: source.slice(end, next) });
    else if (out.length) out.at(-1).gap += source.slice(start, next);
    start = next;
  };
  const boundary = /(\s*\n\s*)|([.!?]["'”’)\]]*)(\s+)(?=["'“‘(\[]?[\p{Lu}\p{N}])/gu;
  for (let found = boundary.exec(source); found; found = boundary.exec(source)) {
    if (found[1] !== undefined) push(found.index, boundary.lastIndex);
    else {
      const end = found.index + found[2].length;
      if (!ABBREVIATION.test(source.slice(start, end))) push(end, boundary.lastIndex);
    }
  }
  push(source.length, source.length);
  return out;
}

/** White space and case do not matter when a quote is looked up in the text it was taken from. */
const loose = (value) => String(value).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

/**
 * Which sentences hold the words that made a provision apply. The engine quotes a couple of words either side of the
 * phrase, so a quote can reach into the next sentence: only the phrase itself decides. The engine looks for the first
 * place where the phrase stands, so this does too.
 * @param {{ start: number, end: number }[]} pieces
 * @param {string} text
 * @param {{ quote?: string, phrase?: string }[]} evidence
 * @returns {Set<number>} indexes into `pieces`
 */
export function sentencesWith(pieces, text, evidence) {
  const hit = new Set();
  for (const { quote, phrase } of evidence ?? []) {
    const wanted = String(phrase ?? quote ?? '').trim();
    if (!wanted) continue;
    const found = new RegExp(loose(wanted), 'iu').exec(text);
    if (!found) continue;
    const from = found.index;
    const to = from + found[0].length;
    pieces.forEach((piece, index) => { if (piece.start < to && piece.end > from) hit.add(index); });
  }
  return hit;
}

/**
 * Take sentences out and put the redesign in the place of the first one. When only the first line (the summary or page
 * title) had to go, the redesign follows it as the description.
 * @param {{ text: string, gap: string }[]} pieces the sentences of the original
 * @param {Set<number>} drop indexes to take out
 * @param {{ wording: string, name: string, hasTitle?: boolean }} redesign its sentences, and a neutral name for the first line
 * @returns {{ text: string, parts: { kind: 'kept' | 'removed' | 'added', text: string }[] }}
 */
export function rewrite(pieces, drop, { wording, name, hasTitle = false }) {
  const parts = [];
  let text = '';
  let placed = false;
  const add = (kind, value, gap) => {
    parts.push({ kind, text: value });
    if (kind !== 'removed') text += value + gap;
  };
  const firstBody = [...drop].filter((index) => !(hasTitle && index === 0)).sort((a, b) => a - b)[0];
  pieces.forEach((piece, index) => {
    const isTitle = hasTitle && index === 0;
    if (!drop.has(index)) {
      add('kept', piece.text, piece.gap);
    } else if (isTitle) {
      add('removed', piece.text, '');
      add('added', name, piece.gap || '\n\n');
    } else {
      add('removed', piece.text, '');
      if (index === firstBody) { add('added', wording, piece.gap || ' '); placed = true; }
    }
    // Only the title was taken out: the new sentence still has to say what the system does now.
    if (isTitle && firstBody === undefined) { if (!/\s$/.test(text)) text += '\n\n'; add('added', wording, ' '); placed = true; }
  });
  if (!placed) { if (text && !/\s$/.test(text)) text += ' '; add('added', wording, ''); }
  return { text: text.trim(), parts };
}
