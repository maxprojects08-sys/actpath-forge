// Client for the ActPath graph API and the helpers that turn its answer into agent and Jira text.
import { fetch } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash } from 'node:crypto';
import { looksEnglish, mayNotDescribeRealUse } from './screening.js';
import { ENGINE_MODE } from './engine/mode.js';
import { penaltyFor } from './legal/penalties.js';
import { factSource, GRAPH_CONTEXT_HEADING } from './frontend/components/model.js';

const screenedText = Symbol('screenedText');

export const API_ORIGIN = 'https://actpath-forge-api.vercel.app';
// UI resolvers get 25 s in total, so a first try and one retry must fit inside it.
const TIMEOUT_MS = 12000;
const RETRY_TIMEOUT_MS = 10000;

export class ActPathError extends Error {
  /**
   * @param {string} message plain-language text the panel or agent shows as is
   * @param {number} [status] HTTP-like status
   * @param {string} [code] what failed, so the panel can pick its title and action (see ERROR_CODES)
   */
  constructor(message, status, code) {
    super(message);
    this.name = 'ActPathError';
    this.status = status;
    this.code = code ?? codeForStatus(status);
  }
}

/**
 * Error codes shared with the panels. `api_*` codes are failures of the ActPath API itself; the others come from
 * the input or from Jira and Confluence.
 */
export const ERROR_CODES = {
  api_not_found: { retryable: true },
  api_server: { retryable: true },
  api_timeout: { retryable: true },
  api_network: { retryable: true },
  api_auth: { retryable: false },
  api_rejected: { retryable: false },
  invalid_input: { retryable: false },
  empty_input: { retryable: false },
  no_ai_described: { retryable: false },
  dossier_page: { retryable: false },
  not_found: { retryable: false },
  forbidden: { retryable: false },
  site_error: { retryable: true },
  prohibited: { retryable: false },
  no_duties: { retryable: false },
  is_subtask: { retryable: false },
  no_subtask_type: { retryable: false },
  plan_item: { retryable: false },
  unknown: { retryable: true },
};

function codeForStatus(status) {
  if (status === 400 || status === 422) return 'invalid_input';
  if (status === 404) return 'not_found';
  if (status === 401 || status === 403) return 'forbidden';
  if (typeof status === 'number' && status >= 500) return 'site_error';
  return 'unknown';
}

/** The ActPath API answered with an HTTP error: say which kind, in words a panel user can act on. */
export function apiHttpError(status, serverMessage, { local = false } = {}) {
  if (local && status === 404) {
    return new ActPathError('The local ActPath engine does not support this request. Try again or ask an admin to check the app version.', status, 'api_not_found');
  }
  if (local && status >= 500) {
    return new ActPathError('The local ActPath engine could not complete this request. Try again in a moment.', status, 'api_server');
  }
  if (status === 404) {
    return new ActPathError('The ActPath service did not answer at its usual address (HTTP 404). It may be redeploying. Nothing is wrong with your content. Try again in a few minutes.', 404, 'api_not_found');
  }
  if (status === 401 || status === 403) {
    return new ActPathError(`The ActPath service refused this app's request (HTTP ${status}). An admin needs to check the app's access to ActPath.`, status, 'api_auth');
  }
  if (status === 429) {
    return new ActPathError('The ActPath service is busy right now (HTTP 429). Wait a minute and try again.', 429, 'api_server');
  }
  if (status >= 500) {
    return new ActPathError(`The ActPath service had a problem on its side (HTTP ${status}). Try again in a moment.`, status, 'api_server');
  }
  return new ActPathError(serverMessage ?? `The ActPath service could not use this request (HTTP ${status}).`, status, 'api_rejected');
}

/**
 * The shared key the backend can require (ACTPATH_FORGE_KEYS on Vercel), from the encrypted Forge variable
 * ACTPATH_API_KEY. Unset: no header, and the backend answers as before.
 */
export function keyHeader(env = process.env) {
  const key = String(env?.ACTPATH_API_KEY ?? '').trim();
  return key ? { 'X-ActPath-Key': key } : {};
}

