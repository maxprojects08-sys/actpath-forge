// The page's only network request: the ActPath service, on the same address the page comes from. It keeps what the
// panel's frame says about the answer ("Answered live in 0.3 s"), and it has saved answers for the example tickets, so
// they still work when the service does not reply. A typed ticket never gets a saved answer.
import { API_ORIGIN } from '../src/actpath.js';
import { saved } from './saved.js';
import { asksAboutOpenTicket } from './ticket-store.js';

/** How long an example waits for the service before its saved answer is shown. */
const PATIENCE_MS = 6000;

const listeners = new Set();
let status = { kind: 'asking' };
const set = (next) => { status = next; for (const listener of listeners) listener(); };
/**
 * What is known about the answer on screen, for useSyncExternalStore: asking, live (after `ms`), saved (the service did
 * not reply, so this is the answer saved on `on`) or failed.
 */
export const answerStatus = {
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  current: () => status,
  reset: () => set({ kind: 'asking' }),
};

/** Stands in for fetch() in the app's API client (src/actpath.js). */
export async function askService(url, init = {}) {
  const request = JSON.parse(init.body ?? '{}');
  // The panel's features ask "what if" questions of their own; the frame only speaks about the ticket's check.
  const report = (next) => { if (asksAboutOpenTicket(request)) set(next); };
  const known = saved.answerTo(request);
  const started = performance.now();
  try {
    const reply = send(String(url).replace(API_ORIGIN, ''), init);
    const { ok, code, text } = await (known ? within(reply, PATIENCE_MS) : reply);
    if (!ok && known) throw new Error(`HTTP ${code}`);
    report(ok ? { kind: 'live', ms: performance.now() - started } : { kind: 'failed' });
    return new Response(text, { status: code });
  } catch (error) {
    report(known ? { kind: 'saved', on: saved.on } : { kind: 'failed' });
    if (!known) throw error;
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
