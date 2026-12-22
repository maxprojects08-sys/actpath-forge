// The words of the law on the cards of "Route through the AI Act". Everything shown is a literal cut of the official
// text: from legal/articles.js and legal/annex-iii.js, plus the few sentences below that those files do not hold.
// test/route-law.test.js checks every sentence and every key phrase here against data/ai_act.json.
import { ARTICLES } from '../../legal/articles.js';
import { ANNEX_III } from '../../legal/annex-iii.js';
import { ANNEX_III_AREAS, annexPointOf } from '../components/model.js';

const EURLEX = 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727';

/** Verbatim from data/ai_act.json (nodes text_art_2, text_art_5_par_1, text_art_6 and text_art_50), consolidated text of 27 July 2026. */
export const MORE_LAW = {
  'Article 2(2)': {
    text: '2. For AI systems classified as high-risk AI systems in accordance with Article 6(1) related to products covered by the Union harmonisation legislation listed in Section B of Annex I, only Article 6(1), Article 60a and Articles 102 to 112 shall apply.',
    url: `${EURLEX}#art_2.par_2`,
  },
  // The second subparagraph of Article 2(3): the first one is about areas outside Union law.
  'Article 2(3)': {
    text: 'This Regulation does not apply to AI systems where and in so far they are placed on the market, put into service, or used with or without modification exclusively for military, defence or national security purposes, regardless of the type of entity carrying out those activities.',
    url: `${EURLEX}#art_2.par_3`,
  },
  'Article 2(6)': {
    text: '6. This Regulation does not apply to AI systems or AI models, including their output, specifically developed and put into service for the sole purpose of scientific research and development.',
    url: `${EURLEX}#art_2.par_6`,
  },
  'Article 2(10)': {
    text: '10. This Regulation does not apply to obligations of deployers who are natural persons using AI systems in the course of a purely personal non-professional activity.',
    url: `${EURLEX}#art_2.par_10`,
  },
  // The sentence that opens the list of banned practices, points (a) to (h).
  'Article 5(1)': { text: '1. The following AI practices shall be prohibited:', url: `${EURLEX}#art_5.par_1` },
  // The four narrow tasks of the Article 6(3) exception.
  'Article 6(3)(a)': { text: 'the AI system is intended to perform a narrow procedural task;', url: `${EURLEX}#art_6.par_3` },
  'Article 6(3)(b)': { text: 'the AI system is intended to improve the result of a previously completed human activity;', url: `${EURLEX}#art_6.par_3` },
  'Article 6(3)(c)': {
    text: 'the AI system is intended to detect decision-making patterns or deviations from prior decision-making patterns and is not meant to replace or influence the previously completed human assessment, without proper human review;',
    url: `${EURLEX}#art_6.par_3`,
  },
  'Article 6(3)(d)': {
    text: 'the AI system is intended to perform a preparatory task to an assessment relevant for the purposes of the use cases listed in Annex III.',
    url: `${EURLEX}#art_6.par_3`,
  },
  // The last subparagraph of Article 6(3): why ranking or scoring people closes the exception.
  'Article 6(3), profiling': {
    text: 'Notwithstanding the first subparagraph, an AI system referred to in Annex III shall always be considered to be high-risk where the AI system performs profiling of natural persons.',
    url: `${EURLEX}#art_6.par_3`,
  },
  // The second subparagraph of Article 50(4): the first one is about deep fakes.
  'Article 50(4), published text': {
    text: 'Deployers of an AI system that generates or manipulates text which is published with the purpose of informing the public on matters of public interest shall disclose that the text has been artificially generated or manipulated. This obligation shall not apply where the use is authorised by law to detect, prevent, investigate or prosecute criminal offences or where the AI-generated content has undergone a process of human review or editorial control and where a natural or legal person holds editorial responsibility for the publication of the content.',
    url: `${EURLEX}#art_50.par_4`,
  },
};
/** Later subparagraphs with a name of their own above; on screen they carry the name of their paragraph. */
const SUBPARAGRAPH = /^Article \d+\(\d+\), (?:profiling|published text)$/;