async function call(path, { method = 'GET', body, timeoutMs = TIMEOUT_MS } = {}) {
  if (ENGINE_MODE === 'local') {
    try {
      const { localCall } = await import('./engine/local.js');
      return await localCall(path, { method, body });
    } catch (error) {
      // Local initialization and runtime failures must never fall back to egress
      // or suggest changing the judged app's network permission.
      const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599
        ? error.status : 503;
      throw apiHttpError(status, error?.message, { local: true });
    }
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(`${API_ORIGIN}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...keyHeader() },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!response.ok) {
      throw apiHttpError(response.status, data?.error?.message);
    }
    return data;
  } catch (error) {
    if (error instanceof ActPathError) throw error;
    if (error?.name === 'AbortError') {
      throw new ActPathError(`The ActPath service did not answer within ${Math.round(timeoutMs / 1000)} seconds. It may be starting up. Try again.`, 504, 'api_timeout');
    }
    throw new ActPathError('Forge could not connect to the ActPath service. Check that the app is allowed to reach actpath-forge-api.vercel.app, then try again.', 502, 'api_network');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Wake the serverless API while the user reads the panel, so the first classification is fast. */
export async function warmUp() {
  try { await call('/api/health'); return true; } catch { return false; }
}

const ROLES = new Set(['provider', 'deployer']);

/** The inputs a panel or agent may set; anything else in a payload (title, description, context) is ignored. */
export function userInputs(payload) {
  const p = payload ?? {};
  return { role: p.role, annexIiiPoints: p.annexIiiPoints, answers: p.answers, answersJson: p.answersJson, asOf: p.asOf };
}

// E-mail addresses, web links and account ids decide nothing under the AI Act, so they are replaced before the text
// leaves Atlassian. A link such as ".../Recruitment-CV-screening" would otherwise be read as what the system does.
const MASKS = [
  [/(?:https?:\/\/|www\.)[^\s<>()[\]"']*[^\s<>()[\]"'.,;:!?]/gi, '[link]'],
  [/[^\s@<>()[\]"',;]{1,64}@[^\s@<>()[\]"',;]{1,255}\.[a-z]{2,24}/gi, '[email]'],
  [/\[~accountid:[^\]\s]{1,128}\]|\b\d{6}:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '@person'],
];
/** Text as it leaves Atlassian. The saved fingerprint still covers the original text. */
export const masked = (text) => MASKS.reduce((out, [pattern, token]) => out.replace(pattern, token), String(text ?? ''));

/** Build the classify request from tool inputs. Strings only, since Rovo and MCP pass strings. */
export function buildRequest({ description, title, role, annexIiiPoints, answers, answersJson, asOf }) {
  if (!description || !String(description).trim()) throw new ActPathError('There is no description of the AI system to classify.', 400);
  const request = { description: masked(description).slice(0, 10000) };
  if (title) request.title = masked(title).slice(0, 255);
  const cleanRole = role ? String(role).trim().toLowerCase() : '';
  if (cleanRole) {
    if (!ROLES.has(cleanRole)) throw new ActPathError('role must be "provider" or "deployer".', 400);
    request.role = cleanRole;
  }
  const points = parsePoints(annexIiiPoints);
  if (points !== null) request.annex_iii_points = points;
  let parsed = answers ?? {};
  if (answersJson && String(answersJson).trim()) {
    let given;
    try { given = JSON.parse(String(answersJson)) ?? {}; } catch { /* refused below */ }
    if (!given || typeof given !== 'object' || (Array.isArray(given) && given.length)) {
      throw new ActPathError('answersJson must be a JSON object, for example {"human_final_decision": true}.', 400);
    }
    parsed = { ...parsed, ...given };
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.keys(parsed).length) {
    const rest = { ...parsed };
    if (rest.role && !request.role) request.role = rest.role;
    delete rest.role;
    if (request.annex_iii_points === undefined) {
      const answered = parsePoints(rest.annex_iii_points);
      if (answered !== null) request.annex_iii_points = answered;
    }
    delete rest.annex_iii_points;
    if (Object.keys(rest).length) request.answers = rest;
  }
  if (asOf && String(asOf).trim()) {
    const day = String(asOf).trim();
    const parsed = new Date(`${day}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
      throw new ActPathError('asOf must be a valid calendar date like 2027-08-02.', 400);
    }
    request.as_of = day;
  }
  return request;
}

/** Every use in Annex III, by point code. Point 2 (critical infrastructure) has no letters. */
const LETTERS = { 1: 'abc', 2: '', 3: 'abcd', 4: 'ab', 5: 'abcd', 6: 'abcde', 7: 'abcd', 8: 'ab' };
const ANNEX_III_CODES = new Set(Object.entries(LETTERS).flatMap(([n, letters]) => (letters ? [...letters].map((l) => `${n}(${l})`) : [n])));

