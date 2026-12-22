// Runs the law on one work item for the backlog X-ray and decides whether it is a finding: an AI system the AI Act says
// something about, with the words in the text that show it. Every verdict comes from the ActPath engine; this file only
// chooses what is worth a person's time. A wrong finding costs trust, so doubt never becomes a verdict: it is asked.
import { holds, MAX_QUOTE, quoteAround, sentenceBounds } from '../frontend/features/sentence.js';
import { mentionsAiSystem, saysNoAi } from '../screening.js';
import { aiSignal } from './terms.js';

/** Verdicts that bring more than the general duties, most serious first. */
const SERIOUS = ['PROHIBITED', 'HIGH-RISK', 'GPAI', 'TRANSPARENCY'];
// Which provision carries each verdict, so the quote shown is the one that decided it (a text can trigger several).
const DECIDED_BY = {
  PROHIBITED: /^Article 5(?!\d)/, 'HIGH-RISK': /^(?:Annex III|Article 6\(1\))/, GPAI: /^Article 53/, TRANSPARENCY: /^Article 50/,
};
// Facts of the engine that can lead beyond the general duties (named in api/forge.py: _FLAG_PROVISION, _understood).
const REGULATED_FACT = /^(?:Annex III \d|Article 5: |direct human interaction|generates synthetic content|emotion recognition|biometric categorisation|provides gpai model|annex i product)/;
// Questions that say no AI system may be in use at all (api/forge.py: NO_AI_QUESTION, NOT_REAL_QUESTION).
const NO_SYSTEM_QUESTIONS = new Set(['ai_system', 'real_system']);
const MAX_ANSWERS = 3;
// The engine can recognise a listed use by its meaning, without a word it could quote, and then asks which one it is
// (api/forge.py, annex_iii_area). Only the uses it finds more likely than not are offered.
const AREA_QUESTION = 'annex_iii_area';
const SCOPE_QUESTION = 'scope_exclusion';
const LIKELY = 0.5;

// Annex III point 1(a) leaves out biometric verification "the sole purpose of which is to confirm that a specific natural
// person is the person he or she claims to be" (src/legal/annex-iii.js). The engine reads "facial recognition" as 1(a) also
// in a text about logging in, so such a text gets the Act's own question instead of a high-risk verdict.
const CONFIRMS_IDENTITY = /\b(?:authenticat\w*|log[- ]?ins?|logging in|sign[- ]?ins?|signing in|unlock\w*|verif(?:y|ies|ication)|passwords?|passcodes?|face id)\b/i;
const FINDS_PEOPLE = /\b(?:identif(?:y|ies|ying|ication)|watch ?lists?|crowds?|cctv|passers?-?by|visitors?|shoplifters?|suspects?|surveillance|streets?|stadiums?)\b/i;
const IDENTIFICATION = '1(a)';
const VERIFICATION = {
  questionId: 'biometric_verification',
  question: 'Does it only confirm that people are who they claim to be, for example when they log in?',
};

const seriousness = ({ result }) => { const at = SERIOUS.indexOf(result.verdict.label); return at < 0 ? SERIOUS.length : at; };
const bySeriousness = (cases) => [...cases].sort((a, b) => seriousness(a) - seriousness(b));

