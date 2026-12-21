// Runs the law on one work item for the backlog X-ray and decides whether it is a finding: an AI system the AI Act says
// something about, with the words in the text that show it. Every verdict comes from the ActPath engine; this file only
// chooses what is worth a person's time. A wrong finding costs trust, so doubt never becomes a verdict: it is asked.
import { saysNoAi } from '../screening.js';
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
const MAX_QUOTE = 180;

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

const holds = (text, phrase) => Boolean(phrase) && text.toLowerCase().includes(String(phrase).toLowerCase());
const seriousness = ({ result }) => { const at = SERIOUS.indexOf(result.verdict.label); return at < 0 ? SERIOUS.length : at; };
const bySeriousness = (cases) => [...cases].sort((a, b) => seriousness(a) - seriousness(b));

// A sentence ends at a line break or a full stop, also when the space after it is missing ("help flows.This leads").
const SENTENCE_END = /(?:[.!?]+(?=\s|$)|(?<=\p{Ll})[.!?](?=\p{Lu}))|\n+/gu;

/** Where the sentence around text[at..end] starts and stops, with its closing mark. */
function sentenceBounds(text, at, end) {
  const ends = [...text.matchAll(SENTENCE_END)].map((edge) => ({ mark: edge.index, next: edge.index + edge[0].length, line: edge[0].startsWith('\n') }));
  const before = ends.filter(({ next }) => next <= at).at(-1);
  const after = ends.find(({ mark }) => mark >= end);
  const from = before?.next ?? 0;
  return { from: from + text.slice(from, at).search(/\S|$/), to: after ? (after.line ? after.mark : after.next) : text.length };
}

/**
 * The sentence around a matched phrase in three parts, so the screen can set the phrase in bold. A long sentence is cut
 * between words on either side. Always the work item's own words. Null when the phrase is not in the text.
 */
export function quoteAround(text, phrase, max = MAX_QUOTE) {
  if (!holds(text, phrase)) return null;
  const at = text.toLowerCase().indexOf(phrase.toLowerCase());
  const end = at + phrase.length;
  let { from, to } = sentenceBounds(text, at, end);
  const room = Math.max(max - phrase.length, 0);
  const left = Math.min(at - from, Math.max(Math.floor(room / 2), room - (to - end)));
  const right = Math.min(to - end, room - left);
  const cut = { left: at - from > left, right: to - end > right };
  if (cut.left) from = at - left + (text.slice(at - left, at).search(/\s/) + 1);
  if (cut.right) to = end + text.slice(end, end + right).replace(/\S*$/, '').trimEnd().length;
  return { before: `${cut.left ? '… ' : ''}${text.slice(from, at)}`, phrase: text.slice(at, end), after: `${text.slice(end, to)}${cut.right ? ' …' : ''}` };
}

/**
 * The trigger that decided a verdict beyond the general duties: { phrase, provision }. Null for any other verdict.
 * The engine does not name the words for every practice of Article 5 (untargeted scraping of faces, for one); then its
 * other words stand. A verdict without words from the text has an empty phrase, for example when the person confirmed the
 * listed use: it still is a verdict.
 */
function decisive({ verdict }, text, { annex_iii_points: confirmed = [] } = {}) {
  const carries = DECIDED_BY[verdict.label];
  if (!carries) return null;
  const { triggers = [] } = verdict;
  const literal = triggers.filter(({ phrase }) => holds(text, phrase));
  const fitting = triggers.filter(({ provision }) => carries.test(provision ?? ''));
  return literal.find((trigger) => fitting.includes(trigger))
    ?? (verdict.label === 'PROHIBITED' && literal.length ? { phrase: literal[0].phrase, provision: 'Article 5' } : null)
    ?? { phrase: '', provision: fitting[0]?.provision ?? (confirmed[0] ? `Annex III point ${confirmed[0]}` : null) };
}

