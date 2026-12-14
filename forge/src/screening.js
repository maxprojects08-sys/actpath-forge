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
 */
export function looksEnglish(text) {
  const words = String(text ?? '').toLowerCase().match(/[a-zà-ÿ·']+/g) ?? [];
  if (words.length < 6) return true;
  const hits = words.filter((w) => ENGLISH_WORDS.has(w)).length;
  if (words.length >= 12) return hits / words.length >= 0.06;
  return hits > 0 || words.filter((w) => OTHER_WORDS.has(w)).length < 2;
}

const AI_THING = String.raw`(?:ai|a\.i\.|artificial intelligence|machine[- ]learning|ml|models?|algorithms?|biometrics?|facial recognition|face recognition|emotion recognition|chat ?bots?|automat\w*|profiling|social scoring|scor\w*|rank\w*)`;

// Signs that the text is not a description of an AI system in real use: it says the AI is not used, was removed or
// turned down, is only an idea or a joke, or it quotes someone else (the law, a customer, a vendor). The classifier
// reads named practices as real, so the panel warns instead of presenting the verdict as if it applied.
const NOT_REAL_USE = [
  // "we do not use AI", "no AI model", "without machine learning" (but not "not just a chatbot", "not only AI")
  new RegExp(String.raw`\b(?:no|not|never|without|nor|don't|doesn't|isn't|aren't|won't|do not|does not|is not|are not|will not)\b(?!\s+(?:just|only|merely|simply)\b)[^.!?\n]{0,60}\b${AI_THING}\b`),
  /\b(?:was|were|has been|have been|got|is being)\s+(?:removed|switched off|turned off|shut down|deleted|discontinued|decommissioned|retired|cancell?ed|dropped|abandoned)\b/,
  /\b(?:decided|chose|agreed) not to\b/,
  /\b(?:declined|rejected|turned down) (?:the|their|this|that|an?) (?:offer|proposal|pitch|vendor|tool|idea)\b/,
  /\b(?:hypothetical(?:ly)?|what if|imagine if|thought experiment|discussion only|nothing is being built|not a real (?:project|system)|jokes?|joking|for fun|lol|could we ever|could we)\b/,
  /\b(?:ai act|regulation|article \d+\w*|the law)\b[^.!?\n]{0,20}\b(?:says|states|bans|prohibits|forbids|requires|lists)\b/,
  /\b(?:is|are) (?:banned|prohibited|forbidden|not allowed)\b/,
  /\b(?:wrote|said|says|asked|claims|pitch(?:ed)?|quoted?)\s*:?\s*["“«]/,
];

/** True when the text reads as not describing an AI system in real use (negated, removed, hypothetical, quoted). */
export function mayNotDescribeRealUse(text) {
  const t = String(text ?? '').toLowerCase().replace(/[’‘]/g, "'");
  return NOT_REAL_USE.some((re) => re.test(t));
}

/** Notices the panel shows above a result. */
export function screeningNotices(text) {
  const notices = [];
  if (!looksEnglish(text)) notices.push('non_english');
  if (mayNotDescribeRealUse(text)) notices.push('not_real_use');
  return notices;
}
