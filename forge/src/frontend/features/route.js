// "Route through the AI Act", the model behind the map: which questions of the Act a classified text passes, where the
// verdict is decided, and the words on both sides. Pure: no React, no Forge, no clock. Everything comes from the
// engine's answer; nothing is classified here.
//
// The order of the stations is the order of the Act, and it is also true to the engine:
// - "not an AI system" and an Article 2 exclusion end the check before anything else is read (api/forge.py, forge_classify);
// - a banned practice stops the product and high-risk checks (actpath/graph_audit.py: `not selected_practices`);
// - Annex I and Annex III each make a system high-risk, and Article 6(3) can only lift Annex III (actpath/audit.py);
// - Article 50 and the model duties are checked in every case and come on top (actpath/graph_audit.py). Only the badge of
//   a model provider goes before high-risk (actpath/presentation.py, verdict_for_result).
import { displayLabel, factSource, plural } from '../components/model.js';
import { verdictLine } from './lines.js';
import { emphasise, lawQuote, LOOKED_FOR, provisionLabel } from './routeLaw.js';
import { quoteAround, sentenceBounds } from './sentence.js';

/** Longer quotes would push the words of the law, right beside them, off the screen. */
const MAX_SENTENCE = 120;

/** `name` and `ref` stand on the map (`short` when the map is crowded); `asks` is the station's question in plain words. */
export const STATIONS = {
  ai: { name: 'AI system?', ref: 'Art. 3(1)', law: 'Article 3(1)', asks: 'Is this an AI system, as the AI Act defines it?' },
  scope: { name: 'In scope?', ref: 'Art. 2', law: 'Article 2(1)', asks: 'Does the AI Act cover this use, or is it excluded?' },
  banned: { name: 'Banned use?', short: 'Banned?', ref: 'Art. 5', law: 'Article 5(1)', asks: 'Is it one of the practices the AI Act bans?' },
  // Lifts and toys are in Annex I (Directives 2014/33/EU and 2009/48/EC).
  product: { name: 'Product safety?', ref: 'Art. 6(1)', law: 'Article 6(1)', asks: 'Is it a safety part of a product that EU law already regulates, such as a lift or a toy?' },
  use: { name: 'High-risk use?', short: 'High-risk?', ref: 'Annex III', law: 'Article 6(2)', asks: 'Is the use on the AI Act’s high-risk list, such as hiring, education or credit?' },
  exception: { name: 'Exception?', short: 'Exempt?', ref: 'Art. 6(3)', law: 'Article 6(3)', asks: 'Does the narrow exception take it out of high-risk?' },
  notice: { name: 'Tell people?', ref: 'Art. 50', law: 'Article 50(1)', asks: 'Must people be told that AI is involved?' },
  model: { name: 'General-purpose model?', short: 'AI model?', ref: 'Art. 53', law: 'Article 53(1)', asks: 'Do you provide a general-purpose AI model to others?' },
};

/** The ids of the stations in the order of the line. */
export const ORDER = Object.keys(STATIONS);

// Below 55 px a column cannot hold the long names, and UI Kit would break them inside a word: seven stations at 500 px.
const labelFor = (count) => (id) => (count > 6 && STATIONS[id].short) || STATIONS[id].name;

/** The columns of a map with one or two lines, and the name each station has on it. */
export function columnsOf(routes) {
  const ids = ORDER.filter((id) => routes.some((route) => route?.stations.some((station) => station.id === id)));
  return { ids, label: labelFor(ids.length) };
}

// The Article 50 duties of the legal graph (data/ai_act.json) by their id in `duty_ids`, with the facts that lead to them.
const NOTICES = {
  ai_interaction_notice: { provision: 'Article 50(1)', facts: ['direct human interaction'] },
  synthetic_content_marking: { provision: 'Article 50(2)', facts: ['generates synthetic content'] },
  // Annex III 1(b) and 1(c) are biometric categorisation and emotion recognition by definition (api/forge.py, build_profile).
  emotion_biometric_notice: { provision: 'Article 50(3)', facts: ['emotion recognition', 'biometric categorisation', 'Annex III 1(c)', 'Annex III 1(b)'] },
  deepfake_disclosure: { provision: 'Article 50(4)', facts: ['public interest text', 'generates synthetic content'] },
};
// Article 50(4) holds two duties, for deep fakes and for published texts. The engine names the fact "public interest text"
// for both, so what the words are about tells them apart.
const SEEN_OR_HEARD = /deep.?fake|face.?swap|\b(?:videos?|images?|photos?|pictures?|audio|voices?|sounds?|clips?|footage|films?|avatars?)\b/i;
const MODEL_DUTIES = ['gpai_documentation', 'gpai_systemic_risk'];

