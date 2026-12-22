// "Beat the law": a one-minute quiz on real examples of the European Commission. It is AI literacy training (Article 4),
// and it needs nothing on the site: no project, no AI work item, no setup. This file holds the state of the game and
// talks to the resolvers; QuizCard.jsx draws it.
import React, { useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { dealRound, ROUND_SIZE } from '../../quiz/round.js';
import { QuizCard } from './QuizCard.jsx';

/** A resolver's answer, or null when it failed: the game goes on without the totals of the site. */
async function ask(invoke, key, payload) {
  try {
    const answer = await invoke(key, payload);
    return answer?.ok ? answer : null;
  } catch { return null; }
}

const newRound = ({ cases }) => ({ cases, at: 0, given: [], counted: 'saving' });

/**
 * The register passes its `data` to every feature; this one does not need it.
 * @param {{ data?: any, hidden?: boolean, invoke?: (key: string, payload?: any) => Promise<any>, open?: boolean, counts?: boolean }} props
 *   `hidden` keeps the round for later. `open`: with the first case on screen from the start, where the player has already
 *   asked to play. `counts` is false where there is no site to keep totals for (the demo page)
 */
export function BeatTheLaw({ hidden = false, invoke = bridgeInvoke, open = false, counts = true }) {
  const [first] = useState(() => (open ? dealRound([], { opening: true }) : null));
  const [round, setRound] = useState(/** @type {any} */ (first && newRound(first))); // see QuizCard
  const [stats, setStats] = useState(/** @type {any} */ (null));
  const seen = useRef(/** @type {string[]} */ (first?.seen ?? []));

  useEffect(() => {
    if (counts) ask(invoke, 'quizStats').then((answer) => { if (answer) setStats(answer.stats); });
  }, [invoke, counts]);

  // The fifth answer ends the round, and its answers are sent once: the list does not change any more after that.
  const finished = round?.given.length === ROUND_SIZE ? round.given : null;
  useEffect(() => {
    if (!finished || !counts) return;
    ask(invoke, 'quizFinish', { answers: finished }).then((answer) => {
      if (answer) setStats(answer.stats);
      // A slow answer may arrive when the next round is already on screen: it belongs to its own round only.
      setRound((now) => (now?.given === finished ? { ...now, counted: answer ? 'yes' : 'no' } : now));
    });
  }, [finished, invoke, counts]);

  const play = () => {
    // Nobody has played on this site yet, or its totals are still on their way: start with the round that explains the law best.
    const dealt = dealRound(seen.current, { opening: !stats?.rounds });
    seen.current = dealt.seen;
    setRound(newRound(dealt));
  };
  // The first answer to a case counts: a second click, however fast, changes nothing.
  const choose = (answer) => setRound((now) => (
    now.given.length > now.at ? now : { ...now, given: [...now.given, { id: now.cases[now.at].id, answer }] }));

  if (hidden) return null;
  return (
    <QuizCard round={counts ? round : round && { ...round, counted: null }} stats={stats} onPlay={play} onChoose={choose}
      onNext={() => setRound({ ...round, at: round.at + 1 })} onClose={() => setRound(null)} />
  );
}
