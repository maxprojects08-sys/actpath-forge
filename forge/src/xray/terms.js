// What the backlog X-ray looks for in Jira. One list drives both halves, so they cannot drift apart: `jql` is what
// Jira is asked for, `words` is the exact check on the text that came back.
//
// Two halves are needed because Jira stems single words ("scoring" also finds "Score of the upgrade") but takes a phrase
// literally. Every term was counted on Atlassian's sample data (48,234 work items). Words such as "model",
// "algorithm", "profiling" or "recommendations" are left out on purpose: there they find monitors, checklists and
// user profiles, not AI.
import { looksEnglish } from '../screening.js';

/** @typedef {{ jql: string[], words: RegExp, name?: boolean }} Term */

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

/** Things that are AI, or that the AI Act regulates, whether or not anybody wrote "AI". @type {Term[]} */
const USE_TERMS = [
  { jql: ['chatbot', 'chat bot', 'voicebot'], words: word('chat ?bots?|voice ?bots?') },
  { jql: ['virtual assistant', 'voice assistant', 'digital assistant'], words: word('(?:virtual|voice|digital) assistants?') },
  { jql: ['computer vision', 'image recognition', 'speech recognition'], words: word('computer vision|(?:image|speech) recognition') },
  { jql: ['facial recognition', 'face recognition', 'face matching'], words: word('(?:facial|face) recognition|face matching') },
  { jql: ['Gesichtserkennung', 'reconnaissance faciale', 'reconocimiento facial'], words: word('gesichtserkennung|reconnaissance faciale|reconocimiento facial') },
  { jql: ['biometric', 'biometrisch', 'biométrique', 'biométrico'], words: word('biometrics?|biometrisch\\p{L}*|biométriques?|biométric[oa]s?') },
  { jql: ['emotion recognition', 'emotion detection', 'sentiment analysis'], words: word('emotion(?:al)? (?:recognition|detection|analysis)|sentiment analysis') },
  { jql: ['Emotionserkennung', 'reconnaissance des émotions', 'reconocimiento de emociones'], words: word('emotionserkennung|reconnaissance des émotions|reconocimiento de emociones') },
  { jql: ['deepfake', 'synthetic voice', 'voice cloning'], words: word('deep ?fakes?|synthetic voices?|voice cloning') },
  { jql: ['predictive model', 'predictive models', 'predictive analytics'], words: word('predictive (?:models?|analytics|scoring)') },
  { jql: ['recommendation engine', 'recommendation system', 'recommender system'], words: word('recommend(?:ation|er) (?:engine|system)s?') },
  { jql: ['scoring model', 'ranking model', 'matching algorithm', 'ranking algorithm', 'scoring algorithm'], words: word('(?:scoring|ranking|matching) (?:model|algorithm)s?') },
  { jql: ['credit scoring', 'credit score', 'creditworthiness'], words: word('credit[- ]scor(?:ing|es?)|creditworthiness') },
  { jql: ['Kreditwürdigkeit', 'solvabilité'], words: word('kreditwürdigkeit\\p{L}*|solvabilité') },
  { jql: ['social scoring', 'lie detector', 'predictive policing', 'proctoring'], words: word('social scoring|lie detectors?|predictive policing|proctoring') },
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

/** The first sentence part in which something judges people ("ranks job applicants"), or null. */
function judgingPeople(text) {
  for (const sentence of text.split(/[.!?\n]+/)) {
    const act = JUDGING.exec(sentence);
    const person = PERSON.exec(sentence);
    if (act && person) return sentence.slice(Math.min(act.index, person.index), Math.max(act.index + act[0].length, person.index + person[0].length));
  }
  return null;
}

const firstMatch = (terms, text) => terms.map(({ words }) => words.exec(text)?.[0]).find(Boolean) ?? null;

/** The first words that name AI in the text ("AI", "machine learning", "künstliche Intelligenz"), or null. */
export function namesAi(text) {
  const read = String(text ?? '');
  return (AI_NAME.exec(read) ?? AI_IN_CONTEXT.exec(read) ?? (looksEnglish(read) ? null : AI_NAME_ABROAD.exec(read)))?.[0]
    ?? firstMatch(AI_TERMS, read);
}

/**
 * Why a text is worth checking: { words, saysAi }. `words` is what was found; `saysAi` is false when the text describes
 * an AI system or a regulated use without ever naming AI. Null when nothing points to an AI system.
 * @returns {{ words: string, saysAi: boolean } | null}
 */
export function aiSignal(text) {
  const read = String(text ?? '');
  const ai = namesAi(read);
  if (ai) return { words: ai, saysAi: true };
  const use = firstMatch(USE_TERMS, read) ?? (A_SYSTEM.test(read) ? judgingPeople(read) : null);
  return use ? { words: use, saysAi: false } : null;
}