// The Article 5 point of each practice the engine names (api/forge.py, _PRACTICE_ARTICLE; the last two are the points
// added in 2026, which it cites in `legal_basis` only).
const PRACTICES = {
  'manipulation or deception': 'Article 5(1)(a)', 'exploitation of vulnerability': 'Article 5(1)(b)', 'social scoring': 'Article 5(1)(c)',
  'predictive crime risk': 'Article 5(1)(d)', 'untargeted facial scraping': 'Article 5(1)(e)', 'emotion workplace or school': 'Article 5(1)(f)',
  'sensitive biometric inference': 'Article 5(1)(g)', 'real time remote biometric': 'Article 5(1)(h)',
  'nonconsensual intimate material': 'Article 5(1)(ba)', 'child sexual abuse material': 'Article 5(1)(bb)',
};

// The station each open question belongs to (api/forge.py and actpath/intake.py). Who builds and who uses the AI is
// what Article 2(1) asks first.
const QUESTIONS = {
  ai_system: 'ai', real_system: 'scope', scope_exclusion: 'scope', role: 'scope', annex_i_product: 'product',
  annex_iii_area: 'use', human_final_decision: 'exception',
};

// What a given answer says, in the words of its option (api/forge.py).
const EXCLUSIONS = {
  '2(3)': 'Only for military, defence or national security purposes',
  '2(6)': 'Only for scientific research and development',
  '2(10)': 'Only as a private person, in a personal activity',
};

const TASKS = {
  narrow_procedural: 'It does a narrow procedural task', improve_human_work: 'It improves work a person has finished',
  pattern_detection: 'It looks for patterns in past decisions', preparatory: 'It only prepares the assessment',
};
const refused = (value) => value === 'no' || value === false;

/** What the user answered at a station: the answers of the panel are facts such as { scope_exclusion: '2(3)' }. */
function answersAt(id, answers) {
  const a = answers ?? {};
  const said = {
    ai: [a.ai_system !== undefined && (refused(a.ai_system) ? 'It only runs rules that people wrote' : 'It learns or infers')],
    scope: [a.real_system !== undefined && refused(a.real_system) && 'Nothing is used or planned',
      a.scope_exclusion && (EXCLUSIONS[a.scope_exclusion] ?? 'It also has other purposes')],
    banned: (a.possible_prohibited_practices ?? []).map((practice) => `You chose the practice: ${PRACTICES[practice.replaceAll('_', ' ')] ?? 'Article 5'}`),
    product: [typeof a.annex_i_product === 'boolean' && (a.annex_i_product ? 'An outside body assesses the product' : 'No outside body assesses the product')],
    use: [Array.isArray(a.annex_iii_points) && (a.annex_iii_points.length ? `You chose the use: Annex III, point ${a.annex_iii_points.join(', ')}` : 'None of the high-risk uses')],
    exception: [...(a.exception_task_codes ?? []).map((code) => TASKS[code]), a.exception_no_significant_risk && 'No significant risk to people',
      a.exception_no_material_influence && 'No real influence on the decision', typeof a.human_final_decision === 'boolean' && `${a.human_final_decision ? 'A' : 'No'} person makes the final decision`],
    model: [typeof a.provides_gpai_model === 'boolean' && (a.provides_gpai_model ? 'You provide the general-purpose model' : 'You do not provide the model')],
  }[id] ?? [];
  return said.filter(Boolean);
}

/**
 * Where quoted words were read: 'text', 'graph' (linked work) or null when they are in both or we cannot tell.
 * @param {{ fact?: string, phrase: string, quote: string }} words
 * @param {any} evidence
 */
