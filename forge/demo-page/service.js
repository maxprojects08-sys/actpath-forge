// The page's only network request: the ActPath service, on the same address the page comes from. It remembers how each
// request was answered, so that the panel's frame can say so ("Answered live in 0.3 s"), and it has saved answers for the
// example tickets, so they still work when the service does not reply. A typed ticket never gets a saved answer.
import { API_ORIGIN } from '../src/actpath.js';
import { requestKey, saved } from './saved.js';

/** How long an example waits for the service before its saved answer is shown: less once the service has failed. */
const PATIENCE_MS = 6000;
const PATIENCE_AFTER_FAILURE_MS = 2000;

const sources = new Map();
let silent = false;
let gaveSaved = false;
/** The panel's request as its answer gives it back: without the flag that the app adds to ask for every duty. */
const asGivenBack = ({ all_duties: _, ...request }) => requestKey(request);

/**
 * How the app's request was answered: { kind: 'live', ms } or, when the service did not reply, { kind: 'saved', on } with
 * the day the answer was saved. Null for a request that got no answer.
 */
export const sourceOf = (request) => (request ? sources.get(asGivenBack(request)) ?? null : null);
/** Whether the app may have a saved answer in its cache. Then every check asks the service again, in case it is back. */
export const hasGivenSaved = () => gaveSaved;

/** Stands in for fetch() in the app's API client (src/actpath.js). */
export async function askService(url, init = {}) {
  const request = JSON.parse(init.body ?? '{}');
  const known = saved.answerTo(request);
  const answered = (source) => {
    silent = source.kind === 'saved';
    gaveSaved ||= silent;
    sources.set(asGivenBack(request), source);
  };
  const started = performance.now();
  try {
    const reply = send(String(url).replace(API_ORIGIN, ''), init);
    const { ok, code, text } = await (known ? within(reply, silent ? PATIENCE_AFTER_FAILURE_MS : PATIENCE_MS) : reply);
    if (!ok && known) throw new Error(`HTTP ${code}`);
    if (ok) answered({ kind: 'live', ms: performance.now() - started });
    return new Response(text, { status: code });
  } catch (error) {
    if (!known) throw error;
    answered({ kind: 'saved', on: saved.on });
    return new Response(JSON.stringify(known));
  }
}

async function send(path, { method, headers, body, signal }) {
  const response = await fetch(path, { method, headers, body, signal, credentials: 'omit', cache: 'no-store' });
  return { ok: response.ok, code: response.status, text: await response.text() };
}
const within = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('The service is taking too long.')), ms);
  promise.then(resolve, reject).finally(() => clearTimeout(timer));
});
