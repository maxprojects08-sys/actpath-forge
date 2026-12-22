// Runs the backlog X-ray from the browser: one search, then many small checks, so the list grows while the person watches
// and no single call comes near Forge's 25 seconds. Late answers after "Stop" or a new run are dropped.
import { useCallback, useEffect, useRef, useState } from 'react';
import { bridgeErrorResponse, surfaceError } from '../components/model.js';
import { isListed, nextRunSize, RUN_SIZE, savedSummary, worstFirst } from './xrayModel.js';

const KEYS_PER_CALL = 4;
const LANES = 2;
// The ActPath service allows a burst and then a few checks per second. "Busy" work items go back in the line.
const BUSY_WAIT_MS = 2500;
const MAX_TRIES = 4;
// Whole calls in a row without a single check: the service is down, so the run ends instead of failing on and on.
const MAX_LOST_CALLS = 2;
const SAVES_PER_CALL = 3;
// How a call ends that Forge or the connection cut off: what it wrote before that is unknown (components/model.js).
const CUT_OFF = new Set(['forge_timeout', 'forge_error']);

/** `read` and `unread` count what the search found in Jira: read so far, and still waiting by Jira's own estimate. */
const EMPTY = {
  phase: 'closed', total: null, candidates: [], results: {}, order: [], active: [], target: 0,
  nextPageToken: null, read: 0, unread: null, seconds: null, error: null, adding: null, added: null,
};
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Every checked work item with what the search knew about it, in the order the checks came in. */
function checkedItems({ candidates, results }) {
  const about = Object.fromEntries(candidates.map((candidate) => [candidate.key, candidate]));
  return Object.values(results).map((result) => ({ ...about[result.key], ...result }));
}

/** The end of a run: the list is put in order once, most serious first, and then stays put while the person works on it. */
const settle = (state, phase, more = {}) => ({ ...state, phase, active: [], ...more, order: worstFirst(checkedItems(state).filter(isListed)).map(({ key }) => key) });

