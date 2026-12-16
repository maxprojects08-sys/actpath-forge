import { forAgent } from '../actpath.js';
import { legalCitation, verdictCitations } from './citations.js';

export function forRovo(result, ...args) {
  const answer = forAgent(result, ...args);
  if (answer.status !== 'classified') return answer;
  const citations = verdictCitations(result);
  if (citations.length) answer.verdict = { ...answer.verdict, citations };
  answer.duties = answer.duties.map((duty) => {
    const citation = legalCitation(duty.article, duty.url, result.provenance?.graph_version);
    return citation?.quote ? { ...duty, quote: citation.quote } : duty;
  });
  return answer;
}