/**
 * Annex III point codes as an array, [] for a confirmed "none", or null when nothing was given.
 * The list replaces what ActPath reads in the text, so a code it does not know ("4", "employment") must never pass:
 * it would count as "no Annex III use" and turn a high-risk system into MINIMAL. Common spellings are understood.
 */
export function parsePoints(value) {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value) && !value.length) return [];
  const text = (Array.isArray(value) ? value.join(', ') : String(value)).trim();
  if (!text) return null;
  if (/^none(?: of (?:these|them))?\.?$/i.test(text)) return [];
  const tokens = text.toLowerCase()
    .replace(/annex\s*iii/g, ' ')
    // "4 (a)", "(4)(a)", "4a" and "4.a" are all 4(a).
    .replace(/\(?\b([1-8])\)?(?:\s*\(\s*([a-e])\s*\)|\.?([a-e])\b)/g, (_, n, a, b) => ` ${n}(${a ?? b}) `)
    .split(/[,;|"'[\]\s]+/).map((token) => token.replace(/[.:]+$/, '')).filter(Boolean);
  const codes = [...new Set(tokens.filter((token) => ANNEX_III_CODES.has(token)))];
  const unknown = tokens.filter((token) => /\d/.test(token) && !ANNEX_III_CODES.has(token));
  if (!codes.length || unknown.length) {
    throw new ActPathError(`"${text.slice(0, 60)}" is not an Annex III point. Use codes from 1(a) to 8(b), such as 4(a) or 5(b) (critical infrastructure is just 2), "none" if the user confirmed that no Annex III use applies, or leave it out.`, 400);
  }
  return codes;
}

const RETRYABLE = new Set(['api_timeout', 'api_network', 'api_server']);

// Classification results are cached in app storage for a few hours, keyed by a hash of the exact request (text,
// role, answers, date). Opening the panel again, saving after a check and the byline all reuse it, so the
// ActPath API is called once per distinct question. The key is a hash, and the stored answer drops the system title
// the API derives from the text, so no sentence of the work item or page is kept (only the short phrases ActPath
// matched, such as "job applicants", stay in `system.understood`). Entries are ignored after CACHE_TTL_MS.
export const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
// Forge storage also deletes the entry after that time: the short phrases in it are the user's own words.
let cacheStore = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value, { ttl: { value: CACHE_TTL_MS / 3600000, unit: 'HOURS' } }),
};

/** Replace the cache store (tests), or pass null to turn the cache off. */
export function setClassifyCache(store) { cacheStore = store; }

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
  }
  return value;
}

export function classifyCacheKey(request) {
  const canonical = JSON.stringify(sortKeys(request ?? {}));
  return `classify:v1:${createHash('sha256').update(canonical).digest('hex')}`;
}

/** The result as stored in the cache: everything except the title the API derived from the text. */
export function forCache(result) {
  if (!result?.system || !('title' in result.system)) return result;
  const { title: _dropped, ...system } = result.system;
  return { ...result, system };
}

async function cacheRead(key, now, request) {
  if (!cacheStore) return null;
  try {
    const entry = await cacheStore.get(key);
    if (!entry || typeof entry.at !== 'number' || now - entry.at >= CACHE_TTL_MS) return null;
    const result = entry.result;
    // Give back the title the caller sent (a work item summary or page title); text-only requests get none.
    return result?.system ? { ...result, system: { title: request?.title ?? null, ...result.system } } : result;
  } catch { return null; }
}

async function cacheWrite(key, result, now) {
  if (!cacheStore || !result || !['classified', 'needs_input'].includes(result.status)) return;
  try { await cacheStore.set(key, { at: now, result: forCache(result) }); } catch { /* a cache miss next time is fine */ }
}

// Admin opt-ins that change what the backend is asked, all off by default (Forge settings, see review.js):
// financialSectorEnabled -> financial_sector_rules (Articles 17(4), 18(3), 19(2), 26(5), 72(4), 74(6));
// productRouteEnabled -> annex_i_route (Annex I act, Article 43(3), Article 11(2), Article 2(2)).
// Same storage key and rule as review.js SETTINGS_KEY / normaliseSettings (not imported: review.js imports this file).
const OPT_INS = [['financialSectorEnabled', 'financial_sector_rules'], ['productRouteEnabled', 'annex_i_route']];
let optInSettings = async () => {
  try { return (await kvs.get('actpath-settings')) ?? {}; } catch { return {}; }
};

