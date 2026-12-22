// The law's wording behind each case, from the files generated from data/ai_act.json.
import { ARTICLES } from '../legal/articles.js';
import { ANNEX_III } from '../legal/annex-iii.js';

const ANNEX_POINT = /^Annex III point (.+)$/;

/** { text, url } of a provision such as "Article 5(1)(f)" or "Annex III point 4(a)", verbatim. */
const provisionFor = (provision) => {
  const point = ANNEX_POINT.exec(provision)?.[1];
  return point ? ANNEX_III[point] : ARTICLES[provision];
};

/** @param {string} provision */
export const lawUrl = (provision) => provisionFor(provision).url;

/** @param {string} provision */
export const lawText = (provision) => provisionFor(provision).text;
