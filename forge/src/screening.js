// Cheap checks on the text before it is sent to the classifier, so the panels never present a confident verdict
// for something that is not an AI system description. All checks are heuristics with an explicit way around them.

// Words that signal an AI or automated system. A text with none of them is very likely a normal ticket.
const AI_TERMS = [
  /\bai\b/, /\ba\.i\./, /artificial intelligence/, /machine[- ]learning/, /\bml\b/, /deep learning/, /neural/, /\bllms?\b/,
  /language model/, /\bgpt/, /chat ?bot/, /\bbot\b/, /assistant/, /\bagent/, /\bmodel/, /algorithm/, /automat/,
  /predict/, /recogni[sz]/, /classif/, /\bscor(e|es|ed|ing)\b/, /\brank/, /recommend/, /generat/, /computer vision/,
  /biometric/, /facial/, /face /, /emotion/, /profil/, /detect/, /analy[sz]/, /summari[sz]/, /transcri/, /translat/,
  /copilot/, /claude/, /gemini/, /openai/, /\brovo\b/, /inference/, /training data/, /\bocr\b/,
  // A few common non-English forms, so a Catalan, Spanish, French or German description still counts.
  /\bia\b/, /\bki\b/, /intel·lig[eè]ncia artificial/, /inteligencia artificial/, /intelligence artificielle/,
  /künstliche intelligenz/, /reconei/, /reconoc/, /emoci/, /modelo/, /algoritm/,
];

const ENGLISH_WORDS = new Set([
  'the', 'and', 'of', 'to', 'a', 'in', 'is', 'for', 'that', 'it', 'on', 'with', 'as', 'are', 'be', 'by', 'this', 'we',
  'our', 'from', 'or', 'an', 'will', 'which', 'who', 'their', 'they', 'uses', 'use', 'used', 'its', 'can', 'not',
]);

/** True when the text mentions an AI or automated system in any common way. */
export function mentionsAiSystem(text) {
  const t = String(text ?? '').toLowerCase();
  return AI_TERMS.some((re) => re.test(t));
}

/**
 * True unless the text is long enough to judge and has very few common English words. ActPath's classifier reads
 * English; other languages are still sent, with a notice that facts may be missed.
 */
export function looksEnglish(text) {
  const words = String(text ?? '').toLowerCase().match(/[a-zà-ÿ·']+/g) ?? [];
  if (words.length < 12) return true;
  const hits = words.filter((w) => ENGLISH_WORDS.has(w)).length;
  return hits / words.length >= 0.06;
}

/** Notices the panel shows above a result. */
export function screeningNotices(text) {
  return looksEnglish(text) ? [] : ['non_english'];
}