/** Replace how the opt-in settings are read (tests): read() returns the stored settings object. */
export function setOptInSettings(read) { optInSettings = read; }

/** Replace how the financial-sector setting is read (tests). */
export function setFinancialSectorSetting(read) { optInSettings = async () => ({ financialSectorEnabled: await read() }); }

async function withOptIns(input) {
  if (!input) return input;
  const settings = await optInSettings();
  const flags = Object.fromEntries(OPT_INS.filter(([setting, flag]) => settings?.[setting] === true && !(flag in input))
    .map(([, flag]) => [flag, true]));
  return Object.keys(flags).length ? { ...input, ...flags } : input;
}

export async function classify(input, { now = Date.now(), fresh = false } = {}) {
  // Only an opted-in site sends a flag, so every other request (and its cache key) stays as before.
  const request = await withOptIns(input);
  const key = classifyCacheKey(request);
  if (!fresh) {
    const cached = await cacheRead(key, now, request);
    if (cached) return withDisplayEvidence(cached, request);
  }
  let result;
  try {
    result = await call('/api/forge/classify', { method: 'POST', body: request });
  } catch (error) {
    // A cold serverless start or a dropped connection: one retry, since the call is read-only.
    if (error instanceof ActPathError && RETRYABLE.has(error.code) && error.status !== 429) {
      result = await call('/api/forge/classify', { method: 'POST', body: request, timeoutMs: RETRY_TIMEOUT_MS });
    } else throw error;
  }
  await cacheWrite(key, result, now);
  return withDisplayEvidence(result, request);
}

/**
 * Run a saved check again when nobody can answer a question. A result saved before the financial-sector rules were
 * turned on has no answer to their question; it only adds notes, so "not sure" keeps the verdict and every duty.
 */
export async function classifySaved(request, run = classify) {
  const result = await run(request);
  return result?.question?.id === 'financial_sector'
    ? run({ ...request, answers: { ...request.answers, financial_sector: 'unsure' } }) : result;
}

function withDisplayEvidence(result, request) {
  if (!result) return result;
  const penalty = penaltyFor(result.verdict);
  const answers = confirmedFacts(request);
  const understood = result.system?.understood;
  const system = Array.isArray(understood) ? {
    ...result.system,
    understood: understood.map((item) => ({
      ...item, source: factSource(item, { answers, text: request?.description }),
    })),
  } : result.system;
  const output = { ...result, ...(system ? { system } : {}), ...(penalty ? { penalty } : {}) };
  Object.defineProperty(output, screenedText, { value: request?.description });
  return output;
}

const LABEL_SLUG = { 'HIGH-RISK': 'high-risk', PROHIBITED: 'prohibited', 'POSSIBLY PROHIBITED': 'prohibited' };

/** The Jira label for a verdict, e.g. aiact-high-risk. */
export function labelFor(verdictLabel) {
  if (!verdictLabel) return null;
  const slug = LABEL_SLUG[verdictLabel] ?? String(verdictLabel).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug ? `aiact-${slug}` : null;
}

/**
 * Every date on which this system's duties apply, as [{date, count}] sorted by date: the backend's full list
 * ("deadlines") when it sends one, otherwise counted from the duties it returned (at most 12).
 */
export function dutyDates(result) {
  const valid = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d ?? ''));
  if (Array.isArray(result?.deadlines) && result.deadlines.length) {
    return result.deadlines.filter((g) => valid(g.date)).map((g) => ({ date: g.date, count: Number(g.duty_count) || 0 }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  const counts = new Map();
  for (const duty of result?.duties ?? []) {
    if (valid(duty.applies_from)) counts.set(duty.applies_from, (counts.get(duty.applies_from) ?? 0) + 1);
  }
  const next = result?.next_deadline;
  if (next && valid(next.date)) counts.set(next.date, Math.max(counts.get(next.date) ?? 0, Number(next.duty_count) || 0));
  return [...counts.entries()].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));
}

