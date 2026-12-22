import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { bridgeErrorResponse, mergeAnswers, requestPayload, viewState } from './model.js';

/**
 * State machine shared by the Jira and Confluence panels.
 * `resolverKey` is the resolver function to call ('classifyPage' or 'classifyIssue'). Answers to ActPath's questions
 * accumulate here and are resent on every run, so the user answers each question once.
 */
export function useClassification(resolverKey, { autoRun = true, invoke = bridgeInvoke, warmUp = true } = {}) {
  const [answers, setAnswers] = useState({});
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(autoRun);
  const [checks, setChecks] = useState(0);
  const latest = useRef(0);
  const graphSnapshot = useRef(null);
  // Once the user says "check anyway" for text that does not look like AI, every later run (answers, retries) keeps it.
  const forced = useRef(false);

  const run = useCallback(async (nextAnswers, { fresh = false, reuseGraph = false } = {}) => {
    const ticket = ++latest.current;
    setLoading(true);
    try {
      // "Check again" asks for a fresh answer; everything else may reuse the server's cached one.
      /** @type {Record<string, any>} */
      const payload = { ...requestPayload(nextAnswers) };
      if (fresh) payload.fresh = true;
      if (reuseGraph && graphSnapshot.current) payload.graphSnapshot = graphSnapshot.current;
      if (forced.current) payload.force = true;
      const result = /** @type {any} */ (await invoke(resolverKey, payload));
      if (ticket === latest.current) {
        graphSnapshot.current = result?.graph?.snapshot ?? null;
        setResponse(result);
        setChecks((n) => n + 1);
      }
    } catch (error) {
      if (ticket === latest.current) {
        setResponse(bridgeErrorResponse(error));
      }
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [invoke, resolverKey]);

  useEffect(() => {
    if (warmUp) invoke('warmUp').catch(() => {});
    if (autoRun) run({});
    // Run once when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = useCallback((option) => {
    const next = mergeAnswers(answers, option);
    setAnswers(next);
    return run(next, { reuseGraph: true });
  }, [answers, run]);

  const retry = useCallback(() => run(answers, { fresh: true }), [answers, run]);

  const checkAnyway = useCallback(() => {
    forced.current = true;
    return run(answers);
  }, [answers, run]);

  const startOver = useCallback(() => {
    setAnswers({});
    return run({});
  }, [run]);

  const view = loading ? { kind: 'loading' } : viewState(response);
  return { view, response, answers, loading, checks, run, answer, retry, startOver, checkAnyway };
}
