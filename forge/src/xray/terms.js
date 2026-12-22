// What the backlog X-ray looks for in Jira. One list drives both halves, so they cannot drift apart: `jql` is what
// Jira is asked for, `words` is the exact check on the text that came back.
//
// Two halves are needed because Jira stems single words ("scoring" also finds "Score of the upgrade") but takes a phrase
// literally. Every term was counted on Atlassian's sample data (48,234 work items). Words such as "model",
// "algorithm", "profiling" or "recommendations" are left out on purpose: there they find monitors, checklists and
// user profiles, not AI.
//
// Name the two fields the X-ray reads, never "text ~". That asks every text field of the site, so one condition counts
// many times, and a search that is too long for Jira's index comes back without part of the work items and without an
// error: on the sample data 76 conditions found everything, 78 often only 14 of 69. By name, in flat lists, 1,650
// conditions found everything; with brackets round each word 450 did not. A test holds the form and the size.
import { looksEnglish } from '../language.js';

/** @typedef {{ jql: string[], words: RegExp, hidden?: boolean }} Term */

// \b does not know accented letters, so a word edge is "no letter or digit next to it" (needs the u flag).
const word = (pattern, flags = 'iu') => new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${pattern})(?![\p{L}\p{N}])`, flags);

// Short names of AI are ordinary words elsewhere: French "j'ai", Italian "ai clienti", English "IA" for information
// architecture. So "ai" in lower case needs a neighbour that settles it, and KI and IA only count outside English.
const AI_NAME = word(String.raw`AI|A\.I\.`, 'u');
const AI_IN_CONTEXT = word(String.raw`ai[- ](?:powered|based|driven|generated|tools?|models?|systems?|agents?|assistants?|features?|service|that|which|to|for)|(?:uses?|using|with|an|our|the|their|own|new|vendor|third[- ]party|buy|build) ai`);
const AI_NAME_ABROAD = word('KI|IA', 'u');
// A title is often too short to tell its language by counting words, so one letter or word that English does not have will do.
const NOT_ENGLISH = /[äöüßàâæçéèêëîïíôœùûúñáóòì·¿¡]/i;
const FOREIGN_WORD = word('der|das|ein|eine|einen|wer|auf|für|mit|und|oder|von|nicht|wird|wir|el|los|las|les|une?|qui|que|quin[ae]?s?|para|por|pour|dans|sur|avec|amb|els|gli|che|una|nella|dei|delle|della');

// Claude, Gemini, Llama and Mistral are also people, places, animals and a wind. What the model does settles it, or a
// version, or what somebody does with it.
const MODEL_NAMES = '(?:claude|gemini|llama|mistral)';
const MODEL_DOES = 'agents?|bots?|assistants?|skills?|code|api|models?|sonnet|opus|haiku|reads|writes|ranks|screens|scores|rates|grades|sorts|picks|selects|decides|answers|replies|drafts|suggests|summari[sz]es|translates|predicts|detects|flags|classifies|generates';

/** Words that name AI itself. @type {Term[]} */
const AI_TERMS = [
  { jql: ['artificial intelligence'], words: word('artificial intelligence') },
  { jql: ['machine learning'], words: word('machine[- ]learning') },
  { jql: ['deep learning'], words: word('deep learning') },
  { jql: ['neural network', 'neural networks'], words: word('neural networks?') },
  { jql: ['LLM', 'language model', 'language models'], words: word('llms?|language models?') },
  { jql: ['ML model', 'ML models'], words: word('ML (?:models?|pipelines?|algorithms?)', 'u') },
  { jql: ['gradient boosting', 'random forest', 'XGBoost'], words: word('gradient boost\\p{L}*|random forests?|xgboost') },
  { jql: ['GPT', 'ChatGPT', 'OpenAI', 'Anthropic'], words: word(String.raw`(?:chat)?gpt(?:-?\d[\w.]*)?(?![^\n]{0,60}\b(?:mbr|bios|uefi|partitions?)\b)|openai|anthropic`) },
  { jql: ['Rovo', 'Copilot'], words: word('rovo|copilot') },
  { jql: ['Claude', 'Gemini', 'Llama', 'Mistral'], words: word(`${MODEL_NAMES}(?: (?:${MODEL_DOES})|[- ]?\\d[\\w.]*)|(?:use|uses|using|fine-?tun(?:e|es|ed|ing)) ${MODEL_NAMES}`) },
  { jql: ['foundation model', 'foundation models'], words: word('foundation models?') },
  { jql: ['künstliche Intelligenz', 'künstlicher Intelligenz', 'maschinelles Lernen'], words: word('künstlicher? intelligenz|maschinelle[sn]? lernen') },
  { jql: ['intelligence artificielle', 'apprentissage automatique'], words: word('intelligence artificielle|apprentissage automatique') },
  { jql: ['inteligencia artificial', 'aprendizaje automático'], words: word('inteligencia artificial|aprendizaje autom[aá]tico') },
];

/** Things that are AI. `hidden` marks the uses the AI Act regulates that people describe without thinking of AI. @type {Term[]} */
const USE_TERMS = [
  { jql: ['chatbot', 'chat bot', 'voicebot', 'support bot', 'phone bot', 'WhatsApp bot'], words: word('(?:chat|voice) ?bots?|(?:support|phone|whatsapp|tutor|faq) bots?') },
  { jql: ['virtual assistant', 'voice assistant', 'digital assistant'], words: word('(?:virtual|voice|digital) assistants?') },
  { jql: ['computer vision', 'image recognition', 'speech recognition'], words: word('computer vision|(?:image|speech) recognition') },
  { jql: ['facial recognition', 'face recognition', 'face matching'], words: word('(?:facial|face) recognition|face matching'), hidden: true },
  { jql: ['Gesichtserkennung', 'reconnaissance faciale', 'reconocimiento facial', 'reconeixement facial', 'riconoscimento facciale'],
    words: word('gesichtserkennung|reconnaissance faciale|reconocimiento facial|reconeixement facial|riconoscimento facciale'), hidden: true },
  { jql: ['biometric', 'biometrisch', 'biométrique', 'biométrico'], words: word('biometrics?|biometrisch\\p{L}*|biométriques?|biométric[oa]s?'), hidden: true },
  { jql: ['emotion', 'sentiment analysis'],
    words: word('emotion(?:al)? (?:recognition|detection|analysis)|sentiment analysis|(?:detect|recogni[sz]|read|analy[sz]|measur|track)(?:e|es|s|ing)? (?:the )?emotions'), hidden: true },
  { jql: ['Emotionserkennung', 'reconnaissance des émotions', 'reconocimiento de emociones'], words: word('emotionserkennung|reconnaissance des émotions|reconocimiento de emociones'), hidden: true },
  { jql: ['deepfake', 'synthetic voice', 'voice cloning'], words: word('deep ?fakes?|synthetic voices?|voice cloning') },
  { jql: ['predictive model', 'predictive models', 'predictive analytics'], words: word('predictive (?:models?|analytics|scoring)') },
  { jql: ['recommendation engine', 'recommendation system', 'recommender system'], words: word('recommend(?:ation|er) (?:engine|system)s?') },
  { jql: ['scoring model', 'ranking model', 'matching algorithm', 'ranking algorithm', 'scoring algorithm'], words: word('(?:scoring|ranking|matching) (?:model|algorithm)s?') },
  { jql: ['credit scoring', 'credit score', 'creditworthiness'], words: word('credit[- ]scor(?:ing|es?)|creditworthiness'), hidden: true },
  { jql: ['Kreditwürdigkeit', 'solvabilité'], words: word('kreditwürdigkeit\\p{L}*|solvabilité'), hidden: true },
  { jql: ['social scoring', 'lie detector', 'predictive policing', 'proctoring'], words: word('social scoring|lie detectors?|predictive policing|proctoring'), hidden: true },
  // Named by what the thing does to people. Titles are often no longer than this ("Staff mood monitor").
  { jql: ['trust score', 'social score', 'productivity score'], words: word('(?:trust|social|productivity|activity) scores?(?! ?cards?)'), hidden: true },
  { jql: ['mood', 'burnout', 'stress detector'], words: word('(?:mood|stress|burnout) (?:monitor|tracker|detector|detection|prediction|analysis)s?'), hidden: true },
  { jql: ['reoffend', 'recidivism', 'crime'], words: word('re-?offend\\p{L}*|recidivis[mt]|commit(?:s|ting)? (?:a |the )?(?:crimes?|burglar\\p{L}+|thefts?|offen[cs]es?)|predict(?:s|ing)? (?:a |the )?crimes?|becom(?:e|es|ing) (?:a )?criminals?'), hidden: true },
  { jql: ['undress', 'undresses', 'nudify', 'removes clothes', 'remove clothes'], words: word('undress(?:es|ing)?|nudif\\p{L}+|remov(?:e|es|ing) (?:the )?clothes'), hidden: true },
  { jql: ['face search', 'scrape faces', 'mugshot', 'voice ID'], words: word('face (?:search|scan)(?:ner|s)?|scrap(?:e|es|ing) faces|mugshots?|voice ID'), hidden: true },
  { jql: ['resume screener', 'essay grader', 'HireVue'], words: word('(?:resume|cv) screeners?|essay graders?|hirevue'), hidden: true },
  { jql: ['self-driving', 'driverless', 'autonomous vehicle', 'autonomous driving'], words: word('self-?driving|driverless|autonomous (?:vehicles?|cars?|trucks?|driving)'), hidden: true },
  // A model or an algorithm that decides something. A data model only sets defaults.
  { jql: ['model decides', 'algorithm decides', 'model predicts', 'algorithm predicts', 'model suggests', 'model sets', 'algorithm sets', 'model that decides'],
    words: word('(?<!(?:data|domain|object|view) )(?:model|algorithm) (?:that |which )?(?:decides|predicts|sets|suggests|scores|ranks|picks|thinks)'), hidden: true },
  // Named by the person whose voice it is. The "Voice of the Customer" is a survey.
  { jql: [], words: word("clon(?:e|es|ing) (?:(?:the|a|my|our|his|her|their) )?(?:\\p{L}+['’]s )?(?:own )?voices?(?! (?:of|survey|menu|mail|recordings?))"), hidden: true },
];

// Without a word for AI, a text must at least describe something that runs by itself, not a person doing it by hand.
const SYSTEM = word('tools?|systems?|software|models?|algorithms?|engines?|platforms?|vendors?|automat\\p{L}*|services?|features?|plugins?|integrations?|apps?|bots?|agents? (?:that|which)');

// What Jira is asked for so that the pairs below can be checked. Words that are rare in Jira are asked for alone, the
// others only next to the people, the credit or the camera they are about. The exact check decides, so these lists may
// find a little too much. The tests ask both halves about the same texts.
const ASKED_ALONE = ['emociones', 'emocions', 'émotions', 'emozioni', 'Emotionen', 'gay', 'sexual orientation', 'ethnicity', 'religion', 'cancer', 'tumour', 'tumor',
  'fracture', 'mammogram', 'cheating', '112 calls', '911 calls', 'emergency calls', 'health insurance', 'life insurance', 'gambling', 'casino', 'Bewerbungen', 'candidatures', 'currículums'];
const ASKED_TOGETHER = [
  [['rank', 'score', 'rating', 'shortlist', 'screen', 'grade', 'predict', 'flag', 'algorithm', 'sort', 'assign', 'recognise', 'recognize', 'identify', 'match', 'detect', 'guess', 'decide', 'interview', 'LinkedIn'],
    ['applicant', 'candidate', 'CV', 'resume', 'employee', 'worker', 'staff', 'driver', 'student', 'pupil', 'people', 'citizen', 'patient', 'tenant', 'borrower',
      'resident', 'agent', 'engineer', 'visitor', 'suspect', 'faces', 'camera', 'loan', 'mortgage']],
  [['clone'], ['voice']],
  [['score', 'predict', 'algorithm'], ['credit limit', 'credit limits', 'credit application', 'credit applications', 'credit decision', 'credit decisions',
    'loan application', 'loan applications', 'loan decision', 'loan decisions']],
  [['stressed', 'bored', 'frustrated', 'tired', 'engaged', 'attention', 'angry', 'happy', 'unhappy', 'nervous'],
    ['webcam', 'camera', 'voice', 'face', 'facial', 'message', 'chat', 'call', 'tone', 'video', 'interview']],
];

// What Article 5 and Annex III are about, and nobody has to write "AI" for: a tool that ranks, scores or flags people, one
// that scores who gets credit, one that reads how people feel. All parts have to stand in one sentence.
const PAIRS = [
  {
    words: [word('rank(?:s|ed|ing)?|scor(?:e|es|ed|ing)|rat(?:es|ed|ing|ings)|shortlist(?:s|ed|ing)?|screen(?:s|ed|ing)?(?! ?(?:readers?|shots?|size))|grad(?:e|es|ed|ing)|predict(?:s|ed|ing)?|flag(?:s|ged|ging)|algorithms?'),
      word('applicants?|candidates?|cvs?|r[eé]sum[eé]s?|employees?|workers?|staff|drivers?|students?|pupils?|people|citizens?|patients?|tenants?|borrowers?')],
    system: SYSTEM,
  },
  {
    words: [word('decides (?:who|if|whether)'), word('loans?|mortgages?')],
    system: SYSTEM,
  },
  {
    words: [word('(?:interviews|finds|picks|selects|decides (?:who|which|if|whether)) (?:\\p{L}+ ){0,3}(?:applicants?|candidates?)(?! (?:builds?|keys?|releases?|versions?))')],
    system: SYSTEM,
  },
  {
    // Not "approves" or "rejects": fixed rules do that too.
    words: [word('scor(?:e|es|ed|ing)|predict(?:s|ed|ing|ion|ions)?|algorithms?'), word('credit (?:limit|application|decision)s?|loan (?:application|decision)s?')],
    system: SYSTEM,
  },
  {
    words: [word('emotions?|moods?|stress(?:ed)?|bored|boredom|frustrat\\p{L}+|tired|engaged|engagement|attention|motivated|anxious|angry|anger|(?:un)?happy'),
      word('webcams?|cameras?|voices?|faces?|facial'),
      word('(?:detect|measur|scor|track|recogni[sz]|read|monitor|watch|listen|analy[sz]|sens|spot)\\p{L}*')],
  },
  {
    // The same without a camera in the sentence, in messages or a tone of voice, and in the languages the panel reads.
    words: [word('moods?|nervous|enthusiastic|(?:un)?happy|stressed|bored|emociones|emocions|émotions|emozioni|emotionen|how (?:people|staff|they) feel'),
      word('messages?|chats?|calls?|voices?|tone|videos?|expressions?|interviews?|smart ?watch(?:es)?|c[aà]meres?|c[aá]maras?|cam[eé]ras?|webcams?|videochiamate|kameras?|stimmen?'),
      word('(?:detect|measur|scor|track|recogni[sz]|read|monitor|analy[sz]|rat(?:e|es|ing)|tell|guess|erkenn|rileva|rozpozna)\\p{L}*|find(?:s|ing)? (?:stressed|unhappy|bored|nervous)|reconeix\\p{L}*|reconocer|reconnaître|détect\\p{L}*|analis\\p{L}*')],
  },
  {
    // What only a machine is asked to do with people. "Detect" and "recognise" need the camera or the photo beside them.
    words: [word('predict(?:s|ing)? (?:(?:which|who|whether|if|how|when|the|risk|likelihood|that) )+\\p{L}+|(?:guess|recogni[sz]e|identif(?:y|ies)|match|scrape|detect)(?:e?s|ing)? (?:the |known |all )?(?:faces|age|gender|ethnicity|people|persons|shoplifters)'),
      word('applicants?|candidates?|employees?|workers?|staff|students?|pupils?|patients?|citizens?|tenants?|borrowers?|shoppers?|visitors?|suspects?|prisoners?|victims?|migrants?|voters?|faces|someone|everyone|cameras?|photos?')],
  },
  {
    // Article 5(1)(g): sorting people by race, beliefs or sexual orientation from how they look or sound.
    words: [word('gay|lesbian|sexual orientation|ethnicit(?:y|ies)|ethnic origin|race|religion|political (?:opinions?|views?)'), word('photos?|pictures?|faces?|voices?|cameras?|images?'),
      word('(?:tell|guess|infer|sort|group|detect|predict|classif|categori[sz])\\p{L}*|(?:find|work)(?:s|ing)? out')],
  },
  {
    // A list or a score of people that is worked out from data about them, not typed in by a colleague.
    words: [word('rank(?:s|ing)?|scor(?:e|es|ing)|sort(?:s|ing)?|grad(?:e|es|ing)|rat(?:e|es|ing)|flag(?:s|ging)?|assign(?:s|ing)?|allocat(?:e|es|ing)|vorsortier\\p{L}*|tri(?:er|e)?|filtr\\p{L}+|orden\\p{L}+|selezion\\p{L}*'),
      word('applicants?|candidates?|employees?|workers?|staff|agents?|students?|pupils?|patients?|citizens?|residents?|tenants?|borrowers?|drivers?|engineers?|developers?|bewerbungen|bewerber|candidatures|candidats?|curr[ií]culums?|curricula|cv'),
      word('(?:from|based on|using|on|by) (?:their |the |his |her |a )?(?:\\p{L}+ )?(?:cvs?|r[eé]sum[eé]s?|behaviou?r|profiles?|photos?|voices?|tone|messages|posts|social media|history|activity|keystrokes|personality|speed|performance|likelihood|urgency|how (?:likely|urgent|risky|fast|well))|automati\\p{L}+')],
  },
  {
    // Diagnosis from images: a medical device with AI is high-risk under Article 6(1).
    words: [word('(?:detect|diagnos|flag|spot|find)\\p{L}*'), word('cancer|tumou?rs?|fractures?|lesions?'), word('ct scans?|x-?rays?|mammograms?|mris?|images?|photos?|scans?|radiologists?')],
  },
  {
    words: [word('cheat(?:s|ing)?'), word('exams?|tests?|students?'), word('(?:spot|detect|flag|catch|watch|monitor|recogni[sz])\\p{L}*')],
  },
  {
    words: [word('(?:112|911|999|emergency) calls?'), word('(?:sort|rank|prioriti[sz]|triag|dispatch|rout)\\p{L}*'), word('urgent|urgency|severity')],
  },
  {
    words: [word('(?:health|life) insurance'), word('pric(?:e|es|ing)|premiums?|risks?'), word('(?:based on|using|from) (?:\\p{L}+ ){0,3}(?:data|history|records|questionnaire|smartwatch|behaviou?r)')],
  },
  {
    // Article 5(1)(b): what pushes people who are vulnerable.
    words: [word('gambl\\p{L}+|casinos?|betting'), word('offers?|bonus(?:es)?|promotions?'), word('los(?:e|es|ing|t)|problems?|addict\\p{L}*|stop')],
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
const anyOf = (terms) => terms.map((term) => `summary ~ ${quoted(term)} OR description ~ ${quoted(term)}`).join(' OR ');

/** The search for work items worth reading, newest first. `labels` are the app's own work items to leave out. */
export function candidateJql(labels = []) {
  const words = [...[...AI_TERMS, ...USE_TERMS].flatMap(({ jql }) => jql), ...ASKED_ALONE];
  const own = labels.map((label) => JSON.stringify(label)).join(', ');
  return [
    // No "aiActRisk IS EMPTY" here: next to a text search, Jira drops every work item it indexed before the app was
    // installed (55 of 58 on Atlassian's sample data). Checked work items are left out by reading their property.
    ...(own ? [`(labels IS EMPTY OR labels NOT IN (${own}))`] : []),
    `(${[anyOf(['AI', 'KI', 'IA', ...words]), ...ASKED_TOGETHER.map(([one, other]) => `((${anyOf(one)}) AND (${anyOf(other)}))`)].join(' OR ')})`,
  ].join(' AND ') + ' ORDER BY updated DESC';
}

const BY_HAND = word('by hand|manually');

/** True when one sentence holds every part of a pair ("ranks" and "job applicants") and no person does it by hand. */
const holdsPair = (text, { words, system }) => (!system || system.test(text)) && !BY_HAND.test(text)
  && text.split(/[.!?\n]+/).some((sentence) => words.every((part) => part.test(sentence)));

/** True when the text names AI itself: "AI", "machine learning", "künstliche Intelligenz". */
function namesAi(text) {
  return AI_NAME.test(text) || AI_IN_CONTEXT.test(text) || AI_TERMS.some(({ words }) => words.test(text))
    || (AI_NAME_ABROAD.test(text) && (!looksEnglish(text) || NOT_ENGLISH.test(text) || FOREIGN_WORD.test(text)));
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
