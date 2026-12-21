// Changes many teams believe in: "keep a person in the loop", "ask for consent", "it is only a pilot". The engine runs
// on each of them exactly as on a redesign, and the screen lists them under "What does not help" only when the verdict
// really did not get better. `adds` is the sentence put at the end of the description; `because` says why, from the law.
import { provisionName, provisionText } from './law.js';

/**
 * Article 2(8), word for word, from data/ai_act.json (node text_art_2_par_8). It is not in src/legal, which holds only
 * the provisions that decide a verdict; test/ship-version.test.js checks it against the graph.
 */
export const ARTICLE_2_8 = {
  provision: 'Article 2(8)',
  words: 'Testing in real world conditions shall not be covered by that exclusion.',
  url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727#art_2.par_8',
};

const banned = (result) => result?.verdict?.label === 'PROHIBITED';
/** The article of a duty as the engine cites it, so no number is typed here. */
const dutyArticle = (result, ids) => (result?.duties ?? []).find(({ id }) => ids.includes(id))?.article ?? null;
const mentions = (provision, word) => new RegExp(`\\b${word}`, 'i').test(provisionText(provision)?.text ?? '');

/**
 * @typedef {{ id: string, title: string, adds: string, answers?: Record<string, any>,
 *   offered: (main: string, result: any) => boolean, because: (main: string, result: any) => string, cites?: string }} Belief
 */

/** @type {Belief[]} */
export const BELIEFS = [
  {
    id: 'person-in-the-loop',
    title: 'Keep a person in the loop',
    adds: 'A person checks every result and decides.',
    answers: { human_final_decision: true },
    // Article 5(1)(d) itself leaves out tools that support a human assessment based on facts, so it can help there.
    offered: (main) => main !== 'Article 5(1)(d)',
    because: (main, result) => {
      if (banned(result)) return `${provisionName(main)} bans “the use” of the system itself, whoever decides at the end.`;
      if (result?.article_6_3?.blocked_by === 'profiling') return 'The system evaluates people. That is profiling, and a system that profiles people always stays high-risk (Article 6(3)).';
      const article = dutyArticle(result, ['deployer_human_oversight', 'human_oversight']);
      return article ? `Human oversight is one of the duties of a high-risk system (${article}), not a way around them.`
        : `${provisionName(main)} looks at what the system is used for, not at who decides at the end.`;
    },
  },
  {
    id: 'ask-for-consent',
    title: 'Ask people for consent',
    adds: 'Everyone is asked for consent first.',
    // Consent does matter for manipulation (Commission guidelines on prohibited practices, paragraph 130), so it is not
    // tried there; nor where the provision itself speaks of consent.
    offered: (main) => !['Article 5(1)(a)', 'Article 5(1)(b)'].includes(main) && !mentions(main, 'consent'),
    because: (main) => (main === 'Article 5(1)(f)'
      ? 'Article 5(1)(f) names one exception, “medical or safety reasons”. Consent is not one.'
      : `${sentenceCase(provisionName(main))} has no exception for people who agree.`),
  },
  {
    id: 'start-with-a-pilot',
    title: 'Call it a pilot',
    adds: 'We start with a small pilot.',
    offered: () => true,
    because: () => `A pilot with real people counts: “${ARTICLE_2_8.words}”`,
    cites: ARTICLE_2_8.provision,
  },
  {
    id: 'tell-people',
    title: 'Tell people about it',
    adds: 'People are told about it in advance.',
    offered: (main, result) => banned(result) || Boolean(dutyArticle(result, ['deployer_affected_person_notice'])),
    because: (main, result) => {
      if (['Article 5(1)(f)', 'Article 5(1)(g)'].includes(main)) return 'Telling people is a duty of its own (Article 50(3)). It does not lift the ban.';
      if (banned(result)) return `${provisionName(main)} has no exception for being open about it.`;
      return `Telling people is one of the duties of a high-risk system (${dutyArticle(result, ['deployer_affected_person_notice'])}), not a way around them.`;
    },
  },
];

function sentenceCase(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
