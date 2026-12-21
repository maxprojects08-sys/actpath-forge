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

// Without a word for AI, a text must at least describe something that runs by itself, not a person doing it by hand.
const SYSTEM = word('tools?|systems?|software|models?|algorithms?|engines?|platforms?|vendors?|automat\\p{L}*|services?|features?|plugins?|integrations?|apps?');
const CREDIT = ['credit limit', 'credit limits', 'credit application', 'credit applications', 'credit decision', 'credit decisions', 'loan application', 'loan applications', 'loan decision', 'loan decisions'];

// Three things Article 5 and Annex III are about, and nobody has to write "AI" for them: a tool that ranks, scores or
// flags people, one that scores who gets credit, and one that reads how people feel from their face or voice. Jira gets
// two halves (single words are stemmed); the exact check wants all parts in one sentence.
const PAIRS = [
  {
    jql: [['rank', 'score', 'rating', 'shortlist', 'screen', 'grade', 'predict', 'flag', 'algorithm'],
      ['applicant', 'candidate', 'CV', 'resume', 'employee', 'worker', 'staff', 'driver', 'student', 'pupil', 'people', 'citizen', 'patient', 'tenant', 'borrower']],
    words: [word('rank(?:s|ed|ing)?|scor(?:e|es|ed|ing)|rat(?:es|ed|ing|ings)|shortlist(?:s|ed|ing)?|screen(?:s|ed|ing)?(?! ?(?:readers?|shots?|size))|grad(?:e|es|ed|ing)|predict(?:s|ed|ing)?|flag(?:s|ged|ging)|algorithms?'),
      word('applicants?|candidates?|cvs?|r[eé]sum[eé]s?|employees?|workers?|staff|drivers?|students?|pupils?|people|citizens?|patients?|tenants?|borrowers?')],
    system: SYSTEM,
  },
  {
    // Not "approves" or "rejects": fixed rules do that too.
    jql: [['score', 'predict', 'algorithm'], CREDIT],
    words: [word('scor(?:e|es|ed|ing)|predict(?:s|ed|ing|ion|ions)?|algorithms?'), word('credit (?:limit|application|decision)s?|loan (?:application|decision)s?')],
    system: SYSTEM,
  },
  {
    jql: [['emotion', 'mood', 'stressed', 'bored', 'frustrated', 'tired', 'engaged', 'attention'], ['webcam', 'camera', 'voice', 'face', 'facial']],
    words: [word('emotions?|moods?|stress(?:ed)?|bored|boredom|frustrat\\p{L}+|tired|engaged|engagement|attention|motivated|anxious|angry|anger'),
      word('webcams?|cameras?|voices?|faces?|facial'),
      word('(?:detect|measur|scor|track|recogni[sz]|read|monitor|watch|listen|analy[sz]|sens)\\p{L}*')],
  },
];

// Work about AI is not an AI system: the law and policies on it, the people who work on it, and what is written, taught or
// organised about it. These words are taken out before a text is searched, so what is left has to stand by itself.
const ABOUT_AI = [
  word('(?:EU )?(?:AI|IA|KI)[- ](?:Act|law|regulations?|literacy|polic(?:y|ies)|strateg(?:y|ies)|ethics|governance|guidelines?|principles)', 'giu'),
  word('(?:AI|ML|machine learning|deep learning|data science|computer vision) (?:engineers?|scientists?|researchers?|developers?|specialists?|experts?|leads?|managers?|officers?|architects?|consultants?|teams?|talent|positions?|jobs?)', 'giu'),
  word('(?:head|director|vp|chief) (?:of )?(?:AI|machine learning)', 'giu'),
];
const TOPIC = word('blog(?: ?posts?)?|white ?papers?|webinars?|workshops?|conferences?|meet-?ups?|podcasts?|newsletters?|surveys?|keynotes?|town halls?|(?:courses?|trainings?|articles?|talks?|quiz(?:zes)?|content strategy|campaigns?) (?:about|on|for)|(?:AI|IA|KI) (?:courses?|trainings?|events?)(?! data)');
const MADE_BY_AI = word('(?:with|using|by|via) (?:an? )?(?:AI|GPT|ChatGPT|LLMs?)|AI[- ](?:generated|written|powered)|generat\\p{L}+');

/** The text without the parts that only talk about AI. A sentence about a blog post or a workshop goes as a whole. */
function withoutTalk(text) {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).filter((sentence) => !TOPIC.test(sentence) || MADE_BY_AI.test(sentence));
  return ABOUT_AI.reduce((rest, words) => rest.replace(words, ' '), sentences.join('\n'));
}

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
    `(${[anyOf(['AI', 'KI', 'IA', ...words]), ...PAIRS.map(({ jql: [one, other] }) => `((${anyOf(one)}) AND (${anyOf(other)}))`)].join(' OR ')})`,
  ].join(' AND ') + ' ORDER BY updated DESC';
}

const BY_HAND = word('by hand|manually');

/** True when one sentence holds every part of a pair ("ranks" and "job applicants") and no person does it by hand. */
const holdsPair = (text, { words, system }) => (!system || system.test(text)) && !BY_HAND.test(text)
  && text.split(/[.!?\n]+/).some((sentence) => words.every((part) => part.test(sentence)));

/** True when the text names AI itself: "AI", "machine learning", "künstliche Intelligenz". */
function namesAi(text) {
  return AI_NAME.test(text) || AI_IN_CONTEXT.test(text) || AI_TERMS.some(({ words }) => words.test(text)) || (!looksEnglish(text) && AI_NAME_ABROAD.test(text));
}

/**
 * Whether a text is worth checking: null when nothing points to an AI system, else { saysAi }. `saysAi` is false when the
 * text describes a use the AI Act regulates without ever saying that AI does it.
 * @returns {{ saysAi: boolean } | null}
 */
export function aiSignal(text) {
  const read = withoutTalk(String(text ?? ''));
  if (namesAi(read)) return { saysAi: true };
  const uses = USE_TERMS.filter(({ words }) => words.test(read));
  if (uses.length) return { saysAi: uses.some(({ hidden }) => !hidden) };
  return PAIRS.some((pair) => holdsPair(read, pair)) ? { saysAi: false } : null;
}
