// The card of "Beat the law": closed, a case, or the score.
import React from 'react';
import { Box, Button, Heading, Inline, Stack, Text, xcss } from '@forge/react';
import { caseById, ROUND_SIZE, scoreRound } from '../../quiz/round.js';
import { QuizCase } from './QuizCase.jsx';
import { CaseTiles, oneLine, Scoreboard } from './QuizParts.jsx';
import { QuizScore, statsSentence } from './QuizScore.jsx';

const card = xcss({
  backgroundColor: 'elevation.surface', borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'radius.large', padding: 'space.250',
});

/** @param {{ stats: any, onPlay: () => void }} props */
function Closed({ stats, onPlay }) {
  const played = statsSentence(stats);
  return (
    <Inline space="space.200" rowSpace="space.200" alignBlock="center" spread="space-between" shouldWrap>
      <Stack space="space.050">
        <Heading as="h2" size="small">Beat the law</Heading>
        <Text>Can you spot a banned AI? Five cases from the European Commission’s guidelines, one minute.</Text>
        {played ? <Text size="small" color="color.text.subtle">{played}</Text> : null}
      </Stack>
      <Inline space="space.200" alignBlock="center">
        <Scoreboard you={0} law={0} />
        <Button appearance="primary" onClick={onPlay}>Play</Button>
      </Inline>
    </Inline>
  );
}

/**
 * @param {{ round: { cases: any[], at: number, given: { id: string, answer: string }[], counted: 'saving' | 'yes' | 'no' | null } | null,
 *   stats: any, onPlay: () => void, onChoose: (answer: string) => void, onNext: () => void, onClose: () => void }} props
 *   `round`: null while the card is closed; `at` is the case on screen, ROUND_SIZE for the score. `counted`: see QuizScore.
 */
export function QuizCard({ round, stats, onPlay, onChoose, onNext, onClose }) {
  if (!round) return <Box xcss={card}><Closed stats={stats} onPlay={onPlay} /></Box>;
  const rights = round.given.map(({ id, answer }) => caseById(id).answer === answer);
  const you = rights.filter(Boolean).length;
  const ended = round.at === ROUND_SIZE;
  return (
    <Box xcss={card}>
      <Stack space="space.250">
        <Inline space="space.200" rowSpace="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Inline space="space.150" alignBlock="center">
            <Heading as="h2" size="small">Beat the law</Heading>
            <CaseTiles given={rights} at={round.at} total={ROUND_SIZE} />
          </Inline>
          <Inline space="space.150" rowSpace="space.100" alignBlock="center" shouldWrap>
            {ended ? null : (
              <>
                <Text color="color.text.subtle">{oneLine(`Case ${round.at + 1} of ${ROUND_SIZE}`)}</Text>
                <Scoreboard you={you} law={rights.length - you} />
              </>
            )}
            <Button appearance="subtle" spacing="compact" onClick={onClose}>Close</Button>
          </Inline>
        </Inline>
        {ended ? (
          <QuizScore score={scoreRound(round.given)} stats={stats} counted={round.counted} onAgain={onPlay} />
        ) : (
          <QuizCase key={round.at} item={round.cases[round.at]} chosen={round.given[round.at]?.answer ?? null}
            nextLabel={round.at === ROUND_SIZE - 1 ? 'See the score' : 'Next case'} onChoose={onChoose} onNext={onNext} />
        )}
      </Stack>
    </Box>
  );
}