// Words the engine reads as a listed use that mean something else in most backlogs: a release candidate, "a report for our
// team", the risk of a cloud migration. On these points a finding needs one of the words that settle it, anywhere in the text.
const SETTLES = {
  '4(a)': /\b(?:applicants?|applications?|applying|cvs?|r[eé]sum[eé]s?|recruit\w*|hir(?:e|es|ed|ing)|interview\w*|vacanc\w+|shortlist\w*|talent|jobs?)\b/i,
  '4(b)': /\b(?:perform\w*|productiv\w*|promot(?:e|es|ed|ion|ions)|terminat\w*(?! (?:clauses?|notices?|fees?|dates?))|dismiss\w*|monitor\w*|track\w*|watch\w*|surveil\w*|evaluat\w*|apprais\w*|rat(?:e|es|ed|ing|ings)|scor(?:e|es|ed|ing)|rank\w*|shifts?|allocat\w*|assign\w*|behaviou?r\w*|attendance|pay|salar\w+|bonus\w*)\b/i,
  '7(b)': /\b(?:borders?|visas?|asylum|migrants?|refugees?|immigra\w+|travell?ers?|passengers?|passports?|entry|irregular)\b/i,
};
// A use the engine only knows by its meaning, without a word it could quote, has to show what it is about: "triage support
// tickets by urgency" is no emergency call, "add the AI servers to our insurance" no life insurance, and "legal risks of the
// AI rollout" no court. Points of the same kind share their words.
const PEOPLE_SEEN = /\b(?:biometric\w*|fac(?:e|es|ial)|fingerprints?|iris|voices?|gait|emotion\w*|moods?|feel\w*|cameras?|cctv|webcams?|photos?|video\w*|recogni[sz]\w*|stress\w*|smil\w*|expressions?)\b/i;
const LEARNING = /\b(?:students?|pupils?|learners?|trainees?|apprentices?|teachers?|schools?|universit\w*|colleges?|courses?|essays?|homework|grad(?:e|es|ing)|cheat\w*|proctor\w*|admissions?)\b/i;
const POLICE = /\b(?:police|crim\w+|offenders?|offen[cs]es?|suspects?|victims?|law enforcement|polygraphs?|lie detect\w*|prosecut\w*|detectives?|forensic\w*)\b/i;
const BORDERS = /\b(?:borders?|visas?|asylum|migrants?|refugees?|immigra\w+|travell?ers?|passengers?|passports?|residence permits?|customs)\b/i;
const ABOUT = {
  '1(a)': PEOPLE_SEEN, '1(b)': PEOPLE_SEEN, '1(c)': PEOPLE_SEEN,
  '2': /\b(?:critical|electricity|power (?:grids?|plants?|stations?)|grids?|gas|water|heating|traffic|roads?|rail\w*|trains?|dams?|substations?|utilit(?:y|ies)|telecom\w*)\b/i,
  '3(a)': LEARNING, '3(b)': LEARNING, '3(c)': LEARNING, '3(d)': LEARNING,
  '4(b)': /\b(?:employees?|staff|workers?|workforce|personnel|colleagues?|engineers?|drivers?|salar\w+|bonus\w*|pay|shifts?|sick)\b/i,
  '5(a)': /\b(?:benefits?|welfare|social|public|allowances?|pensions?|housing|subsid\w+|claimants?|eligib\w*|citizens?|healthcare|disab\w+)\b/i,
  '5(b)': /\b(?:loans?|mortgages?|creditworth\w*|credit (?:scor\w*|risks?|ratings?|limits?|checks?|applications?|decisions?|histor\w*|lines?)|(?:gets?|gives?|grant\w*|offer\w*|refus\w*|extend\w*|on) credit|lend\w*|borrow\w*|overdrafts?|instal?lments?|pay(?:ing)? later|repay\w*|affordability|debts?|debtors?)\b/i,
  '5(c)': /\b(?:life|health|medical|patients?|disab\w+|illness\w*|premiums?|policyholders?|insured|underwrit\w*)\b/i,
  '5(d)': /\b(?:112|911|999|emergency (?:calls?|services?|rooms?|departments?|care)|ambulances?|fire ?(?:fighters?|brigades?|departments?)|police|patients?|rescue|first aid|hospitals?)\b/i,
  '6(a)': POLICE, '6(b)': POLICE, '6(c)': POLICE, '6(d)': POLICE, '6(e)': POLICE,
  '7(a)': BORDERS, '7(b)': BORDERS, '7(c)': BORDERS, '7(d)': BORDERS,
  '8(a)': /\b(?:courts?|judges?|judicia\w*|tribunals?|magistrates?|arbitrat\w*|mediat(?:ors?|ion)|case law|rulings?|lawsuits?|dispute resolution|justice)\b/i,
  '8(b)': /\b(?:elections?|electoral|referend\w*|voters?|voting|politic\w*|ballots?)\b/i,
};
// Two more things the engine knows by their meaning, without a word it could quote: a model of one's own that others build
// on, and an AI that people talk to. It says the same of an LLM used as a judge and of drafts that a colleague sends, so
// the text itself has to say that the model is made or given away, or that the AI answers questions.
const BY_MEANING = [
  { fact: 'provides gpai model', label: 'GPAI', provision: 'Article 53 (general-purpose AI model)',
    shows: /\b(?:(?:pre-?)?train(?:s|ed|ing)?(?! data\b)|(?:our|own) (?:\w+ )?(?:foundation|general[- ]purpose)|open[- ]weights?|weights|licen[cs](?:e|es|ing) (?:our|the|it|this|its)|proprietary|our own|anyone can|other (?:companies|businesses|developers)|others (?:to |can |may |will )?(?:build|integrate|use))\b/i },
  { fact: 'direct human interaction', label: 'TRANSPARENCY', provision: 'Article 50(1)',
    shows: /\banswer(?:s|ing)\b[^.!?\n]{0,40}\bquestions?\b|\bquestions?\b[^.!?\n]{0,40}\banswered by\b/i },
];
const pointOf = (words) => /^Annex III (?:point )?(\d\([a-z]\))/.exec(words ?? '')?.[1];
const fits = (point, text) => (ABOUT[point] ?? SETTLES[point])?.test(text) ?? true;
const knownByMeaning = ({ system }, text) => BY_MEANING.filter(({ fact, shows }) => shows.test(text) && system?.understood?.some((one) => one.fact === fact));

