import { useEffect, useRef, useState } from 'react';
import { bridgeErrorResponse, surfaceError } from './model.js';

const TECHNICAL = /\bHTTP\s+\d{3}\b|\b(?:Type|Reference|Syntax)Error\b|\n\s*at\s+/i;
const IDLE = { kind: 'idle' };

/**
 * What went wrong and what to do next. The resolver's own sentence wins when it is plain English; protocol details
 * never reach the panel.
 * @param {any} reply a failed resolver reply ({ error?, code?, retryable? })
 * @param {string} fallback shown when the reply says nothing useful
 */
export function actionProblem(reply, fallback) {
  const raw = String(reply?.error ?? '').trim();
  const known = surfaceError(reply, fallback);
  const plain = raw && !TECHNICAL.test(raw) ? raw : known.message;
  const message = known.code === 'forbidden' && plain === raw && !/\bask\b/i.test(raw)
    ? `${raw} Ask a Jira or Confluence admin for access, then try again.` : plain;
  // The linked text is kept for ten minutes. After that the same call fails again until the person checks again.
  const expired = known.code === 'context_expired';
  return { message, retryable: reply?.retryable !== false && !expired, expired };
}

/**
 * The button of a failed action, as props for ActionError: the same call again, or a new check of the text when the
 * linked context has run out.
 * @param {{ retryable?: boolean, expired?: boolean }} action
 * @param {() => any} retry
 * @param {(() => any) | undefined} onCheckAgain
 * @param {string} [retryLabel]
 */
export const nextStep = (action, retry, onCheckAgain, retryLabel = 'Try again') => (action.expired && onCheckAgain
  ? { retryLabel: 'Check again', onRetry: onCheckAgain }
  : { retryLabel, onRetry: action.retryable ? retry : null });

/**
 * State that belongs to `subject` (the answers and the text a card is about). When the subject changes it goes back to
 * `initial`, and an answer still on its way for the old subject, or for a closed panel, is dropped.
 * @template T
 * @param {any} subject
 * @param {T} initial
 * @returns {[T, (value: T) => void, string]}
 */
export function useStateFor(subject, initial) {
  const key = JSON.stringify(subject ?? null);
  const [held, setHeld] = useState({ key, value: initial });
  const current = useRef(/** @type {string | null} */ (key));
  current.current = key;
  useEffect(() => {
    current.current = key;
    return () => { current.current = null; };
  }, [key]);
  const set = (value) => { if (current.current === key) setHeld({ key, value }); };
  return [held.key === key ? held.value : initial, set, key];
}

/**
 * One action of a card (save, create, verify ...). A second click while the first call is on its way sends nothing:
 * saving writes a comment, so a double click counts. The outcome belongs to `subject`, see useStateFor.
 * `run(task, { failed, interrupted })` resolves with the reply when it is ok, otherwise with undefined. `interrupted` is
 * for a call that never came back, so a write may have gone through in part: say what to check.
 * @param {any} [subject]
 * @returns {{ kind: 'idle' | 'busy' | 'done' | 'error', reply?: any, message?: string, retryable?: boolean, expired?: boolean,
 *   run: (task: () => Promise<any>, texts: { failed: string, interrupted: string }) => Promise<any>, reset: () => void }}
 */
export function useAction(subject = null) {
  const [state, setState, key] = useStateFor(subject, /** @type {any} */ (IDLE));
  const running = useRef(/** @type {string | null} */ (null));

  const run = async (task, { failed, interrupted }) => {
    if (running.current === key) return undefined;
    running.current = key;
    setState({ kind: 'busy' });
    try {
      const reply = await task();
      if (reply?.ok) {
        setState({ kind: 'done', reply });
        return reply;
      }
      setState({ kind: 'error', ...actionProblem(reply, failed) });
    } catch (error) {
      const reply = bridgeErrorResponse(error);
      const access = reply.code === 'forge_auth' || reply.code === 'forbidden';
      setState({ kind: 'error', ...(access ? actionProblem(reply, interrupted) : { message: interrupted, retryable: true }) });
    } finally {
      if (running.current === key) running.current = null;
    }
    return undefined;
  };
  return { ...state, run, reset: () => setState(IDLE) };
}