// The phrases that answer the station's question, set in bold on the card. `from` is where the cut starts when the
// deciding words come late in a long sentence. All are literal parts of the text.
const FOCUS = {
  'Article 2(1)': { key: ['placing on the market or putting into service AI systems', 'deployers of AI systems'] },
  'Article 2(2)': { key: ['Section B of Annex I', 'only Article 6(1), Article 60a and Articles 102 to 112 shall apply'] },
  'Article 2(3)': { key: ['exclusively for military, defence or national security purposes'] },
  'Article 2(6)': { key: ['for the sole purpose of scientific research and development'] },
  'Article 2(10)': { key: ['purely personal non-professional activity'] },
  'Article 3(1)': { key: ['infers, from the input it receives, how to generate outputs'] },
  'Article 4(1)': { key: ['development of AI literacy of their staff'] },
  'Article 5(1)(a)': { from: 'the use of an AI system that deploys', key: ['subliminal techniques', 'purposefully manipulative or deceptive techniques'] },
  'Article 5(1)(b)': { from: 'the use of an AI system that exploits', key: ['exploits any of the vulnerabilities'] },
  'Article 5(1)(ba)': { from: 'the use of an AI system that generates', key: ['identifiable natural person’s intimate parts', 'sexually explicit activities'] },
  'Article 5(1)(bb)': { from: 'the use of an AI system that generates', key: ['generates or manipulates material or performance'] },
  'Article 5(1)(c)': { from: 'the use of AI systems for the evaluation', key: ['social behaviour', 'social score'] },
  'Article 5(1)(d)': { from: 'the use of an AI system for making risk assessments', key: ['predict the risk of a natural person committing a criminal offence'] },
  'Article 5(1)(e)': { from: 'the use of AI systems that create', key: ['untargeted scraping of facial images'] },
  'Article 5(1)(f)': { from: 'the use of AI systems to infer', key: ['infer emotions of a natural person', 'workplace and education institutions'] },
  'Article 5(1)(g)': { from: 'the use of biometric categorisation systems', key: ['biometric categorisation', 'race, political opinions, trade union membership, religious or philosophical beliefs, sex life or sexual orientation'] },
  'Article 5(1)(h)': { key: ['‘real-time’ remote biometric identification systems in publicly accessible spaces'] },
  'Article 6(1)': { from: 'that AI system shall be considered', key: ['safety component of a product', 'listed in Annex I'] },
  'Article 6(2)': { key: ['AI systems referred to in Annex III shall be considered to be high-risk'] },
  'Article 6(3)': { key: ['shall not be considered to be high-risk', 'does not pose a significant risk of harm'] },
  'Article 6(3)(a)': { key: ['narrow procedural task'] },
  'Article 6(3)(b)': { key: ['improve the result of a previously completed human activity'] },
  'Article 6(3)(c)': { key: ['detect decision-making patterns'] },
  'Article 6(3)(d)': { key: ['preparatory task to an assessment'] },
  'Article 6(3), profiling': { key: ['always be considered to be high-risk', 'profiling of natural persons'] },
  'Article 50(1)': { key: ['informed that they are interacting with an AI system'] },
  'Article 50(2)': { key: ['marked in a machine-readable format'] },
  'Article 50(3)': { key: ['emotion recognition system', 'shall inform the natural persons'] },
  'Article 50(4)': { key: ['deep fake', 'disclose that the content has been artificially generated or manipulated'] },
  'Article 50(4), published text': { key: ['text which is published with the purpose of informing the public on matters of public interest', 'disclose that the text has been artificially generated or manipulated'] },
  'Article 53(1)': { key: ['Providers of general-purpose AI models'] },
  '1(a)': { key: ['remote biometric identification systems'] },
  '1(b)': { key: ['biometric categorisation'] },
  '1(c)': { key: ['emotion recognition'] },
  2: { key: ['safety components'] },
  '3(a)': { key: ['determine access or admission'] },
  '3(b)': { key: ['evaluate learning outcomes'] },
  '3(c)': { key: ['assessing the appropriate level of education'] },
  '3(d)': { key: ['monitoring and detecting prohibited behaviour of students during tests'] },
  '4(a)': { key: ['recruitment or selection of natural persons', 'evaluate candidates'] },
  '4(b)': { key: ['work-related relationships', 'monitor and evaluate the performance and behaviour of persons'] },
  '5(a)': { key: ['evaluate the eligibility of natural persons for essential public assistance benefits and services'] },
  '5(b)': { key: ['evaluate the creditworthiness of natural persons'] },
  '5(c)': { key: ['risk assessment and pricing', 'life and health insurance'] },
  '5(d)': { key: ['emergency calls', 'emergency first response services'] },
  '6(a)': { from: 'to assess the risk', key: ['becoming the victim of criminal offences'] },
  '6(b)': { key: ['polygraphs or similar tools'] },
  '6(c)': { from: 'to evaluate the reliability', key: ['evaluate the reliability of evidence'] },
  '6(d)': { from: 'for assessing the risk', key: ['risk of a natural person offending or re-offending'] },
  '6(e)': { from: 'for the profiling', key: ['profiling of natural persons'] },
  '7(a)': { key: ['polygraphs or similar tools'] },
  '7(b)': { from: 'to assess a risk', key: ['assess a risk'] },
  '7(c)': { from: 'to assist competent public authorities', key: ['applications for asylum, visa or residence permits'] },
  '7(d)': { from: 'in the context of migration', key: ['detecting, recognising or identifying natural persons'] },
  '8(a)': { key: ['researching and interpreting facts and the law'] },
  '8(b)': { key: ['influencing the outcome of an election or referendum'] },
};