/** Whether the first answer of the engine points to a rule beyond the general duties, by words or by meaning. */
function hasHint({ candidate_uses: uses = [], system }, text) {
  return uses.some(({ confidence, point_code: point }) => confidence >= LIKELY && fits(point, text)) || knownByMeaning({ system }, text).length > 0
    || (system?.understood ?? []).some(({ fact, phrase }) => REGULATED_FACT.test(fact)
      && (holds(text, phrase) || /^Article 5: /.test(fact) || (pointOf(fact) && fits(pointOf(fact), text))));
}

const settled = ({ provision }, text) => SETTLES[/^Annex III point (\S+)/.exec(provision ?? '')?.[1]]?.test(text) ?? true;

/**
 * The trigger that decided a verdict beyond the general duties: { phrase, provision }. Null for any other verdict, and for
 * one that names neither words nor a provision: there is nothing to show a colleague. The engine does not name the words
 * for every practice of Article 5 (untargeted scraping of faces, for one); then its other words stand. A verdict read by
 * its meaning, or confirmed by the person (`isAnswered`), still is a verdict: its phrase is empty.
 */
function decisive(result, text, { annex_iii_points: confirmed = [] } = {}, isAnswered = false) {
  const { verdict } = result;
  const carries = DECIDED_BY[verdict.label];
  if (!carries) return null;
  const isBanned = verdict.label === 'PROHIBITED';
  const triggers = (verdict.triggers ?? []).filter((trigger) => settled(trigger, text));
  const literal = triggers.filter(({ phrase }) => holds(text, phrase));
  const fitting = triggers.filter(({ provision }) => carries.test(provision ?? ''));
  const quoted = literal.find((trigger) => fitting.includes(trigger));
  if (quoted) return quoted;
  if (isBanned && literal.length) return { phrase: literal[0].phrase, provision: 'Article 5' };
  const provision = fitting[0]?.provision ?? (confirmed[0] ? `Annex III point ${confirmed[0]}` : isBanned ? 'Article 5'
    : knownByMeaning(result, text).find(({ label }) => label === verdict.label)?.provision ?? null);
  return provision || isAnswered ? { phrase: '', provision } : null;
}

/** Making posts and videos about AI is a person's work, not a system that generates content (Article 50(2) and (4)). */
function isPeopleWork({ provision, phrase }, text) {
  if (!/^Article 50\([24]\)$/.test(provision ?? '') || !phrase) return false;
  const at = text.toLowerCase().indexOf(phrase.toLowerCase());
  const { from, to } = sentenceBounds(text, at, at + phrase.length);
  return !aiSignal(text.slice(from, to));
}

