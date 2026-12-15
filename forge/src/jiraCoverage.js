import { route } from '@forge/api';
import { ActPathError } from './actpath.js';
import { asUserJira, PROPERTY_KEY } from './jira.js';

const LIMIT = 25;
const SEARCH_TIMEOUT_MS = 10000;
const INTERNAL_LABELS = ['actpath-plan', 'actpath-incident'];
const TERMS = [
  // English
  'AI', 'machine learning', 'model', 'LLM', 'chatbot', 'classifier', 'scoring', 'recommendation', 'computer vision', 'biometric',
  // German
  'KI', 'künstliche Intelligenz', 'maschinelles Lernen', 'Klassifikator', 'biometrisch',
  // French
  'IA', 'intelligence artificielle', 'apprentissage automatique', 'classificateur', 'biométrique',
  // Spanish
  'inteligencia artificial', 'aprendizaje automático', 'clasificador', 'visión artificial', 'biométrico',
];

export function uncheckedJiraJql() {
  const keywords = TERMS.map((term) => `text ~ ${JSON.stringify(term.includes(' ') ? '"' + term + '"' : term)}`);
  const internalLabels = INTERNAL_LABELS.map((label) => JSON.stringify(label)).join(', ');
  return [
    'updated >= "-180d"',
    'aiActRisk IS EMPTY',
    `(labels IS EMPTY OR labels NOT IN (${internalLabels}))`,
    `(${keywords.join(' OR ')})`,
  ].join(' AND ') + ' ORDER BY updated DESC';
}

export async function jiraCoverage({ request = asUserJira, timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  const jql = uncheckedJiraJql();
  const controller = new AbortController();
  let timeoutId;
  const deadline = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new ActPathError('The Jira keyword search timed out. Try again.', 504));
      controller.abort();
    }, timeoutMs);
  });
  const search = async (path, body) => {
    const response = await request(path, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new ActPathError(`Jira returned HTTP ${response.status} for the keyword search.`, response.status);
    return response.json();
  };
  try {
    const found = await Promise.race([
      search(route`/rest/api/3/search/jql`, { jql, maxResults: LIMIT, fields: ['summary', 'labels'], properties: [PROPERTY_KEY] }),
      deadline,
    ]);
    const list = (found?.issues ?? []).slice(0, LIMIT);
    const issues = list.filter(({ key, fields, properties }) => key && !properties?.[PROPERTY_KEY]
      && !fields?.labels?.some((label) => INTERNAL_LABELS.includes(label)))
      .map(({ key, fields }) => ({ key, summary: fields?.summary ?? '', url: `/browse/${encodeURIComponent(key)}` }));
    const hasMore = Boolean(found?.nextPageToken) || found?.isLast === false;
    let remainingEstimate = null;
    if (hasMore) {
      try {
        const total = await Promise.race([search(route`/rest/api/3/search/approximate-count`, { jql }), deadline]);
        if (Number.isInteger(total?.count) && total.count > list.length) remainingEstimate = total.count - list.length;
      } catch {
        // The visible results are still usable if Jira cannot count later matches.
      }
    }
    return { issues, hasMore, remainingEstimate, terms: TERMS, searchUrl: `/issues/?jql=${encodeURIComponent(jql)}` };
  } finally {
    clearTimeout(timeoutId);
  }
}