/** What is stored on the work item as the searchable issue property. */
export function issueProperty(result, request) {
  return {
    riskLabel: result.verdict?.label ?? null,
    plainLabel: result.verdict?.plain_label ?? null,
    role: result.system?.role ?? null,
    annexIiiPoints: (result.system?.annex_iii_points ?? []).map((p) => p.point_code).join(',') || null,
    nextDeadline: result.next_deadline?.date ?? null,
    dutyCount: result.duty_count ?? 0,
    dutyDates: dutyDates(result),
    articles: (result.citations ?? []).map((c) => c.article),
    graphVersion: result.provenance?.graph_version ?? null,
    // The day the result was saved, never a date the caller sent: an as-of view must not backdate the record.
    classifiedOn: new Date().toISOString().slice(0, 10),
    evaluatedAsOf: result.provenance?.as_of ?? null,
    request: { role: request.role ?? null, annex_iii_points: request.annex_iii_points ?? null, answers: request.answers ?? null },
  };
}

/**
 * The facts already confirmed for this system, as one object: role, Annex III points and answers. Accepts a
 * classify request ({role, annex_iii_points, answers}) or raw action inputs ({role, annexIiiPoints, answersJson}).
 */
export function confirmedFacts(input) {
  if (!input || typeof input !== 'object') return {};
  let request = input;
  if (!('answers' in input) && !('annex_iii_points' in input)) {
    try { request = buildRequest({ ...input, description: 'x' }); } catch { return {}; }
  }
  const facts = { ...(request.answers ?? {}) };
  if (request.role) facts.role = request.role;
  if (Array.isArray(request.annex_iii_points)) facts.annex_iii_points = request.annex_iii_points;
  return facts;
}

/**
 * A short answer for a Rovo agent or MCP client: verdict, duties with dates and articles, or the question to ask.
 * With the request, every answer option carries a ready answersJson (earlier answers plus that option), and a
 * classified result carries the answersJson to reuse for follow-ups, so the agent never has to merge JSON itself.
 */
export const NON_ENGLISH_NOTE = 'This text does not look like English. ActPath reads English only, so it may have missed facts '
  + 'and this result must not be presented as final. Tell the user, then call classify-ai-system with a faithful English '
  + 'translation of the description (add and drop nothing) and present that result instead.';

export const NOT_REAL_USE_NOTE = 'This text says that something is not used, was removed or turned down, is hypothetical, or it '
  + 'quotes someone else. The classifier can read a practice named in the text as if the system does it. Before presenting '
  + 'the result, tell the user this and ask whether the system really does what the verdict relies on; if not, classify a '
  + 'description of only what the system does today.';

export function forAgent(result, source, request, { text } = {}) {
  const known = request ? confirmedFacts(request) : null;
  const rawText = typeof text === 'string' ? masked(text).trim() : null;
  const prefix = rawText ? `${rawText}\n\n${GRAPH_CONTEXT_HEADING}\n` : null;
  const screened = result[screenedText];
  const linkedText = prefix && screened?.startsWith(prefix) ? screened.slice(prefix.length) : undefined;
  const system = linkedText && Array.isArray(result.system?.understood) ? {
    ...result.system,
    understood: result.system.understood.map((item) => ({
      ...item, source: factSource(item, { answers: known, text: rawText, linkedText }),
    })),
  } : result.system;
  const out = {
    status: result.status,
    source: source ?? undefined,
    system,
    disclaimer: result.disclaimer,
  };
  const read = text ?? request?.description;
  if (read && !looksEnglish(read)) {
    out.notices = ['non_english'];
    out.languageNote = NON_ENGLISH_NOTE;
  }
  if (read && mayNotDescribeRealUse(read)) {
    out.notices = [...(out.notices ?? []), 'not_real_use'];
    out.realUseNote = NOT_REAL_USE_NOTE;
  }
  if (result.status === 'needs_input') {
    out.question = known && result.question
      ? {
        ...result.question,
        options: (result.question.options ?? []).map((o) => ({ ...o, answersJson: JSON.stringify({ ...known, ...(o.facts ?? {}) }) })),
      }
      : result.question;
    out.candidateUses = result.candidate_uses;
    out.howToAnswer = known
      ? 'Ask the user this question in plain words and offer the options by their labels. When they choose, call the same tool again with that option\'s "answersJson" exactly as given.'
      : 'Ask the user this question in plain words, then call the same tool again with the chosen option\'s "facts" as answersJson.';
    return out;
  }
  out.verdict = result.verdict;
  const penalty = result.penalty ?? penaltyFor(result.verdict);
  if (penalty) out.penalty = penalty;
  out.duties = (result.duties ?? []).map((d) => ({
    id: d.id, title: d.title, summary: d.summary, article: d.article, url: d.eurlex_url, appliesFrom: d.applies_from, inForce: d.in_force,
    ...(d.financial_sector_note ? { financialSectorNote: d.financial_sector_note } : {}),
  }));
  if (result.market_surveillance_authority) out.marketSurveillanceAuthority = result.market_surveillance_authority;
  if (result.product_route) out.productRoute = result.product_route;
  out.dutyCount = result.duty_count;
  if (Array.isArray(result.duty_ids)) out.dutyIds = result.duty_ids;
  out.nextDeadline = result.next_deadline;
  out.candidateUses = result.candidate_uses?.length ? result.candidate_uses : undefined;
  out.provenance = result.provenance;
  if (result.article_6_3) out.article63 = article63ForAgent(result.article_6_3);
  if (known && Object.keys(known).length) out.answersJson = JSON.stringify(known);
  return out;
}