/** The sentence that made the text worth checking, for a finding without a phrase to point at. */
function tellingSentence(item) {
  const sentences = `${item.body ?? ''}\n${item.summary}`.split(/(?<=[.!?])\s+|\n+/).filter((sentence) => sentence.trim());
  const sentence = sentences.find((part) => aiSignal(part)) ?? sentences[0] ?? '';
  return sentence.length <= MAX_QUOTE ? sentence : `${sentence.slice(0, MAX_QUOTE).replace(/\S*$/, '').trimEnd()} …`;
}

/** The engine's own question about the listed use, with the likely answers. Null when none is likely. */
function askArea(item, { question, candidate_uses: uses = [] }, about) {
  const likely = uses.filter(({ confidence, point_code: point }) => confidence >= LIKELY && fits(point, item.text)).map(({ point_code: point }) => point);
  if (!likely.length) return null;
  return {
    // Every use listed in Annex III is high-risk under Article 6(2), unless the exception of Article 6(3) applies.
    outcome: 'question', label: 'HIGH-RISK', ...about, questionId: question.id, question: question.question,
    quote: { before: tellingSentence(item), phrase: '', after: '', provision: `Annex III point ${likely[0]}` },
    answers: question.options.filter(({ value }) => value === 'none' || likely.includes(value)).map(({ label, facts }) => ({ answer: label, facts })),
  };
}

/** The part of a result the list needs. The full result stays here and is made again before anything is saved. */
const brief = (result) => ({ label: result.verdict.label, plainLabel: result.verdict.plain_label ?? null, dutyCount: result.duty_count ?? 0, dutyIds: result.duty_ids ?? [] });

/** Annex III points as the two answers to the verification question: without point 1(a), or confirmed with it. */
function verificationAnswers(result) {
  const others = (result.system?.annex_iii_points ?? []).map(({ point_code: code }) => code).filter((code) => code !== IDENTIFICATION);
  return [
    { answer: 'Yes, only that', facts: { annex_iii_points: others } },
    { answer: 'No, it also finds out who someone is', facts: { annex_iii_points: [IDENTIFICATION, ...others] } },
  ];
}

/**
 * Answer an open question every way it offers, so the X-ray knows whether any of the answers matters. An answer can lead
 * to one more question ("Only for research?", then who builds it); those answers are tried too and marked `deeper`.
 */
async function tryAnswers(question, facts, ask, followOn = true) {
  // Whoever provides a general-purpose model says so; as an answer for every other text it would only raise alarm.
  const options = (question?.options ?? []).filter((option) => option.facts && !option.facts.provides_gpai_model).slice(0, MAX_ANSWERS);
  return Promise.all(options.map(async ({ label, facts: answer }) => {
    const known = { ...facts, ...answer };
    const result = await ask(known);
    if (result?.status === 'classified' && result.verdict) return { answer: label, facts: answer, cases: [{ known, result }] };
    const next = followOn && !NO_SYSTEM_QUESTIONS.has(result?.question?.id) ? await tryAnswers(result?.question, known, ask, false) : [];
    return { answer: label, facts: answer, cases: next.flatMap(({ cases }) => cases.map((one) => ({ ...one, deeper: true }))) };
  }));
}

/**
 * The words to show for a verdict. A title alone is a poor witness ("Hiring assistant"), so when the phrase only stands
 * there, the engine reads the description by itself; its words are used if they lead to the same verdict and provision.
 */
async function wordsFor(trigger, item, { known, result }, ask) {
  if (!trigger.phrase) return { before: tellingSentence(item), phrase: '', after: '', provision: trigger.provision };
  const body = item.body ?? '';
  const inBody = quoteAround(body, trigger.phrase);
  if (inBody) return { ...inBody, provision: trigger.provision };
  if (body.trim()) {
    try {
      const again = await ask(known, body);
      const words = again.verdict?.label === result.verdict.label ? decisive(again, body) : null;
      if (words?.phrase && words.provision === trigger.provision) return { ...quoteAround(body, words.phrase), provision: trigger.provision };
    } catch { /* The words in the title still are the words that decided. */ }
  }
  return { ...quoteAround(item.text, trigger.phrase), provision: trigger.provision };
}

