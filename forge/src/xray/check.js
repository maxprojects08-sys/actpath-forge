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
const seriousness = (label) => { const at = SERIOUS.indexOf(label); return at < 0 ? SERIOUS.length : at; };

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
 * The trigger that decided a verdict, or null when the engine has no words from the text to show for it. The engine does
 * not name the words for every practice of Article 5 (untargeted scraping of faces, for one); then its other words stand.
 */
function decisive(result, text) {
  const { label, triggers = [] } = result?.verdict ?? {};
  const literal = triggers.filter(({ phrase }) => holds(text, phrase));
  return literal.find(({ provision }) => DECIDED_BY[label]?.test(provision ?? ''))
    ?? (label === 'PROHIBITED' && literal.length ? { phrase: literal[0].phrase, provision: 'Article 5' } : null);
}

/** Making posts and videos about AI is a person's work, not a system that generates content (Article 50(2)). */
function isPeopleWork({ provision, phrase }, text) {
  if (provision !== 'Article 50(2)') return false;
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
function askArea(item, { question, candidate_uses: uses = [] }) {
  const likely = uses.filter(({ confidence }) => confidence >= LIKELY).map(({ point_code: code }) => code);
  if (!likely.length) return null;
  return {
    // Every use listed in Annex III is high-risk under Article 6(2), unless the exception of Article 6(3) applies.
    outcome: 'question', label: 'HIGH-RISK', questionId: question.id, question: question.question,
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

/** Answer an open question every way it offers, so the X-ray knows whether any of the answers matters. */
async function tryAnswers(question, request, classify) {
  // Whoever provides a general-purpose model says so; as an answer for every other text it would only raise alarm.
  const options = (question?.options ?? []).filter(({ facts }) => facts && !facts.provides_gpai_model).slice(0, MAX_ANSWERS);
  const tried = await Promise.all(options.map(async ({ label, facts }) => {
    const { role, ...answers } = facts;
    const answered = {
      ...request, ...(role ? { role } : {}),
      ...(Object.keys(answers).length ? { answers: { ...request.answers, ...answers } } : {}),
    };
    return { answer: label, facts, request: answered, result: await classify(answered) };
  }));
  return tried.filter(({ result }) => result?.status === 'classified' && result.verdict);
}

/**
 * The words to show for a verdict. A title alone is a poor witness ("Hiring assistant"), so when the phrase only stands
 * there, the engine reads the description by itself; its words are used if they lead to the same verdict and provision.
 */
async function wordsFor(trigger, item, { request, label }, classify) {
  if (!trigger.phrase) return { before: tellingSentence(item), phrase: '', after: '', provision: trigger.provision };
  const body = item.body ?? '';
  const inBody = quoteAround(body, trigger.phrase);
  if (inBody) return { ...inBody, provision: trigger.provision };
  if (body.trim()) {
    try {
      const again = await classify({ ...request, description: body });
      const words = again.verdict?.label === label ? decisive(again, body) : null;
      if (words?.provision === trigger.provision) return { ...quoteAround(body, words.phrase), provision: trigger.provision };
    } catch { /* The words in the title still are the words that decided. */ }
  }
  return { ...quoteAround(item.text, trigger.phrase), provision: trigger.provision };
}

/**
 * Check one work item. The outcome is one of:
 * - finding: a verdict beyond the general duties, with the `quote` that decided it. When the text does not say who builds
 *   the AI, `answers` holds the verdict for each role and the most serious one is on top.
 * - question: one of the possible `answers` would bring such a verdict, so a person has to answer `question` first.
 * - general: AI, but no words in the text lead beyond the general duties.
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
  const request = buildRequest({ description: item.text, answers: facts });
  const first = await classify(request);
  const question = first.question ?? null;
  if (first.status !== 'classified' && NO_SYSTEM_QUESTIONS.has(question?.id)) return { outcome: 'no-ai' };

  if (question?.id === AREA_QUESTION) return { saysAi, ...(askArea(item, first) ?? { outcome: 'general' }) };

  let cases = [{ request, result: first }];
  // A use the person confirmed needs no words in the text to stand on.
  const confirmed = facts.annex_iii_points?.length ? { phrase: '', provision: `Annex III point ${facts.annex_iii_points[0]}` } : null;
  if (first.status !== 'classified') {
    // Without a regulated fact in the text no answer can change the outcome, so asking every way would only cost time.
    const regulated = (first.system?.understood ?? []).some(({ fact, phrase }) => REGULATED_FACT.test(fact) && holds(item.text, phrase));
    if (!regulated && !confirmed) return { outcome: 'general' };
    cases = await tryAnswers(question, request, classify);
  }
  const roleKnown = Boolean(first.system?.role);
  const top = cases
    .map((option) => ({ ...option, trigger: decisive(option.result, item.text) ?? (option.result.verdict.label === 'HIGH-RISK' ? confirmed : null) }))
    .filter(({ trigger }) => trigger && (roleKnown || !isPeopleWork(trigger, item.text)))
    .sort((a, b) => seriousness(a.result.verdict.label) - seriousness(b.result.verdict.label))[0];
  if (!top) return { outcome: 'general', ...(first.verdict ? { ...brief(first), role: first.system?.role ?? null } : {}) };

  const { label } = top.result.verdict;
  const quote = await wordsFor(top.trigger, item, { request: top.request, label }, classify);
  const found = { ...brief(top.result), role: first.system?.role ?? null, saysAi, quote };
  if (quote.provision === `Annex III point ${IDENTIFICATION}` && !facts.annex_iii_points
    && CONFIRMS_IDENTITY.test(item.text) && !FINDS_PEOPLE.test(item.text)) {
    return { outcome: 'question', ...found, ...VERIFICATION, answers: verificationAnswers(top.result) };
  }
  if (first.status === 'classified') return { outcome: 'finding', ...found };
  const answers = cases.map(({ answer, facts, result }) => ({ answer, facts, ...brief(result) }));
  return question.id === 'role'
    ? { outcome: 'finding', ...found, answers }
    : { outcome: 'question', ...found, questionId: question.id, question: question.question, answers };
}
