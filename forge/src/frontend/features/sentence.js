// Quotes the sentence around a phrase, always in the author's own words. Used by the map of one work item and by the
// backlog X-ray (src/xray/check.js).

export const MAX_QUOTE = 180;
export const holds = (text, phrase) => Boolean(phrase) && text.toLowerCase().includes(String(phrase).toLowerCase());

// A sentence ends at a line break or a full stop, also when the space after it is missing ("help flows.This leads").
const SENTENCE_END = /(?:[.!?]+(?=\s|$)|(?<=\p{Ll})[.!?](?=\p{Lu}))|\n+/gu;

/** Where the sentence around text[at..end] starts and stops, with its closing mark. */
export function sentenceBounds(text, at, end) {
  const ends = [...text.matchAll(SENTENCE_END)].map((edge) => ({ mark: edge.index, next: edge.index + edge[0].length, line: edge[0].startsWith('\n') }));
  const before = ends.filter(({ next }) => next <= at).at(-1);
  const after = ends.find(({ mark }) => mark >= end);
  const from = before?.next ?? 0;
  return { from: from + text.slice(from, at).search(/\S|$/), to: after ? (after.line ? after.mark : after.next) : text.length };
}

/**
 * The sentence around a matched phrase in three parts, so the screen can set the phrase in bold. A long sentence is cut
 * between words on either side. Always the work item's own words. Null when the phrase is not in the text.
 */
export function quoteAround(text, phrase, max = MAX_QUOTE) {
  if (!holds(text, phrase)) return null;
  const at = text.toLowerCase().indexOf(phrase.toLowerCase());
  const end = at + phrase.length;
  let { from, to } = sentenceBounds(text, at, end);
  const room = Math.max(max - phrase.length, 0);
  const left = Math.min(at - from, Math.max(Math.floor(room / 2), room - (to - end)));
  const right = Math.min(to - end, room - left);
  const cut = { left: at - from > left, right: to - end > right };
  if (cut.left) from = at - left + (text.slice(at - left, at).search(/\s/) + 1);
  if (cut.right) to = end + text.slice(end, end + right).replace(/\S*$/, '').trimEnd().length;
  return { before: `${cut.left ? '… ' : ''}${text.slice(from, at)}`, phrase: text.slice(at, end), after: `${text.slice(end, to)}${cut.right ? ' …' : ''}` };
}
