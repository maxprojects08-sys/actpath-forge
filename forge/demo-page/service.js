// The page's only network requests: to the ActPath service, on the same address the page comes from. It remembers how each
// request was answered, so that the page can say so ("Answered live in 0.3 s"). The answers to the example tickets were
// recorded: they are there at once while the service is asked, and also when it does not reply. A typed ticket never gets
// a recorded answer.
import { API_ORIGIN } from '../src/actpath.js';
import { isAbout, requestKey, saved } from './saved.js';

/** How long an example waits for the service before the page says that it did not reply: less once that has happened. */
const PATIENCE_MS = 6000;
const PATIENCE_AFTER_FAILURE_MS = 2000;

const sources = new Map();
let silent = false;
/** The panel's request as its answer gives it back: without the flag that the app adds to ask for every duty. */
const asGivenBack = ({ all_duties: _, ...request }) => requestKey(request);

/**
 * How the app's request was answered: { kind: 'live', ms }, { kind: 'recorded', on } with the day of the recording, or
 * { kind: 'silent', on } for a recorded answer that stays because the service did not reply. Null when it got no answer.
 */
export const sourceOf = (request) => (request ? sources.get(asGivenBack(request)) ?? null : null);

const heard = new Map();
/** What the service has said about a ticket while this page is open, { request, response }, or null. */
export const heardAbout = (ticket) => [...heard.values()].find(isAbout(ticket)) ?? null;

const replaying = new Set();
/**
 * Runs the app on the recording: as long as `run` lasts, the service is not asked about this ticket. Resolves to the
 * app's reply, or to null when there is no answer yet. What the service said before is in the app's own cache.
 */
export async function replay({ summary, description }, run) {
  const text = `${summary}\n\n${description}`;
  replaying.add(text);
  try {
    const reply = await run();
    return reply?.ok ? reply : null;
  } finally { replaying.delete(text); }
}

/** After a pause of this length the service may be asleep again. */
const AWAKE_MS = 4 * 60_000;
let woken = -Infinity;
/**
 * Wakes the service while the visitor still reads or types: after a quiet hour its first answer takes a few seconds, and
 * the next ones a fraction of one. The request has no word of the visitor in it. Without an answer nothing is lost.
 */
export function wake() {
  if (performance.now() - woken < AWAKE_MS) return;
  woken = performance.now();
  fetch('/api/health', { credentials: 'omit', cache: 'no-store' }).catch(() => {});
}

/** Stands in for fetch() in the app's API client (src/actpath.js). */
export async function askService(url, init = {}) {
  const request = JSON.parse(init.body ?? '{}');
  const known = saved.answerTo(request);
  const answered = (source) => sources.set(asGivenBack(request), source);
  if ([...replaying].some((text) => request.description?.startsWith(text))) {
    if (!known) return new Response('{}', { status: 404 });
    answered({ kind: 'recorded', on: saved.on });
    return new Response(JSON.stringify(known));
  }
  try {
    const { since, reply } = send(String(url).replace(API_ORIGIN, ''), init);
    const { ok, code, text } = await (known ? within(reply, silent ? PATIENCE_AFTER_FAILURE_MS : PATIENCE_MS) : reply);
    if (!ok && known) throw new Error(`HTTP ${code}`);
    if (ok) {
      silent = false;
      answered({ kind: 'live', ms: performance.now() - since });
      heard.set(requestKey(request), { request, response: JSON.parse(text) });
    }
    return new Response(text, { status: code });
  } catch (error) {
    if (!known) throw error;
    silent = true;
    answered({ kind: 'silent', on: saved.on });
    return new Response(JSON.stringify(known));
  }
}

const onTheWay = new Map();
/** Sends a request, or joins the same request when it is already on its way. */
function send(path, init) {
  const key = `${path} ${init.body}`;
  if (!onTheWay.has(key)) {
    onTheWay.set(key, { since: performance.now(), reply: fetchText(path, init).finally(() => onTheWay.delete(key)) });
  }
  return onTheWay.get(key);
}
async function fetchText(path, { method, headers, body, signal }) {
  const response = await fetch(path, { method, headers, body, signal, credentials: 'omit', cache: 'no-store' });
  return { ok: response.ok, code: response.status, text: await response.text() };
}
const within = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('The service is taking too long.')), ms);
  promise.then(resolve, reject).finally(() => clearTimeout(timer));
});
