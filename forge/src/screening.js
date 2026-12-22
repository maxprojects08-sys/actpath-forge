// Cheap checks on the text before it is sent to the classifier, so the panels never present a confident verdict
// for something that is not an AI system description. All checks are heuristics with an explicit way around them.

import { looksEnglish } from './language.js';

export { mentionsAiSystem } from './aiSigns.js';
export { looksEnglish };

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

const AI_THING = String.raw`(?:ai|a\.i\.|artificial intelligence|machine[- ]learning|ml|models?|algorithms?|biometrics?|facial recognition|face recognition|emotion recognition|chat ?bots?|automat\w*|profiling|social scoring|scor\w*|rank\w*)`;

// Signs that the text is not a description of an AI system in real use: it says the AI is not used, was removed or
// turned down, is only an idea or a joke, or it quotes someone else (the law, a customer, a vendor). The classifier
// reads named practices as real, so the panel warns instead of presenting the verdict as if it applied.
const NOT_REAL_USE = [
  // "we do not use AI", "no AI model", "without machine learning" (but not "not just a chatbot", "not only AI")
  // The people a system is about may be described by what they do not do: "candidates who do not fit, automatically".
  new RegExp(String.raw`(?<!\bwho (?:\w+ )?)\b(?:no|not|never|without|nor|don't|doesn't|isn't|aren't|won't|do not|does not|is not|are not|will not)\b(?!\s+(?:just|only|merely|simply)\b)[^.!?\n]{0,60}\b${AI_THING}\b`),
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