/** The name of a provision as the card shows it: "Annex III point 4(a)" -> "Annex III, point 4(a)", "Article 6(1) and Annex I" -> "Article 6(1)". */
export function provisionLabel(provision) {
  const point = annexPointOf(provision);
  if (point) return `Annex III, point ${point}`;
  const article = /^Article (\d+)((?:\([0-9a-z]+\))*)/.exec(String(provision ?? ''));
  if (!article) return null;
  // The engine names Article 53 without its paragraph; its first paragraph lists the duties of model providers.
  return article[1] === '53' ? 'Article 53(1)' : `Article ${article[1]}${article[2]}`;
}

/** Split `text` into plain and bold runs around the literal `phrases` in it, first match of each. */
export function emphasise(text, phrases) {
  const found = (phrases ?? [])
    .map((phrase) => ({ start: phrase ? text.toLowerCase().indexOf(phrase.toLowerCase()) : -1, length: phrase?.length ?? 0 }))
    .filter(({ start }) => start >= 0).sort((a, b) => a.start - b.start);
  const parts = [];
  let at = 0;
  for (const { start, length } of found) {
    if (start < at) continue;
    if (start > at) parts.push({ text: text.slice(at, start) });
    parts.push({ text: text.slice(start, start + length), strong: true });
    at = start + length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/**
 * What ActPath looks for at a station that asks about several things, in plain words with the letter or number of the
 * law. It stands under the quote of a passed station, so "found nothing" says what was looked for, and that it is no proof.
 */
export const LOOKED_FOR = {
  // Article 5(1), in the order of the text. The point (bb) names its subject only through Directive 2011/93/EU.
  banned: {
    title: 'ActPath checks for all ten, but wording it does not know can slip through:',
    items: ['(a) Manipulating or deceiving people', '(b) Exploiting a vulnerability', '(ba) Intimate images without consent', '(bb) Child sexual abuse material',
      '(c) Social scoring', '(d) Predicting crime from a profile', '(e) Scraping faces from the internet', '(f) Reading emotions at work or school',
      '(g) Sensitive traits from biometrics', '(h) Live biometric identification by police'],
  },
  // Annex III, points 1 to 8.
  use: { title: 'ActPath checks all eight areas, but wording it does not know can slip through:', items: Object.entries(ANNEX_III_AREAS).map(([number, area]) => `${number}. ${area}`) },
  // Article 50(1) to (4).
  notice: {
    title: 'ActPath checks for all four, but wording it does not know can slip through:',
    items: ['(1) People talk to an AI system', '(2) It generates images, sound, video or text', '(3) It reads emotions or sorts people by biometrics', '(4) Deep fakes, or published texts on public matters'],
  },
};

/**
 * The words of the law for one provision: a literal cut of about `max` characters that never drops a deciding phrase,
 * ending at a sentence when there is one, else at a word. Null when the text is not in the app.
 * @param {string} provision for example "Article 5(1)(f)" or "Annex III point 4(a)"
 * @returns {null | { label: string, url: string, text: string, key: string | null, parts: { text: string, strong?: boolean }[] }}
 */
export function lawQuote(provision, max = 250) {
  const label = provisionLabel(provision);
  const name = SUBPARAGRAPH.test(provision ?? '') ? provision : label;
  const point = annexPointOf(provision);
  const source = point ? ANNEX_III[point] : (MORE_LAW[name ?? ''] ?? ARTICLES[name ?? '']);
  if (!source) return null;
  const focus = FOCUS[point ?? name] ?? {};
  // The paragraph number is not part of the sentence.
  const full = source.text.replace(/\s+/g, ' ').trim().replace(/^\d+\.\s/, '');
  const start = focus.from ? Math.max(0, full.indexOf(focus.from)) : 0;
  const rest = full.slice(start);
  const needed = Math.max(0, ...(focus.key ?? []).map((phrase) => rest.indexOf(phrase) + phrase.length));
  let end = rest.length;
  if (rest.length > max && needed >= max) end = needed;
  else if (rest.length > max) {
    const window = rest.slice(0, max + 1);
    const sentence = window.lastIndexOf('. ') + 1;
    end = Math.max(needed, sentence > max / 2 ? sentence : window.replace(/[\s,;:]+\S*$/, '').length);
  }
  const whole = end === rest.length;
  const body = rest.slice(0, end).replace(whole ? /[;,]$/ : /[;,:]$/, '');
  const text = `${start ? '… ' : ''}${body}${whole || body.endsWith('.') ? '' : '…'}`;
  return { label: label ?? provision, url: source.url, text, key: focus.key?.[0] ?? null, parts: emphasise(text, focus.key) };
}
