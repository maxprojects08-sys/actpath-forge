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

const AI_WORDS = String.raw`(?:ai|a\.i\.|artificial intelligence|machine[- ]learning|ml|deep learning|neural networks?|llms?|large language models?)`;
// Same signals as the backend (api/forge.py NO_AI_SIGNAL): the text says outright that no AI is used.
const NO_AI = new RegExp([
  String.raw`\bno\s+(?:${AI_WORDS}\s+)?(?:models?|algorithms?)\s+(?:is|are|was|were)\s+(?:used|involved)\b`,
  String.raw`\bno\s+${AI_WORDS}\b(?!\s+(?:act|literacy|regulation|office))`,
  String.raw`\b(?:does|do|did|will)\s*(?:not|n't)\s+(?:use|involve|rely on|contain|include)\s+(?:any\s+)?(?:an?\s+)?${AI_WORDS}\b`,
  String.raw`\bwithout\s+(?:any\s+|using\s+)?${AI_WORDS}\b`,
  String.raw`\bnot\s+(?:an?\s+)?ai(?:\s+system|-based|\s+based|\s+tool)?\b`,
  String.raw`\bnon-ai\b`,
  String.raw`\brules?\s+(?:defined|written|set)\s+(?:only|solely|entirely)\s+by\s+(?:people|humans|us|our team|staff)\b`,
].join('|'), 'i');

/** The words where the text says no AI is used ("No AI model is used"), or null. */
export function saysNoAi(text) {
  const found = NO_AI.exec(String(text ?? ''));
  return found ? found[0] : null;
}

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
