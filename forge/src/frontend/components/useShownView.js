import { useEffect, useRef, useState } from 'react';

/**
 * The state to draw. "Check again" keeps the result on screen until the new one is there, so the panel does not jump:
 * the view stays the old result while `loading` is true. Other answers, or a first check, show the loading state.
 */
export function useShownView(state) {
  const answers = JSON.stringify(state.answers);
  const last = useRef(/** @type {{ answers: string | null, view: any }} */ ({ answers: null, view: null }));
  useEffect(() => { if (!state.loading) last.current = { answers, view: state.view }; });
  const same = state.loading && last.current.view?.kind === 'result' && last.current.answers === answers;
  return same ? { ...state, view: last.current.view } : state;
}

/**
 * The answers a saved result was based on, as the facts an answer option carries, or null when there were none.
 * @param {any} saved
 */
export function savedAnswers(saved) {
  const { role, annex_iii_points: points, answers } = saved?.request ?? {};
  const facts = { ...(answers ?? {}), ...(role ? { role } : {}), ...(Array.isArray(points) ? { annex_iii_points: points } : {}) };
  return Object.keys(facts).length ? facts : null;
}

/**
 * Answers an open question from the saved result, once, so nobody has to answer it again for the same text. The
 * header says which answers were used, with "Change answers" next to them. Returns true while that is happening.
 * @param {any} state @param {any} saved The saved result, or null when it does not count any more.
 */
export function useSavedAnswers(state, saved) {
  const [used, setUsed] = useState(false);
  const facts = savedAnswers(saved);
  const given = Object.keys(state.answers ?? {}).length > 0;
  const applies = !used && !given && Boolean(facts) && state.view.kind === 'question';
  useEffect(() => { if (given) setUsed(true); }, [given]);
  useEffect(() => {
    if (!applies) return;
    setUsed(true);
    void state.answer({ facts });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applies]);
  return applies;
}
