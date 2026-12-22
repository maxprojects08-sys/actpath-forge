// Whether a text is in English, which is the language the ActPath engine reads best.

const ENGLISH_WORDS = new Set([
  'the', 'and', 'of', 'to', 'a', 'in', 'is', 'for', 'that', 'it', 'on', 'with', 'as', 'are', 'be', 'by', 'this', 'we',
  'our', 'from', 'or', 'an', 'will', 'which', 'who', 'their', 'they', 'uses', 'use', 'used', 'its', 'can', 'not',
]);

// Function words of the other languages people most often write tickets in (Catalan, Spanish, French, German,
// Italian, Portuguese, Dutch). Used only for short texts, where the share of English words says too little.
const OTHER_WORDS = new Set([
  'de', 'la', 'el', 'els', 'les', 'los', 'las', 'que', 'y', 'en', 'del', 'per', 'amb', 'una', 'para', 'con', 'por',
  'und', 'der', 'die', 'das', 'von', 'mit', 'für', 'ist', 'den', 'ein', 'eine', 'le', 'des', 'et', 'pour', 'avec',
  'une', 'est', 'il', 'di', 'che', 'e', 'nel', 'della', 'do', 'da', 'com', 'em', 'het', 'een', 'van', 'voor', 'met',
]);

/**
 * True unless the text has enough words to judge and few common English words. ActPath's classifier reads English;
 * other languages are still sent, with a notice that facts may be missed. Twelve words or more: judged by the share
 * of English words. Six to eleven words: not English only when no English word and at least two words of another
 * language appear, so a terse English ticket ("CV ranking tool scores candidates automatically") still counts.
 * A text mostly in another script (Japanese, Arabic, Cyrillic, Greek) has no words for these counts, so it goes first.
 */
export function looksEnglish(text) {
  const latin = String(text ?? '').match(/\p{Script=Latin}/gu)?.length ?? 0;
  const letters = String(text ?? '').match(/\p{L}/gu)?.length ?? 0;
  if (letters - latin > Math.max(latin, 5)) return false;
  const words = String(text ?? '').toLowerCase().match(/[a-zà-ÿ·']+/g) ?? [];
  if (words.length < 6) return true;
  const hits = words.filter((w) => ENGLISH_WORDS.has(w)).length;
  if (words.length >= 12) return hits / words.length >= 0.06;
  return hits > 0 || words.filter((w) => OTHER_WORDS.has(w)).length < 2;
}
