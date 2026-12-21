// What the backlog X-ray looks for in Jira. One list drives both halves, so they cannot drift apart: `jql` is what
// Jira is asked for, `words` is the exact check on the text that came back.
//
// Two halves are needed because Jira stems single words ("scoring" also finds "Score of the upgrade") but takes a phrase
// literally. Every term was counted on Atlassian's sample data (48,234 work items). Words such as "model",
// "algorithm", "profiling" or "recommendations" are left out on purpose: there they find monitors, checklists and
// user profiles, not AI.
import { looksEnglish } from '../screening.js';

/** @typedef {{ jql: string[], words: RegExp, hidden?: boolean }} Term */

// \b does not know accented letters, so a word edge is "no letter or digit next to it" (needs the u flag).
const word = (pattern, flags = 'iu') => new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${pattern})(?![\p{L}\p{N}])`, flags);

// Short names of AI are ordinary words elsewhere: French "j'ai", Italian "ai clienti", English "IA" for information
// architecture. So "ai" in lower case needs a neighbour that settles it, and KI and IA only count outside English.
const AI_NAME = word(String.raw`AI|A\.I\.`, 'u');
const AI_IN_CONTEXT = word(String.raw`ai[- ](?:powered|based|driven|generated|tools?|models?|systems?|agents?|assistants?|features?|service)|(?:uses?|using|with|an|our|the) ai`);
const AI_NAME_ABROAD = word('KI|IA', 'u');

/** Words that name AI itself. @type {Term[]} */
const AI_TERMS = [
  { jql: ['artificial intelligence'], words: word('artificial intelligence') },
  { jql: ['machine learning'], words: word('machine[- ]learning') },
  { jql: ['deep learning'], words: word('deep learning') },
  { jql: ['neural network', 'neural networks'], words: word('neural networks?') },
  { jql: ['LLM', 'language model', 'language models'], words: word('llms?|language models?') },
  { jql: ['GPT', 'ChatGPT', 'OpenAI', 'Anthropic'], words: word(String.raw`(?:chat)?gpt(?:-?\d[\w.]*)?|openai|anthropic`) },
  { jql: ['künstliche Intelligenz', 'künstlicher Intelligenz', 'maschinelles Lernen'], words: word('künstlicher? intelligenz|maschinelle[sn]? lernen') },
  { jql: ['intelligence artificielle', 'apprentissage automatique'], words: word('intelligence artificielle|apprentissage automatique') },
  { jql: ['inteligencia artificial', 'aprendizaje automático'], words: word('inteligencia artificial|aprendizaje autom[aá]tico') },
];

/** Things that are AI. `hidden` marks the uses the AI Act regulates that people describe without thinking of AI. @type {Term[]} */
const USE_TERMS = [
  { jql: ['chatbot', 'chat bot', 'voicebot'], words: word('chat ?bots?|voice ?bots?') },
  { jql: ['virtual assistant', 'voice assistant', 'digital assistant'], words: word('(?:virtual|voice|digital) assistants?') },
  { jql: ['computer vision', 'image recognition', 'speech recognition'], words: word('computer vision|(?:image|speech) recognition') },
  { jql: ['facial recognition', 'face recognition', 'face matching'], words: word('(?:facial|face) recognition|face matching'), hidden: true },
  { jql: ['Gesichtserkennung', 'reconnaissance faciale', 'reconocimiento facial'], words: word('gesichtserkennung|reconnaissance faciale|reconocimiento facial'), hidden: true },
  { jql: ['biometric', 'biometrisch', 'biométrique', 'biométrico'], words: word('biometrics?|biometrisch\\p{L}*|biométriques?|biométric[oa]s?'), hidden: true },
  { jql: ['emotion recognition', 'emotion detection', 'sentiment analysis'], words: word('emotion(?:al)? (?:recognition|detection|analysis)|sentiment analysis'), hidden: true },
  { jql: ['Emotionserkennung', 'reconnaissance des émotions', 'reconocimiento de emociones'], words: word('emotionserkennung|reconnaissance des émotions|reconocimiento de emociones'), hidden: true },
  { jql: ['deepfake', 'synthetic voice', 'voice cloning'], words: word('deep ?fakes?|synthetic voices?|voice cloning') },
  { jql: ['predictive model', 'predictive models', 'predictive analytics'], words: word('predictive (?:models?|analytics|scoring)') },
  { jql: ['recommendation engine', 'recommendation system', 'recommender system'], words: word('recommend(?:ation|er) (?:engine|system)s?') },
  { jql: ['scoring model', 'ranking model', 'matching algorithm', 'ranking algorithm', 'scoring algorithm'], words: word('(?:scoring|ranking|matching) (?:model|algorithm)s?') },
  { jql: ['credit scoring', 'credit score', 'creditworthiness'], words: word('credit[- ]scor(?:ing|es?)|creditworthiness'), hidden: true },
  { jql: ['Kreditwürdigkeit', 'solvabilité'], words: word('kreditwürdigkeit\\p{L}*|solvabilité'), hidden: true },
  { jql: ['social scoring', 'lie detector', 'predictive policing', 'proctoring'], words: word('social scoring|lie detectors?|predictive policing|proctoring'), hidden: true },
];

// A tool that ranks, scores or watches people is what Annex III points 3 and 4 and Article 5 are about, and nobody
// has to write "AI" for it. Jira gets the two halves as stemmed words; the exact check wants them in one sentence.
const JUDGES = ['rank', 'score', 'shortlist', 'screen', 'grade', 'predict', 'flag'];
const PEOPLE = ['applicant', 'candidate', 'CV', 'resume', 'employee', 'worker', 'student', 'pupil'];
const JUDGING = word('rank(?:s|ed|ing)?|scor(?:e|es|ed|ing)|shortlist(?:s|ed|ing)?|screen(?:s|ed|ing)?|grad(?:e|es|ed|ing)|predict(?:s|ed|ing)?|flag(?:s|ged|ging)?');
const PERSON = word('applicants?|candidates?|cvs?|r[eé]sum[eé]s?|employees?|workers?|students?|pupils?');
// Without a word for AI, the text must at least describe something that runs by itself, not a person doing it by hand.
const A_SYSTEM = word('tools?|systems?|software|models?|algorithms?|engines?|platforms?|vendors?|automat\\p{L}*|services?|features?|plugins?|integrations?|apps?');

const quoted = (term) => JSON.stringify(/[\s-]/.test(term) ? `"${term}"` : term);
const anyOf = (terms) => terms.map((term) => `text ~ ${quoted(term)}`).join(' OR ');

/** The search for work items worth reading, newest first. `labels` are the app's own work items to leave out. */
export function candidateJql(labels = []) {
  const words = [...AI_TERMS, ...USE_TERMS].flatMap(({ jql }) => jql);
  const own = labels.map((label) => JSON.stringify(label)).join(', ');
  return [
    // No "aiActRisk IS EMPTY" here: next to a text search, Jira drops every work item it indexed before the app was
    // installed (55 of 58 on Atlassian's sample data). Checked work items are left out by reading their property.
    ...(own ? [`(labels IS EMPTY OR labels NOT IN (${own}))`] : []),
    `(${anyOf(['AI', 'KI', 'IA', ...words])} OR ((${anyOf(JUDGES)}) AND (${anyOf(PEOPLE)})))`,
  ].join(' AND ') + ' ORDER BY updated DESC';
}

/** True when one sentence says that something ranks, scores or flags people ("ranks job applicants"). */
const judgesPeople = (text) => text.split(/[.!?\n]+/).some((sentence) => JUDGING.test(sentence) && PERSON.test(sentence));

/** The first term whose words are in the text. */
const firstTerm = (terms, text) => terms.find(({ words }) => words.test(text)) ?? null;

/** True when the text names AI itself: "AI", "machine learning", "künstliche Intelligenz". */
export function namesAi(text) {
  return AI_NAME.test(text) || AI_IN_CONTEXT.test(text) || Boolean(firstTerm(AI_TERMS, text)) || (!looksEnglish(text) && AI_NAME_ABROAD.test(text));
}

/**
 * Whether a text is worth checking: null when nothing points to an AI system, else { saysAi }. `saysAi` is false when the
 * text describes a use the AI Act regulates without ever saying that AI does it.
 * @returns {{ saysAi: boolean } | null}
 */
export function aiSignal(text) {
  const read = String(text ?? '');
  if (namesAi(read)) return { saysAi: true };
  const use = firstTerm(USE_TERMS, read);
  if (use) return { saysAi: !USE_TERMS.some(({ words, hidden }) => hidden && words.test(read)) };
  return A_SYSTEM.test(read) && judgesPeople(read) ? { saysAi: false } : null;
}