/** Making posts and videos about AI is a person's work, not a system that generates content (Article 50(2)). */
function isPeopleWork({ provision, phrase }, text) {
  if (provision !== 'Article 50(2)' || !phrase) return false;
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
function askArea(item, { question, candidate_uses: uses = [] }, saysAi) {
  const likely = uses.filter(({ confidence }) => confidence >= LIKELY).map(({ point_code: code }) => code);
  if (!likely.length) return null;
  return {
    // Every use listed in Annex III is high-risk under Article 6(2), unless the exception of Article 6(3) applies.
    outcome: 'question', label: 'HIGH-RISK', saysAi, questionId: question.id, question: question.question,
    quote: { before: tellingSentence(item), phrase: '', after: '', provision: `Annex III point ${likely[0]}` },
    answers: question.options.filter(({ value }) => value === 'none' || likely.includes(value)).map(({ label, facts }) => ({ answer: label, facts })),
  };
}

/** The part of a result the list needs. The full result stays here and is made again before anything is saved. */
const brief = (result) => ({ label: result.verdict.label, plainLabel: result.verdict.plain_label ?? null, dutyCount: result.duty_count ?? 0 });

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
 * - general: AI, but nothing in the text leads beyond the general duties. `titleOnly` when there is no description.
 * - no-ai: the text says there is no AI system, or none in use.
 * - unrelated: nothing in the text points to an AI system.
 * @param {{ summary: string, body: string, text: string }} item `text` is what the panel classifies
 * @param {{ classify: Function, buildRequest: Function }} helpers
 * @param {Record<string, any>} [facts] what the person answered already, as in the panel (role, annex_iii_points, ...)
 */
export async function checkWorkItem(item, { classify, buildRequest }, facts = {}) {
  const signal = aiSignal(item.text);
  if (!signal) return { outcome: 'unrelated' };
  const { saysAi } = signal;
  if (saysNoAi(item.text)) return { outcome: 'no-ai' };
  // A title alone says little, so the list of work items without a finding tells which ones had no more than that.
  const general = { outcome: 'general', ...(item.body?.trim() ? {} : { titleOnly: true }) };
  const ask = (known, description = item.text) => classify(buildRequest({ description, answers: known }));
  const first = await ask(facts);
  const role = first.system?.role ?? null;

  const question = first.status === 'classified' ? null : first.question;
  let options = null;
  if (first.status !== 'classified') {
    if (NO_SYSTEM_QUESTIONS.has(question?.id)) return { outcome: 'no-ai' };
    if (question?.id === AREA_QUESTION) return askArea(item, first, saysAi) ?? general;
    // Without a regulated fact, in the text or confirmed by the person, no answer can change the outcome, so asking every
    // way would only cost time. A question about the scope of the Act comes before the engine names any fact.
    const regulated = facts.annex_iii_points?.length || question?.id === SCOPE_QUESTION
      || (first.system?.understood ?? []).some(({ fact, phrase }) => REGULATED_FACT.test(fact) && holds(item.text, phrase));
    if (!regulated) return general;
    options = await tryAnswers(question, facts, ask);
  }

  const cases = options ? options.flatMap((option) => option.cases) : [{ known: facts, result: first }];
  const top = bySeriousness(cases.map((one) => ({ ...one, trigger: decisive(one.result, item.text, one.known) }))
    .filter(({ trigger }) => trigger && (role || !isPeopleWork(trigger, item.text))))[0];
  const answers = options?.map(({ answer, facts: given, cases: behind }) => ({ answer, facts: given, ...(behind.length ? brief(bySeriousness(behind)[0].result) : {}) }));
  if (!top) {
    // An open question stays with the result: a person who wants it in the register has to answer it first.
    const plain = cases.length > 0 && cases.every((one) => seriousness(one) === SERIOUS.length);
    return { ...general, ...(plain ? { ...brief(cases[0].result), role, answers } : {}) };
  }

  const quote = await wordsFor(top.trigger, item, top, ask);
  const found = { ...brief(top.result), role, saysAi, quote };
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
