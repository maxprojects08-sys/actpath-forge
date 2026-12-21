// "Beat the law": a one-minute quiz on real examples of the European Commission. It is AI literacy training (Article 4),
// and it needs nothing on the site: no project, no AI work item, no setup.
import React, { useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, Stack, Text, xcss } from '@forge/react';
import { dealRound, ROUND_SIZE, scoreRound } from '../../quiz/round.js';
import { QuizCase } from './QuizCase.jsx';
import { CaseTiles, Scoreboard } from './QuizParts.jsx';
import { QuizScore, statsSentence } from './QuizScore.jsx';

const card = xcss({
  backgroundColor: 'elevation.surface', borderColor: 'color.border', borderStyle: 'solid', borderWidth: '1px', borderRadius: 'radius.xlarge', padding: 'space.250',
});

/**
 * The register passes its `data` to every feature; this one does not need it. `deal` is replaced in tests and previews to
 * get known cases.
 * @param {{ data?: any, invoke?: (key: string, payload?: any) => Promise<any>, deal?: typeof dealRound }} props
 */
export function BeatTheLaw({ invoke = bridgeInvoke, deal = dealRound }) {
  // { cases, seen, at: index of the case on screen (ROUND_SIZE: the score), given: [{ id, answer }], counted }
  const [round, setRound] = useState(/** @type {any} */ (null));
  const [stats, setStats] = useState(/** @type {any} */ (null));
  const seen = useRef(/** @type {string[]} */ ([]));
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    // The game works without the totals, so a failure here only leaves the line about them out.
    invoke('quizStats').then((answer) => { if (live.current && answer?.ok) setStats(answer.stats); }, () => {});
    return () => { live.current = false; };
  }, [invoke]);

  const play = () => {
    const dealt = deal(seen.current, { opening: !stats?.rounds });
    seen.current = dealt.seen;
    setRound({ cases: dealt.cases, at: 0, given: [], counted: 'saving' });
  };

  const finish = async (cases, given) => {
    const answer = await invoke('quizFinish', { answers: given }).catch(() => null);
    if (!live.current) return;
    if (answer?.ok) setStats(answer.stats);
    // A slow answer may arrive when the next round is already on screen: it belongs to its own round only.
    setRound((now) => (now?.cases === cases ? { ...now, counted: answer?.ok ? 'yes' : 'no' } : now));
  };

  const choose = (answer) => {
    // A second click on an answer changes nothing: the first one counts.
    if (round.given.length > round.at) return;
    const given = [...round.given, { id: round.cases[round.at].id, answer }];
    setRound({ ...round, given });
    if (given.length === ROUND_SIZE) finish(round.cases, given);
  };

  if (!round) {
    const played = statsSentence(stats);
    return (
      <Box xcss={card}>
        <Inline space="space.200" rowSpace="space.200" alignBlock="center" spread="space-between" shouldWrap>
          <Stack space="space.050">
            <Heading as="h2" size="small">Beat the law</Heading>
            <Text>Can you spot a banned AI? Five real cases, one minute.</Text>
            {played ? <Text size="small" color="color.text.subtle">{played}</Text> : null}
          </Stack>
          <Inline space="space.200" alignBlock="center">
            <Scoreboard you={0} law={0} />
            <Button appearance="primary" onClick={play}>Play</Button>
          </Inline>
        </Inline>
      </Box>
    );
  }

  const rights = round.given.map(({ id, answer }) => round.cases.find((item) => item.id === id).answer === answer);
  const you = rights.filter(Boolean).length;
  const ended = round.at === ROUND_SIZE;
  return (
    <Box xcss={card}>
      <Stack space="space.250">
        <Inline space="space.200" rowSpace="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Inline space="space.200" rowSpace="space.050" alignBlock="center" shouldWrap>
            <Heading as="h2" size="small">Beat the law</Heading>
            {ended ? null : <CaseTiles given={rights} at={round.at} total={ROUND_SIZE} />}
            {ended ? null : <Text color="color.text.subtle">{`Case ${round.at + 1} of ${ROUND_SIZE}`}</Text>}
          </Inline>
          {ended ? <CaseTiles given={rights} total={ROUND_SIZE} /> : <Scoreboard you={you} law={rights.length - you} />}
        </Inline>
        {ended ? (
          <QuizScore score={scoreRound(round.given)} stats={stats} counted={round.counted} onAgain={play} onClose={() => setRound(null)} />
        ) : (
          <QuizCase key={round.at} item={round.cases[round.at]} chosen={round.given[round.at]?.answer ?? null}
            nextLabel={round.at === ROUND_SIZE - 1 ? 'See the score' : 'Next case'}
            onChoose={choose} onNext={() => setRound({ ...round, at: round.at + 1 })} />
        )}
      </Stack>
    </Box>
  );
}
