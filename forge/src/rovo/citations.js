import { citationKey } from './citation-label.js';
import { CITATION_EXCERPTS, CITATION_GRAPH_VERSION } from './citation-excerpts.js';

/** Pair an existing backend link with a graph excerpt only when provision, version and source agree. */
export function legalCitation(article, url, graphVersion) {
  if (typeof url !== 'string' || typeof article !== 'string') return null;
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.origin !== 'https://eur-lex.europa.eu' || parsed.username || parsed.password) return null;
  const item = { article, url };
  const key = citationKey(article);
  if (graphVersion !== CITATION_GRAPH_VERSION || !Object.hasOwn(CITATION_EXCERPTS, key)) return item;
  const [law, anchor, quote] = CITATION_EXCERPTS[key];
  if (parsed.searchParams.get('uri') === law && parsed.hash.split('.')[0] === anchor) item.quote = quote;
  return item;
}

export function verdictCitations(result) {
  const basis = result.verdict?.legal_basis ?? [];
  const version = result.provenance?.graph_version;
  const sources = new Map((result.citations ?? []).map(({ article, eurlex_url }) => [citationKey(article), eurlex_url]));
  return basis.map((article) => legalCitation(article, sources.get(citationKey(article)), version)).filter(Boolean);
}
