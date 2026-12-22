// The words of the law behind each version, quoted from src/legal (consolidated text of 27 July 2026). Only the part
// that decides is quoted, always word for word: test/ship-version.test.js checks every quote against the full text.
import { ANNEX_III } from '../legal/annex-iii.js';
import { ARTICLES } from '../legal/articles.js';

/** What each provision covers, in the law's own words. */
export const COVERS = {
  'Article 5(1)(a)': 'subliminal techniques beyond a person’s consciousness or purposefully manipulative or deceptive techniques',
  'Article 5(1)(b)': 'exploits any of the vulnerabilities of a natural person or a specific group of persons due to their age, disability or a specific social or economic situation',
  'Article 5(1)(c)': 'the evaluation or classification of natural persons or groups of persons over a certain period of time based on their social behaviour or known, inferred or predicted personal or personality characteristics',
  'Article 5(1)(d)': 'to assess or predict the risk of a natural person committing a criminal offence, based solely on the profiling of a natural person or on assessing their personality traits and characteristics',
  'Article 5(1)(e)': 'create or expand facial recognition databases through the untargeted scraping of facial images from the internet or CCTV footage',
  'Article 5(1)(f)': 'to infer emotions of a natural person in the areas of workplace and education institutions',
  'Article 5(1)(g)': 'categorise individually natural persons based on their biometric data to deduce or infer their race, political opinions, trade union membership, religious or philosophical beliefs, sex life or sexual orientation',
  'Article 5(1)(h)': '‘real-time’ remote biometric identification systems in publicly accessible spaces for the purposes of law enforcement',
  'Annex III point 1(a)': 'remote biometric identification systems',
  'Annex III point 1(b)': 'biometric categorisation, according to sensitive or protected attributes or characteristics',
  'Annex III point 1(c)': 'intended to be used for emotion recognition',
  'Annex III point 2': 'safety components in the management and operation of critical digital infrastructure, road traffic, or in the supply of water, gas, heating or electricity',
  'Annex III point 3(a)': 'to determine access or admission or to assign natural persons to educational and vocational training institutions',
  'Annex III point 3(b)': 'to evaluate learning outcomes',
  'Annex III point 3(c)': 'assessing the appropriate level of education that an individual will receive or will be able to access',
  'Annex III point 3(d)': 'monitoring and detecting prohibited behaviour of students during tests',
  'Annex III point 4(a)': 'to analyse and filter job applications, and to evaluate candidates',
  'Annex III point 4(b)': 'to monitor and evaluate the performance and behaviour of persons in such relationships',
  'Annex III point 5(a)': 'to evaluate the eligibility of natural persons for essential public assistance benefits and services',
  'Annex III point 5(b)': 'to evaluate the creditworthiness of natural persons or establish their credit score',
  'Annex III point 5(c)': 'risk assessment and pricing in relation to natural persons in the case of life and health insurance',
  'Annex III point 5(d)': 'to evaluate and classify emergency calls by natural persons or to be used to dispatch, or to establish priority in the dispatching of, emergency first response services',
  'Annex III point 6(a)': 'to assess the risk of a natural person becoming the victim of criminal offences',
  'Annex III point 6(b)': 'as polygraphs or similar tools',
  'Annex III point 6(c)': 'to evaluate the reliability of evidence in the course of the investigation or prosecution of criminal offences',
  'Annex III point 6(d)': 'assessing the risk of a natural person offending or re-offending',
  'Annex III point 6(e)': 'the profiling of natural persons',
  'Annex III point 7(a)': 'as polygraphs or similar tools',
  'Annex III point 7(b)': 'to assess a risk, including a security risk, a risk of irregular migration, or a health risk, posed by a natural person',
  'Annex III point 7(c)': 'for the examination of applications for asylum, visa or residence permits',
  'Annex III point 7(d)': 'detecting, recognising or identifying natural persons',
  'Annex III point 8(a)': 'in researching and interpreting facts and the law and in applying the law to a concrete set of facts',
  'Annex III point 8(b)': 'influencing the outcome of an election or referendum or the voting behaviour of natural persons',
};

/** Article 6(3), the test every exempted version has to meet. */
export const EXCEPTION_TEST = 'including by not materially influencing the outcome of decision making';

/** The full text and EUR-Lex link of a provision as the engine names it ("Article 5(1)(f)", "Annex III point 4(a)"). */
export function provisionText(provision) {
  const name = String(provision ?? '');
  const point = /^Annex III point (.+)$/.exec(name)?.[1];
  return (point ? ANNEX_III[point] : ARTICLES[name]) ?? null;
}

/** "Annex III point 4(a)" -> "point 4(a) of Annex III", for running text. */
export function provisionName(provision) {
  const point = /^Annex III point (.+)$/.exec(String(provision ?? ''))?.[1];
  return point ? `point ${point} of Annex III` : String(provision ?? '');
}

/** The provisions of a verdict that decide whether it can ship: the banned practices first, then the high-risk uses. */
export function decidingProvisions(result) {
  const cited = (result?.verdict?.triggers ?? []).map(({ provision }) => String(provision ?? ''));
  // A practice the engine knows by its meaning has no phrase to point to. Only the legal basis names it then.
  const basis = (result?.verdict?.legal_basis ?? []).map(String).filter((name) => name.startsWith('Article 5('));
  const points = (result?.system?.annex_iii_points ?? []).map(({ point_code: code }) => `Annex III point ${code}`);
  const all = [...new Set([...cited, ...basis, ...points])].filter((name) => provisionText(name));
  const banned = all.filter((name) => name.startsWith('Article 5('));
  const highRisk = all.filter((name) => name.startsWith('Annex III'));
  return result?.verdict?.label === 'PROHIBITED' ? [...banned, ...highRisk] : highRisk;
}