/**
 * The Article 6(3) route for a high-risk Annex III result: whether it is open, the four tasks with the change to try
 * in compare-what-if (as a JSON string the agent passes on unchanged), and what relying on it requires.
 */
export function article63ForAgent(guide) {
  return {
    open: guide.open === true,
    whyClosed: guide.why_closed ?? undefined,
    test: guide.test,
    url: guide.url,
    tasks: (guide.tasks ?? []).map((t) => ({ article: t.article, title: t.title, summary: t.summary, change: JSON.stringify(t.change ?? {}) })),
    ifUsed: guide.if_used ?? [],
    deployerNote: guide.deployer_note ?? undefined,
    caveat: guide.caveat,
  };
}

/**
 * The Jira comment written when a result is saved, as ADF. When the text that was checked (`sentText`) holds linked work,
 * only words of the work item itself (`ownText`) are quoted: people who can open this item may not see the linked one.
 */
export function commentAdf(result, { ownText, sentText } = {}) {
  const flat = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const readLinkedWork = String(sentText ?? '').includes(GRAPH_CONTEXT_HEADING);
  const quotable = (quote) => !readLinkedWork || flat(masked(ownText)).includes(flat(quote));
  const text = (value, marks) => ({ type: 'text', text: String(value), ...(marks ? { marks } : {}) });
  const link = (value, href) => text(value, [{ type: 'link', attrs: { href } }]);
  const paragraph = (...content) => ({ type: 'paragraph', content });
  const v = result.verdict;
  const content = [
    paragraph(text('EU AI Act check (ActPath): ', [{ type: 'strong' }]), text(`${v?.label ?? 'No verdict'}${v?.plain_label ? ` · ${v.plain_label}` : ''}`)),
  ];
  if (v?.why) content.push(paragraph(text(v.why)));
  for (const t of (v?.triggers ?? []).slice(0, 3)) {
    content.push(quotable(t.quote)
      ? paragraph(text('Because the text says '), text(`"…${t.quote}…"`, [{ type: 'em' }]), text(` → ${t.provision}`))
      : paragraph(text(`Because of words in linked work, not repeated here because not everyone may see it → ${t.provision}`)));
  }
  const role = result.system?.role;
  const points = (result.system?.annex_iii_points ?? []).map((p) => `Annex III ${p.point_code}`).join(', ');
  content.push(paragraph(text(`Role: ${role ?? 'not confirmed'}${points ? ` · Use: ${points}` : ''}`)));
  const duties = result.duties ?? [];
  if (duties.length) {
    content.push({
      type: 'bulletList',
      content: duties.map((d) => ({
        type: 'listItem',
        content: [paragraph(
          text(`${d.title} `),
          d.eurlex_url ? link(d.article, d.eurlex_url) : text(d.article),
          ...(d.applies_from ? [text(d.in_force ? ` · in force since ${d.applies_from}` : ` · applies from ${d.applies_from}`)] : []),
        )],
      })),
    });
    if (result.duty_count > duties.length) content.push(paragraph(text(`and ${result.duty_count - duties.length} more duties.`)));
  }
  const p = result.provenance;
  if (p) content.push(paragraph(text(`${p.verified_claims}/${p.total_claims} claims re-checked against the legal graph (${p.graph_version}). ${result.disclaimer}`, [{ type: 'em' }])));
  return { type: 'doc', version: 1, content };
}
