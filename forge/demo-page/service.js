// The page's only network request: the ActPath service, on the same address the page comes from. It keeps what the
// panel's frame says about the answer ("Answered in 0.3 s"), and it has saved answers for the example tickets, so
// they still work when the service does not answer. A typed ticket never gets a saved answer.
import { API_ORIGIN } from '../src/actpath.js';
import saved from './saved-answers.json';

/** How long an example waits for the service before its saved answer is shown. */
const PATIENCE_MS = 6000;

let status = { kind: 'idle' };
let nextIsFirst = true;
const listeners = new Set();
const report = (next) => { status = next; for (const listener of listeners) listener(); };

/**
 * What is known about the answer on screen, for useSyncExternalStore: idle, asking, live (`ms`), confirmed (a saved
 * answer that the service has just repeated), saved (`on`, the service did not answer), outdated (the service now
 * answers differently), or failed.
 */
export const answerStatus = {
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  current: () => status,
};

const canonical = (value) => (Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value);
export const requestKey = (request) => JSON.stringify(canonical(request));
const answers = new Map(saved.answers.map(({ request, response }) => [requestKey(request), response]));

function savedAnswer(body) {
  try { return answers.get(requestKey(JSON.parse(body))) ?? null; } catch { return null; }
}

/** Saved answers count the days to the next date from the day they were saved, so count again from today. */
function forToday(answer, today = new Date()) {
  const date = answer.next_deadline?.date;
  if (!date) return answer;
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today.toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  return { ...answer, next_deadline: { ...answer.next_deadline, days } };
}
const reply = (answer) => new Response(JSON.stringify(forToday(answer)), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** Only what the reader sees decides whether two answers are the same: not dates of checking or build numbers. */
const essence = ({ status: state, verdict, question, duties, duty_count: count }) => requestKey({ state, verdict, question, count, duties: (duties ?? []).map(({ id, applies_from: from }) => [id, from]) });

const send = (path, init) => fetch(path, { method: init.method, headers: init.headers, body: init.body, signal: init.signal, credentials: 'omit', cache: 'no-store' });
const within = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('The service is taking too long.')), ms);
  promise.then(resolve, reject).finally(() => clearTimeout(timer));
});

async function repeatLive(path, init, shown) {
  try {
    const response = await send(path, { ...init, signal: undefined });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    report({ kind: essence(await response.json()) === essence(shown) ? 'confirmed' : 'outdated' });
  } catch { report({ kind: 'saved', on: saved.on }); }
}

/** Stands in for fetch() in the app's API client (src/actpath.js). */
export async function askService(url, init = {}) {
  const path = String(url).replace(API_ORIGIN, '');
  if (path !== '/api/forge/classify') return send(path, init);
  const known = savedAnswer(init.body);
  const first = nextIsFirst;
  nextIsFirst = false;
  if (first && known) {
    // The service may be asleep when the page opens. Show the first example at once and repeat it live behind it.
    report({ kind: 'asking' });
    repeatLive(path, init, known);
    return reply(known);
  }
  report({ kind: 'asking' });
  const started = performance.now();
  try {
    const answer = send(path, init).then(async (response) => ({ response, text: await response.text() }));
    const { response, text } = await (known ? within(answer, PATIENCE_MS) : answer);
    if (!response.ok && known) throw new Error(`HTTP ${response.status}`);
    report(response.ok ? { kind: 'live', ms: Math.round(performance.now() - started) } : { kind: 'failed' });
    return new Response(text, { status: response.status, headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    if (!known) { report({ kind: 'failed' }); throw error; }
    report({ kind: 'saved', on: saved.on });
    return reply(known);
  }
}