function placeOf({ fact, phrase, quote }, evidence) {
  const text = evidence?.text;
  const linked = evidence?.linkedText;
  if (quote && typeof text === 'string' && typeof linked === 'string' && text.includes(quote) !== linked.includes(quote)) {
    return text.includes(quote) ? 'text' : 'graph';
  }
  const place = factSource({ fact, phrase }, evidence ?? {});
  return place === 'text' || place === 'graph' ? place : null;
}

/** The words around a phrase as written, two either side in the same line: the rule the engine quotes by (api/forge.py, quote). */
function around(phrase, text) {
  const line = String(text ?? '').split('\n').find((row) => row.toLowerCase().includes(phrase.toLowerCase()));
  if (!line) return null;
  const at = line.toLowerCase().indexOf(phrase.toLowerCase());
  const before = /(?:\S+\s+){0,2}\S*$/.exec(line.slice(0, at))?.[0] ?? '';
  const after = /^\S*(?:\s+\S+){0,2}/.exec(line.slice(at + phrase.length))?.[0] ?? '';
  return `${before}${line.slice(at, at + phrase.length)}${after}`.replace(/^[\s,;:()"'-]+|[\s,;:()"'.!?]+$/g, '');
}

/** The sentence around the engine's quote, which stops two words either side ("reads the emotions of our"). */
function inSentence(quote, source) {
  const found = typeof source === 'string' ? quoteAround(source, quote, MAX_SENTENCE) : null;
  return found ? `${found.before}${found.phrase}${found.after}`.replace(/^- [^:]{3,40}: /, '').replace(/\.$/, '') : quote;
}

/**
 * What the card quotes for the words of a match, each quote in parts. One word brings its sentence. Two conditions met in
 * one sentence ("employees", "stressed") are one quote with both in bold; otherwise two quotes, as short as the engine cut them.
 */
function saidIn(words) {
  if (words.length < 2) return words.map(({ quote, source, word }) => emphasise(inSentence(quote, source), [word]));
  const [one, other] = words;
  const [first, second] = words.map(({ quote, source }) => (typeof source === 'string' ? source.toLowerCase().indexOf(quote.toLowerCase()) : -1));
  if (first >= 0 && second >= 0 && one.source === other.source) {
    const from = Math.min(first, second);
    const to = Math.max(first + one.quote.length, second + other.quote.length);
    const sentence = sentenceBounds(one.source, first, first + one.quote.length);
    if (to - from <= MAX_SENTENCE && from >= sentence.from && to <= sentence.to) {
      return [emphasise(inSentence(one.source.slice(from, to), one.source), [one.word, other.word])];
    }
  }
  return words.map(({ parts }) => parts);
}

/**
 * Where linked work was read and of what kind it is ("Teamwork Graph: Comments"): describeWithContext writes one
 * "- Label: text" line per item.
 */
function linkedLabel(quote, { linkedText, fromJira = false }) {
  const line = String(linkedText ?? '').split('\n').find((row) => row.includes(quote));
  const kind = /^- ([^:]{3,40}): /.exec(line ?? '')?.[1];
  return `${fromJira ? 'Jira' : 'Teamwork Graph'}${kind ? `: ${kind}` : ''}`;
}

/** Reads the engine's answer once, so every station below asks the same facts. */
function reader(result, evidence) {
  const triggers = (result.verdict?.triggers ?? []).filter((t) => t?.provision && t.quote);
  const understood = (result.system?.understood ?? []).filter((u) => u?.fact && u.phrase);
  const words = (quote, phrase, fact) => {
    const place = placeOf({ fact, phrase, quote }, evidence);
    // "cv" was matched in "CVs": the whole word is set in bold.
    const word = new RegExp(`${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\p{L}\\p{N}]*`, 'iu').exec(quote)?.[0] ?? phrase;
    const source = place === 'graph' ? evidence?.linkedText : evidence?.text;
    return { word, quote, source, parts: emphasise(quote, [word]), place, linked: place === 'graph' ? linkedLabel(quote, evidence ?? {}) : null };
  };
  // What the engine understood, for words it does not quote (they are in the title, or prove a second condition). A
  // phrase matched by similarity is not in the text, so it is never shown as a quote.
  const phraseFor = (facts) => {
    for (const fact of facts) {
      const item = understood.find((u) => u.fact.toLowerCase() === fact.toLowerCase() && !/^similar to/i.test(u.phrase));
      if (item) return words(around(item.phrase, evidence?.text) ?? around(item.phrase, evidence?.linkedText) ?? item.phrase, item.phrase, item.fact);
    }
    return null;
  };
  // Where the text matched by meaning only, the engine names the closest example of its own (actpath/intake.py).
  const exampleFor = (facts) => {
    const item = understood.find((u) => facts.some((fact) => u.fact.toLowerCase() === fact.toLowerCase()) && /^similar to: ./i.test(u.phrase));
    return item ? item.phrase.replace(/^similar to:\s*/i, '') : null;
  };
  const wordsFor = (provisions, facts = []) => {
    const trigger = triggers.find((t) => provisions.includes(provisionLabel(t.provision)));
    return trigger ? words(trigger.quote, trigger.phrase, facts[0]) : phraseFor(facts);
  };
  /** One match: a provision, the words that led to it (none when we cannot tell) and the words of the law. */
  const match = (provision, facts = [], also = []) => {
    const label = provisionLabel(provision);
    const found = [wordsFor([label], facts), phraseFor(also)].filter(Boolean);
    const same = found.length > 1 && textOf(found[0].parts) === textOf(found[1].parts);
    const words = same ? found.slice(0, 1) : found;
    return { provision: label ?? provision, words, said: saidIn(words), example: found.length ? null : exampleFor(facts), law: lawQuote(provision) };
  };
  const phraseOf = (fact) => understood.find((u) => u.fact.toLowerCase() === fact)?.phrase ?? null;
  return { triggers, understood, wordsFor, match, phraseOf, understands: (fact) => phraseOf(fact) !== null };
}

const textOf = (parts) => parts.map((part) => part.text).join('');

/** How a sentence about a match begins: only where words were found do we say that words match, and what a person chose is their answer. */
const matched = (matches, chosen = null) => (matches.some((match) => match.words.length) ? 'The words match' : chosen?.length ? 'Your answer matches' : 'The text matches');

/** A station that was checked and passed: its card shows the law it was checked against, with no words of the text. */
const passed = (id, says) => ({ state: 'passed', tag: null, says, quote: lawQuote(STATIONS[id].law), looked: LOOKED_FOR[id] ?? null });

/** Is this a verdict of high-risk through a product (Article 6(1), Annex I)? The engine says so in one of three places. */
const isProduct = (verdict, guide) => /\bAnnex I\b/.test(String(verdict?.plain_label ?? '')) || /covered by Annex I\b/.test(String(verdict?.why ?? ''))
  || guide?.blocked_by === 'annex_i' || (verdict?.triggers ?? []).some((t) => /^Article 6\(1\)/.test(String(t?.provision ?? '')));

/**
 * The route of one classified result (or of one open question) through the stations.
 *
 * Station states: 'passed' (checked, nothing found), 'decides' (the verdict is decided here), 'also' (its duties come on
 * top of the verdict), 'noted' (words matched, but no duty follows for this verdict or role), 'skipped' (never reached),
 * 'asked' (an open question is here).
 *
 * `track` is the colour of the line after each station: 'calm' while it is only passing by, 'verdict' from the station
 * that decides it (or all the way when nothing stops it), 'high-risk' between an Annex III use and the exception that
 * lifts it, 'open' beyond an open question.
 * @param {any} result a result of POST /api/forge/classify
 * @param {{ evidence?: any, answers?: any }} [read] the text it was read from and the user's answers, when we have them
 */
export function routeOf(result, { evidence, answers } = {}) {
  const question = result?.status === 'needs_input' ? result.question : null;
  const line = verdictLine(result);
  if (!line && !question) return null;
  const verdict = result.verdict ?? {};
  const label = String(displayLabel(verdict.label, verdict.plain_label) ?? '').toUpperCase();
  const guide = result.article_6_3;
  const dutyIds = result.duty_ids ?? (result.duties ?? []).map((duty) => duty.id);
  const role = result.system?.role ?? null;
  const read = reader(result, evidence);
  const points = (result.system?.annex_iii_points ?? []).map((point) => point.point_code).filter(Boolean);
  const basis = verdict.legal_basis ?? [];

  const banned = label.endsWith('PROHIBITED');
  const outside = label === 'OUT OF SCOPE';
  const lifted = label === 'NOT HIGH-RISK' || dutyIds.includes('article_6_4_assessment_record');
  const product = !question && !banned && !outside && isProduct(verdict, guide);
  const hasException = !banned && (Boolean(guide) || lifted || question?.id === 'human_final_decision');
  const providesModel = label === 'GPAI' || MODEL_DUTIES.some((id) => dutyIds.includes(id));
  // Using someone else's model brings no duty here, so it only gets a station where the exception does not need the room.
  const hasModel = providesModel || (!hasException && read.understands('uses gpai model'));
  const ids = ORDER.filter((id) => (id === 'exception' ? hasException : id !== 'model' || hasModel));
  let decider = null;
  if (outside) decider = basis.some((b) => /^Article 3\(1\)/.test(b)) ? 'ai' : 'scope';
  else if (banned) decider = 'banned';
  else if (label === 'HIGH-RISK') decider = product ? 'product' : 'use';
  else if (label === 'NOT HIGH-RISK') decider = 'exception';
  else if (label === 'TRANSPARENCY') decider = 'notice';
  else if (label === 'GPAI') decider = 'model';
  else if (question) decider = QUESTIONS[question.id] ?? 'scope';
  const decidedAt = ids.indexOf(decider);
  const nameOf = labelFor(ids.length);

  const stations = ids.map((id, index) => {
    const station = { id, ...STATIONS[id], answers: answersAt(id, answers) };
    const after = decidedAt >= 0 && index > decidedAt;
    if (question) {
      if (id === decider) return { ...station, state: 'asked', tag: 'Open question', says: question.question, matches: [], quote: lawQuote(question.article ?? station.law) };
      if (after) return { ...station, state: 'skipped', tag: 'Not reached', says: 'Not reached yet. The question before it comes first.', matches: [], quote: null };
    }
    if (outside && after) return { ...station, state: 'skipped', tag: 'Not reached', says: `Not reached. The route ends at “${nameOf(decider)}”.`, matches: [], quote: null };
    return { ...station, quote: null, matches: [], ...at(id) };
  });

  /** What happened at one station: its state, the tag on the map, one plain sentence and the words on both sides. */
  function at(id) {
    const decides = id === decider;
    if (id === 'ai') {
      if (decides) return { state: 'decides', tag: 'Decides', says: 'On your answer it only runs rules that people wrote. The AI Act does not count that as AI, so the route ends here.', matches: [read.match('Article 3(1)')] };
      return passed(id, answers?.ai_system ? 'On your answer it is an AI system, so the route goes on.' : 'ActPath found nothing in the text that says this is not AI, so the route goes on.');
    }
    if (id === 'scope') {
      const exclusion = basis.find((b) => /^Article 2\(\d+\)/.test(b));
      if (decides && exclusion === 'Article 2(1)') return { state: 'decides', tag: 'Decides', says: 'On your answer no AI system is used, built or planned here, so there is nothing to check.', matches: [read.match(exclusion)] };
      if (decides) return { state: 'decides', tag: 'Decides', says: 'On your answer this use is excluded from the AI Act, so the route ends here. If the system is also used for something else, check it again.', matches: [read.match(exclusion ?? 'Article 2(1)')] };
      return passed(id, answers?.scope_exclusion ? 'On your answer it also has other purposes, so the route goes on.' : 'ActPath found nothing in the text that points to an exclusion, such as only military, research or private use.');
    }
    if (id === 'banned') {
      if (!decides) return passed(id, 'ActPath found nothing in the text that points to a banned practice.');
      const hedged = label === 'POSSIBLY PROHIBITED';
      const matches = practices();
      return { state: 'decides', tag: 'Decides', matches, quote: matches.length ? null : lawQuote('Article 5(1)'),
        says: `${matched(matches, answers?.possible_prohibited_practices)} a practice that the AI Act ${hedged ? 'may ban' : 'bans'}. A ban outranks every later question, so the verdict is decided here.` };
    }
    if (id === 'product') {
      const isMatched = read.triggers.some((t) => /^Article 6\(1\)/.test(t.provision));
      const matches = [read.match('Article 6(1)', ['annex i product'])];
      if (banned) return isMatched ? { state: 'noted', tag: 'Also matched', says: 'The words match here too, but a ban comes first.', matches } : notReached();
      if (!product) return passed(id, answers?.annex_i_product === false ? 'On your answer no notified body assesses the product, so the route goes on.' : 'ActPath found nothing in the text that points to a regulated product.');
      // Article 2(2) and Annex I, Section B: machines, cars, aircraft, trains, ships (api/forge.py, SECTION_B_WHY).
      if (basis.some((b) => /^Article 2\(2\)/.test(b))) {
        return { state: 'decides', tag: 'Decides', matches: [read.match('Article 6(1)', ['annex i product']), read.match('Article 2(2)')],
          says: 'The text points to a safety part of a product such as a machine, a vehicle or an aircraft. These products follow the approval rules of their own sector, so the duties of the AI Act are not listed here.' };
      }
      return { state: decides ? 'decides' : 'also', tag: decides ? 'Decides' : 'Also applies', matches,
        says: `${answers?.annex_i_product && !matches[0].words.length ? 'On your answer it is' : 'The text points to'} a safety part of a product that an outside body has to assess. That makes the AI in it high-risk.` };
    }
    if (id === 'use') {
      const matches = points.map((code) => read.match(`Annex III point ${code}`, [`Annex III ${code}`]));
      const says = matched(matches, answers?.annex_iii_points);
      if (banned) return points.length ? { state: 'noted', tag: 'Also matched', matches, says: `${says} ${points.length > 1 ? 'uses' : 'a use'} on the high-risk list too. A ban comes first, so the high-risk duties are not counted.` } : notReached();
      if (!points.length) return passed(id, Array.isArray(answers?.annex_iii_points) ? 'On your answer it is none of the high-risk uses, so the route goes on.' : 'ActPath found nothing in the text that points to a use on the high-risk list.');
      if (lifted || question) return { state: 'noted', tag: 'Matched', matches, says: `${says} a use on the high-risk list, so the next question is whether the exception applies.` };
      return { state: decides ? 'decides' : 'also', tag: decides ? 'Decides' : 'Also applies', matches,
        says: `${says} ${points.length > 1 ? 'uses' : 'a use'} on the high-risk list.${decides ? ' That decides the verdict.' : ''}` };
    }
    if (id === 'exception') return exception(decides);
    if (id === 'notice') return notice(decides);
    return model(decides);
  }

  function notReached() {
    return { state: 'skipped', tag: 'Not reached', says: `Not reached. The verdict is decided at “${nameOf(decider)}”, which comes first.` };
  }

  /** The Article 5 practices: the triggers, or what the engine understood and cites when the words are in the title. */
  function practices() {
    const named = [...new Set([
      ...read.triggers.map((t) => t.provision).filter((p) => /^Article 5\(1\)/.test(p)),
      ...read.understood.map((u) => PRACTICES[u.fact.replace(/^Article 5: /i, '').toLowerCase()]).filter(Boolean),
      ...basis.map((b) => /^Article 5\(1\)\([a-z]+\)/.exec(b)?.[0]).filter(Boolean),
    ])];
    return named.map((provision) => {
      const fact = Object.keys(PRACTICES).find((key) => PRACTICES[key] === provision);
      // Point (f) needs two things, an emotion and a workplace or school (actpath/extraction.py), so both are shown.
      return read.match(provision, fact ? [`Article 5: ${fact}`] : [], provision === 'Article 5(1)(f)' ? ['used at workplace'] : []);
    });
  }

  function exception(decides) {
    if (lifted) {
      const task = basis.find((b) => /^Article 6\(3\)\([a-d]\)$/.test(b));
      return { state: decides ? 'decides' : 'also', tag: decides ? 'Decides' : 'Also applies', matches: [read.match('Article 6(3)'), ...(task ? [read.match(task)] : [])],
        says: 'On the facts given the exception applies: a narrow task without significant risk to people. The provider has to document this and register the system.' };
    }
    if (guide?.blocked_by === 'profiling') {
      // why_closed quotes the words that evaluate people: ... evaluates people ("and ranks job applicants").
      const said = /\("([^"]+)"\)/.exec(String(guide.why_closed ?? ''))?.[1];
      const profiling = { ...read.match('Article 6(3), profiling'), words: said ? [{ parts: [{ text: said, strong: true }], place: placeOf({ phrase: said, quote: said }, evidence), linked: null }] : [], said: said ? [[{ text: said, strong: true }]] : [] };
      return { state: 'passed', tag: 'Ruled out', matches: said ? [profiling] : [], quote: said ? null : profiling.law,
        says: 'No. The words say that the system evaluates people, and that is profiling. The exception cannot apply while it does that.' };
    }
    if (guide?.blocked_by) return { ...passed('exception', 'No. The exception only covers the high-risk list, and this system is also high-risk as a regulated product.'), tag: 'Ruled out' };
    return { ...passed('exception', 'Perhaps. It needs a narrow task without significant risk to people. Only the provider can use it, and has to document and register it.'), tag: 'Not claimed' };
  }

  function notice(decides) {
    const owed = Object.entries(NOTICES).filter(([dutyId]) => dutyIds.includes(dutyId));
    if (owed.length || decides) {
      const published = read.phraseOf('public interest text');
      const matches = owed.map(([, { provision, facts }]) => {
        const isText = provision === 'Article 50(4)' && published && !SEEN_OR_HEARD.test(published);
        const match = read.match(isText ? 'Article 50(4), published text' : provision, facts);
        if (match.words.length) return match;
        // Synthetic content is quoted under 50(2) for every role; the deployer's duty for the same words is 50(4).
        const words = read.wordsFor(provision === 'Article 50(4)' ? ['Article 50(2)'] : ['Annex III, point 1(c)', 'Annex III, point 1(b)']);
        return words && provision !== 'Article 50(1)' ? { ...match, words: [words], said: saidIn([words]), example: null } : match;
      });
      return { state: decides ? 'decides' : 'also', tag: decides ? 'Decides' : 'Also applies', matches,
        says: decides ? `${matched(matches)} a duty to say that AI is involved. No earlier station stopped the route, so this decides the verdict.` : 'Yes. This duty comes on top of the verdict: people must be told.' };
    }
    const other = read.triggers.find((t) => /^Article 50\(/.test(t.provision));
    if (!other) return passed('notice', 'ActPath found nothing in the text that points to a duty to tell people.');
    // Paragraphs 1 and 2 of Article 50 bind the provider, 3 and 4 the deployer: the text of each starts with its name.
    const whose = role === 'provider' ? 'deployer' : 'provider';
    return { state: 'noted', tag: `On the ${whose}`, matches: [read.match(other.provision)],
      says: whose === 'provider' ? 'The words match, but this duty falls on the provider who builds the system. You use it, so ask them how people are told.'
        : 'The words match, but this duty falls on the deployer who uses the system. You build it, so tell them about it.' };
  }

  function model(decides) {
    const matches = [read.match('Article 53', providesModel ? ['provides gpai model', 'uses gpai model'] : ['uses gpai model'])];
    if (providesModel) {
      return { state: decides ? 'decides' : 'also', tag: decides ? 'Decides' : 'Also applies', matches,
        says: `You provide a general-purpose AI model yourself, so the duties for models may apply.${decides ? ' That decides the verdict.' : ''}` };
    }
    return { state: 'noted', tag: 'On the provider', matches, says: `${matched(matches)} a general-purpose model that you use. These duties fall on the company that provides the model.` };
  }

  const heading = label === 'NOT HIGH-RISK' ? ids.indexOf('use') : -1;
  const track = ids.map((_, index) => {
    if (question) return index < decidedAt ? 'calm' : 'open';
    if (heading >= 0 && index >= heading && index < decidedAt) return 'high-risk';
    return index >= decidedAt ? 'verdict' : 'calm';
  });

  const end = endOf(result, line, stations, read);
  return {
    key: line?.key ?? 'QUESTION',
    line,
    question: question ? question.question : null,
    words: question ? null : travelling(stations[decidedAt], end),
    stations,
    track,
    decidedAt,
    // The station whose card is open at first: where the verdict is decided, else the end of the line.
    start: decidedAt >= 0 ? decider : 'end',
    end,
  };
}

/** A phrase short enough to stand on the map, cut at a word. */
const short = (phrase, max = 32) => (phrase.length <= max ? phrase : `${phrase.slice(0, max + 1).replace(/[\s,;:]+\S*$/, '')}…`);

/**
 * What travels along the line, in quotes: the words that decide the verdict or, where nothing stops the route, what the
 * text is about. Your answers travel when they decide it. Null when there is nothing to show.
 */
function travelling(decided, end) {
  const phrases = decided ? (decided.matches[0]?.words ?? []).flatMap(({ parts }) => parts.filter((part) => part.strong).map((part) => part.text))
    : end.facts.filter(({ isRole }) => !isRole).slice(0, 1).map(({ phrase }) => phrase);
  const [first, second] = [...new Set(phrases)].map((phrase) => `“${short(phrase)}”`);
  if (first) return second && first.length + second.length <= 36 ? `${first} + ${second}` : first;
  return decided?.answers.length ? (decided.answers.length > 1 ? 'Your answers' : 'Your answer') : null;
}

// The engine names a few facts in its own short form (api/forge.py, build_profile).
const FACT_NAMES = { 'uses gpai model': 'You use a general-purpose AI model', 'direct human interaction': 'People talk to an AI system' };

/** What the engine understood, up to three phrases as they stand in the text. */
function factsOf(understood) {
  // A phrase matched by similarity, or across two lines, is not one quote.
  return understood.filter(({ phrase }) => !/^similar to|\n/i.test(phrase)).slice(0, 3)
    .map(({ fact, phrase }) => ({ phrase, fact: FACT_NAMES[fact] ?? fact, isRole: /^You (?:use|build) (?:an|the) AI\b/.test(fact) }));
}

/** The end of the line: the verdict, how many duties it brings for this role, and what they are. */
function endOf(result, line, stations, read) {
  if (!line) return { id: 'end', name: 'Needs an answer', state: 'open', duties: [], asks: 'Needs an answer', says: 'The verdict depends on the open question.', matches: [], facts: [], list: [], more: 0, quote: null };
  const count = result.duty_count ?? 0;
  const role = result.system?.role;
  const decided = stations.find((station) => station.state === 'decides');
  const ship = `${line.ship}.`;
  const says = {
    MINIMAL: `No station stopped the route. ${ship}`,
    'OUT OF SCOPE': `The route ends at “${decided?.name}”. ${ship}`,
  }[line.key] ?? ship;
  // With nothing decided on the way, the card shows what was read and the one duty that is left for everyone.
  const literacy = !decided && (result.duties ?? []).find((duty) => /^Article 4\(1\)/.test(String(duty.article ?? '')));
  const list = literacy ? [] : (result.duties ?? []).slice(0, 3).map(({ title, article, eurlex_url: url }) => ({ title, article, url }));
  return {
    id: 'end', name: line.short, state: 'decides', asks: line.short, says, matches: [], list,
    more: literacy ? 0 : Math.max(0, count - list.length),
    duties: [count ? plural(count, 'duty', 'duties') : 'No duties', ...(count && role ? [`as ${role}`] : [])],
    facts: decided ? [] : factsOf(read.understood),
    quote: literacy ? lawQuote('Article 4(1)') : null,
  };
}

/**
 * What changes between the text as written and a chosen version, in one or two sentences.
 * @param {any} written the route of the text as written
 * @param {any} version the route of the version
 */
export function compareRoutes(written, version) {
  const { label } = columnsOf([written, version]);
  const [from, to] = [written, version].map((route) => (route.decidedAt < 0 ? null : label(route.stations[route.decidedAt].id)));
  if (version.question) return `As written, ${from ? `“${from}” decides` : 'no station stops the route'}. This version has an open question at “${to}”.`;
  if (from && from === to) return `Both are decided at “${from}”, so the route does not change.`;
  if (!from && !to) return 'No station stops either route.';
  return `As written, ${from ? `“${from}” decides` : 'no station stops the route'}. In this version ${to ? `“${to}” decides` : 'no station stops it'}.`;
}
