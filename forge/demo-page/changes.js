// Which words of a changed ticket are new.

/** The words of a text, and each sign of punctuation by itself. */
const wordsOf = (text) => [...text.matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*|\S/gu)];

/** So few words that stayed between two new ones read better as part of them. */
const FEW = 3;
/** A text with a larger part of new words is another text: a line under nearly all of it would show nothing. */
const MOST = 0.7;
/**
 * Marks every letter of `text` that belongs to a new word with 1. New is what is not in the text before (`was`) in the
 * same order. Without a text before, and in another text, nothing is new.
 */
export function newLetters(text, was) {
  const letters = new Uint8Array(text.length);
  if (was == null || was === text) return letters;
  const [now, old] = [wordsOf(text), wordsOf(was)];
  // How many words the rests of both texts have in common, from each pair of words on.
  const common = Array.from({ length: now.length + 1 }, () => new Uint16Array(old.length + 1));
  for (let i = now.length - 1; i >= 0; i--) {
    for (let j = old.length - 1; j >= 0; j--) common[i][j] = now[i][0] === old[j][0] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  }
  let end = null; // where the last new word ends
  for (let i = 0, j = 0, kept = 0; i < now.length;) {
    if (j < old.length && now[i][0] === old[j][0]) { i++; j++; kept++; } else if (j < old.length && common[i][j + 1] >= common[i + 1][j]) j++;
    else {
      const from = now[i].index;
      const to = from + now[i][0].length;
      letters.fill(1, end !== null && kept < FEW ? end : from, to);
      [end, kept] = [to, 0];
      i++;
    }
  }
  return letters.reduce((sum, letter) => sum + letter, 0) > MOST * text.length ? letters.fill(0) : letters;
}