/**
 * Check one work item. The outcome is one of:
 * - finding: a verdict beyond the general duties, with the `quote` that decided it. When the text does not say who builds
 *   the AI, `answers` holds the verdict for each role and the most serious one is on top.
 * - question: one of the possible `answers` would bring such a verdict, so a person has to answer `question` first.
 * - general: AI, but nothing in the text leads beyond the general duties.
 * - no-ai: the text says there is no AI system, or none in use.
 * - unrelated: nothing in the text points to an AI system.
 * The first three carry `titleOnly` when there is no description.
 * @param {{ summary: string, body: string, text: string }} item `text` is what the panel classifies
 * @param {{ classify: Function, buildRequest: Function }} helpers
 * @param {Record<string, any>} [facts] what the person answered already, as in the panel (role, annex_iii_points, ...)
 */
export async function checkWorkItem(item, { classify, buildRequest }, facts = {}) {
  const signal = aiSignal(item.text);
  // The same text must not be a finding here and "No AI system described" in the panel (some tickets about code).
  if (!signal || !mentionsAiSystem(item.text)) return { outcome: 'unrelated' };
  const { saysAi } = signal;
  if (saysNoAi(item.text)) return { outcome: 'no-ai' };
  // A title alone says little, so every result tells when there was no more than that.
  const titleOnly = item.body?.trim() ? {} : { titleOnly: true };
  const general = { outcome: 'general', ...titleOnly };
  const ask = (known, description = item.text) => classify(buildRequest({ description, answers: known }));
  const first = await ask(facts);
  const role = first.system?.role ?? null;

  const question = first.status === 'classified' ? null : first.question;
  let options = null;
  if (first.status !== 'classified') {
    if (NO_SYSTEM_QUESTIONS.has(question?.id)) return { outcome: 'no-ai' };
    if (question?.id === AREA_QUESTION) return askArea(item, first, { saysAi, ...titleOnly }) ?? general;
    // Without a hint at a rule, from the engine or confirmed by the person, no answer can change the outcome, so asking
    // every way would only cost time. A question about the scope of the Act comes before the engine names any fact.
    if (!facts.annex_iii_points?.length && question?.id !== SCOPE_QUESTION && !hasHint(first, item.text)) return general;
    options = await tryAnswers(question, facts, ask);
  }

  const cases = options ? options.flatMap((option) => option.cases) : [{ known: facts, result: first }];
  const top = bySeriousness(cases.map((one) => ({ ...one, trigger: decisive(one.result, item.text, one.known, Object.keys(facts).length > 0) }))
    .filter(({ trigger }) => trigger && (role || !isPeopleWork(trigger, item.text))))[0];
  const answers = options?.map(({ answer, facts: given, cases: behind }) => ({ answer, facts: given, ...(behind.length ? brief(bySeriousness(behind)[0].result) : {}) }));
  if (!top) {
    // An open question stays with the result: a person who wants it in the register has to answer it first.
    const plain = cases.length > 0 && cases.every((one) => seriousness(one) === SERIOUS.length);
    return { ...general, ...(plain ? { ...brief(cases[0].result), role, answers } : {}) };
  }

  const quote = await wordsFor(top.trigger, item, top, ask);
  const found = { ...brief(top.result), role, saysAi, ...titleOnly, quote };
  if (quote.provision === `Annex III point ${IDENTIFICATION}` && !facts.annex_iii_points
    && CONFIRMS_IDENTITY.test(item.text) && !FINDS_PEOPLE.test(item.text)) {
    return { outcome: 'question', ...found, ...VERIFICATION, answers: verificationAnswers(top.result) };
  }
  if (!options) return { outcome: 'finding', ...found };
  // Only the role may stay open in a finding, because the screen shows what each role would mean. All else is asked.
  const settled = question.id === 'role' && options.every(({ cases: behind }) => behind.length === 1 && !behind[0].deeper);
  return settled ? { outcome: 'finding', ...found, answers }
    : { outcome: 'question', ...found, questionId: question.id, question: question.question, answers };
}
