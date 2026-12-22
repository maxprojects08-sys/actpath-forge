// Text for the standard PDF fonts, which every reader has, so nothing is embedded: which characters they can draw, how
// wide a text is and where it breaks.

const widths = (list) => list.trim().split(/\s+/).map(Number);
/** Glyph widths in 1/1000 of the font size for the Windows-1252 codes 32 to 255, from Adobe's metrics of the fonts. */
const WIDTHS = {
  regular: widths(`
    278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278
    584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944
    667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500
    278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611
    350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737
    370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667
    1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556
    556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500
    556 500`),
  bold: widths(`
    278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333
    584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944
    667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556
    333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611
    350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737
    370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722
    1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556
    556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556
    611 556`),
};

const CP1252 = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';
/** Letters and signs that do not come apart into a plain letter and a mark. */
const ALIKE = {
  ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i', ħ: 'h', Ħ: 'H', ŧ: 't', Ŧ: 'T', ŋ: 'n', Ŋ: 'N', ș: 's', ț: 't',
  '‐': '-', '‑': '-', '‒': '–', '―': '—', '−': '-', '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '≠': '!=', '✓': 'x',
};
const UNKNOWN = 63;

function codeOf(char) {
  if (/\s/.test(char)) return 32;
  const code = char.codePointAt(0);
  if ((code > 32 && code < 127) || (code > 160 && code < 256 && code !== 173)) return code;
  const index = CP1252.indexOf(char);
  return char !== '\0' && index !== -1 ? 128 + index : null;
}

/**
 * The Windows-1252 codes of a text. A letter the fonts do not have becomes its plain form ("ő" to "o"). What has none,
 * such as another script, becomes one "?"; the attached CSV keeps every character.
 */
export function codes(text) {
  const out = [];
  for (const char of String(text ?? '').normalize('NFC')) {
    const code = codeOf(char);
    if (code !== null) { out.push(code); continue; }
    if (/[\p{M}\p{C}]/u.test(char)) continue;
    const plain = Array.from(ALIKE[char] ?? char.normalize('NFKD'), codeOf).filter((c) => c !== null);
    if (plain.length) out.push(...plain);
    else if (out.at(-1) !== UNKNOWN) out.push(UNKNOWN);
  }
  return out;
}

/** The width of a text on one line, in points. @param {'regular' | 'bold' | 'mono'} font */
export function widthOf(text, size, font = 'regular') {
  const list = codes(text);
  if (font === 'mono') return list.length * size * 0.6;
  return list.reduce((sum, code) => sum + WIDTHS[font][code - 32], 0) * size / 1000;
}

/** The start of `text` that fits in `width`, at least one character. */
function fitting(text, width, size, font) {
  const chars = Array.from(text);
  let count = 1;
  while (count < chars.length && widthOf(chars.slice(0, count + 1).join(''), size, font) <= width) count++;
  return chars.slice(0, count).join('');
}

/** A text as lines no wider than `width`, with the rest cut by "…" after `maxLines`. A word too long for a line is split. */
export function wrap(text, width, size, font = 'regular', maxLines = Infinity) {
  const lines = [];
  let line = '';
  for (let word of String(text ?? '').trim().split(/\s+/)) {
    if (line && widthOf(`${line} ${word}`, size, font) <= width) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    while (widthOf(word, size, font) > width) {
      const part = fitting(word, width, size, font);
      if (part === word) break;
      lines.push(part);
      word = word.slice(part.length);
    }
    line = word;
  }
  lines.push(line);
  if (lines.length <= maxLines) return lines;
  const last = lines[maxLines - 1];
  const room = width - widthOf('…', size, font);
  const cut = widthOf(last, size, font) <= room ? last : fitting(last, room, size, font);
  return [...lines.slice(0, maxLines - 1), `${cut.trimEnd()}…`];
}