/** @param {{ invoke: (key: string, payload?: any) => Promise<any>, initial?: any, busyWaitMs?: number }} options */
export function useXray({ invoke, initial, busyWaitMs = BUSY_WAIT_MS }) {
  const [state, setState] = useState({ ...EMPTY, ...initial });
  // The number of the current run. Anything that comes back for an older number is ignored.
  const run = useRef(0);
  // When the current run began, and the seconds the runs before it took.
  const clock = useRef({ at: 0, before: 0 });
  const seconds = () => clock.current.before + Math.max(1, Math.round((Date.now() - clock.current.at) / 1000));
  const saving = useRef(false);
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => () => { run.current += 1; }, []);

  const ask = useCallback(async (key, payload) => {
    try { return await invoke(key, payload); } catch (error) { return bridgeErrorResponse(error); }
  }, [invoke]);

  /** Check `keys` in small calls. Resolves to an error response when the service cannot be reached at all. */
  const checkAll = useCallback(async (mine, keys) => {
    const line = [...keys];
    const tries = {};
    let failure = null;
    let lost = 0;
    const lane = async () => {
      while (line.length && !failure && mine === run.current) {
        const batch = line.splice(0, KEYS_PER_CALL);
        setState((now) => (mine === run.current ? { ...now, active: [...now.active, ...batch] } : now));
        const answer = await ask('xrayCheck', { keys: batch });
        if (mine !== run.current) return;
        const results = answer?.ok ? answer.results ?? [] : [];
        const busy = results.filter(({ key, outcome }) => outcome === 'busy' && (tries[key] = (tries[key] ?? 0) + 1) < MAX_TRIES).map(({ key }) => key);
        const settled = results.filter(({ key }) => !busy.includes(key))
          .map((item) => (item.outcome === 'busy' ? { ...item, outcome: 'failed', reason: 'The ActPath service is busy.' } : item));
        line.push(...busy);
        const failed = settled.filter(({ outcome }) => outcome === 'failed');
        lost = failed.length && failed.length === results.length ? lost + 1 : 0;
        if (!answer?.ok) failure = answer ?? {};
        else if (lost >= MAX_LOST_CALLS || (failed.length && failed.length === keys.length)) failure = { error: failed[0].reason, code: failed[0].code };
        setState((now) => (mine === run.current ? {
          ...now,
          active: now.active.filter((key) => !batch.includes(key)),
          results: { ...now.results, ...Object.fromEntries(settled.map((item) => [item.key, item])) },
        } : now));
        if (busy.length) await wait(busyWaitMs);
      }
    };
    await Promise.all(Array.from({ length: LANES }, lane));
    return failure;
  }, [ask, busyWaitMs]);

  /** Start over, or go on with what is waiting and then with Jira's next page. */
  const go = useCallback(async (fresh) => {
    run.current += 1;
    const mine = run.current;
    // Work items that failed are waiting again, so going on also retries them.
    const kept = Object.fromEntries(Object.entries(latest.current.results).filter(([, { outcome }]) => outcome !== 'failed'));
    const before = fresh ? EMPTY : { ...latest.current, results: kept };
    clock.current = { at: Date.now(), before: before.seconds ?? 0 };
    let { candidates, nextPageToken, total, read, unread } = before;
    const waitingIn = (list) => list.filter(({ key }) => !before.results[key]);
    setState({ ...before, phase: 'searching', error: null, added: null, active: [] });
    if (fresh || (waitingIn(candidates).length < RUN_SIZE && nextPageToken)) {
      const found = await ask('xrayStart', nextPageToken ? { nextPageToken } : undefined);
      if (mine !== run.current) return;
      if (!found?.ok) { setState((now) => ({ ...now, phase: 'error', error: found ?? {} })); return; }
      const known = new Set(candidates.map(({ key }) => key));
      candidates = [...candidates, ...found.candidates.filter(({ key }) => !known.has(key))];
      nextPageToken = found.nextPageToken ?? null;
      total = found.total ?? total;
      read += found.read ?? 0;
      unread = nextPageToken && Number.isInteger(found.matches) ? Math.max(found.matches - read, 0) : null;
    }
    const waiting = waitingIn(candidates);
    const keys = waiting.slice(0, nextRunSize(waiting.length)).map(({ key }) => key);
    setState((now) => ({ ...now, phase: 'checking', candidates, nextPageToken, total, read, unread, target: Object.keys(before.results).length + keys.length }));
    const failure = await checkAll(mine, keys);
    if (mine !== run.current) return;
    const took = seconds();
    setState((now) => settle(now, failure ? 'error' : 'done', { error: failure, seconds: took }));
  }, [ask, checkAll]);

  const stop = useCallback(() => {
    run.current += 1;
    // Stopped before the first answer: there is nothing to show, so the card goes back to its start.
    const took = seconds();
    setState((now) => (Object.keys(now.results).length ? settle(now, 'stopped', { seconds: took }) : EMPTY));
  }, []);

  /** One answer from the person: check that work item again with it. */
  const answer = useCallback(async (key, facts) => {
    const known = { ...latest.current.results[key]?.facts, ...facts };
    setState((now) => ({ ...now, active: [...now.active, key] }));
    const response = await ask('xrayCheck', { keys: [key], facts: known });
    const result = response?.ok ? response.results?.[0] : null;
    setState((now) => {
      const old = now.results[key];
      // The person started a new run meanwhile.
      if (!old) return now;
      // Without new deciding words the old ones stay, with the question they led to.
      const settled = result && result.outcome !== 'busy' && result.outcome !== 'failed'
        ? { saysAi: old.saysAi, ...(result.quote ? {} : { quote: old.quote, questionId: old.questionId }), ...result, facts: known, answered: true }
        : { ...old, problem: 'The answer could not be checked. Try again in a moment.' };
      return { ...now, active: now.active.filter((item) => item !== key), results: { ...now.results, [key]: settled } };
    });
  }, [ask]);

  /** Add findings to the register, a few per call. Resolves to true when the register may have changed. */
  const save = useCallback(async (keys) => {
    // A second click must not write a second comment, also before the disabled button is drawn.
    if (saving.current || !keys.length) return false;
    saving.current = true;
    const done = [];
    setState((now) => ({ ...now, added: null, adding: { keys, done: 0 } }));
    for (let at = 0; at < keys.length; at += SAVES_PER_CALL) {
      const items = keys.slice(at, at + SAVES_PER_CALL).map((key) => {
        const { facts, label } = latest.current.results[key];
        return { key, facts: { ...facts }, expected: label };
      });
      const response = await ask('xraySave', { items });
      const results = response?.ok ? response.results
        : items.map(({ key }) => ({ key, ...(CUT_OFF.has(response?.code) ? { outcome: 'unanswered' } : { outcome: 'failed', reason: surfaceError(response).message }) }));
      done.push(...results);
      const saved = results.filter(({ outcome }) => outcome === 'saved' || outcome === 'already').map(({ key }) => key);
      setState((now) => ({
        ...now, adding: { keys, done: done.length },
        results: { ...now.results, ...Object.fromEntries(saved.map((key) => [key, { ...now.results[key], saved: true }])) },
      }));
    }
    saving.current = false;
    const added = savedSummary(done);
    setState((now) => ({ ...now, adding: null, added }));
    return added.added > 0 || added.unsure;
  }, [ask]);

  const items = checkedItems(state);
  const found = items.filter(isListed);
  const place = (item) => { const at = state.order.indexOf(item.key); return at < 0 ? state.order.length : at; };
  return {
    ...state, items, found: [...found].sort((a, b) => place(a) - place(b)), waiting: state.candidates.length - items.length, more: Boolean(state.nextPageToken),
    start: () => go(true), resume: () => go(false), stop, answer, save,
  };
}
