// The card of "Beat the law": closed, a case, or the score.
import React from 'react';
import { Box, Button, Heading, Inline, Stack, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { caseById, ROUND_SIZE, scoreRound } from '../../quiz/round.js';
import { QuizCase } from './QuizCase.jsx';
import { CaseTiles, oneLine, Scoreboard } from './QuizParts.jsx';
import { QuizScore, statsSentence } from './QuizScore.jsx';

// The game has its own purple, the colour of the player on the scoreboard: the whole card while it invites, its top while
// a round is on.
const look = /** @type {const} */ ({ borderColor: 'color.border.discovery', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'radius.large' });
const invitation = xcss({ ...look, backgroundColor: 'color.background.discovery', padding: 'space.250' });
const card = xcss({ ...look, backgroundColor: 'elevation.surface', overflow: 'hidden' });
const top = xcss({ backgroundColor: 'color.background.discovery', paddingInline: 'space.250', paddingBlock: 'space.150' });
const table = xcss({ padding: 'space.250' });
const words = xcss({ flexGrow: 1, width: '0px', minWidth: '260px' });

/** @param {{ stats: any, onPlay: () => void }} props */
function Closed({ stats, onPlay }) {
  const played = statsSentence(stats);
  return (
    <Inline space="space.250" rowSpace="space.200" alignBlock="center" shouldWrap>
      <Box xcss={words}>
        <Stack space="space.050">
          <Heading as="h2" size="medium">Beat the law</Heading>
          <BoxedText>Can you spot a banned AI? Five cases from the European Commission’s guidelines, one minute.</BoxedText>
          {played ? <BoxedText size="small" color="color.text.subtle">{played}</BoxedText> : null}
        </Stack>
      </Box>
      <Inline space="space.250" alignBlock="center">
        <Scoreboard you={0} law={0} size="large" />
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
  if (!round) return <Box xcss={invitation}><Closed stats={stats} onPlay={onPlay} /></Box>;
  const rights = round.given.map(({ id, answer }) => caseById(id).answer === answer);
  const you = rights.filter(Boolean).length;
  const ended = round.at === ROUND_SIZE;
  return (
    <Box xcss={card}>
      <Box xcss={top}>
        <Stack space="space.075">
          <Inline space="space.100" alignBlock="center" spread="space-between">
            <Inline space="space.150" alignBlock="baseline" shouldWrap>
              <Heading as="h2" size="small">Beat the law</Heading>
              {ended ? null : <BoxedText color="color.text.subtle">{oneLine(`Case ${round.at + 1} of ${ROUND_SIZE}`)}</BoxedText>}
            </Inline>
            <Button appearance="subtle" spacing="compact" onClick={onClose}>Close</Button>
          </Inline>
          <Inline space="space.150" rowSpace="space.075" alignBlock="center" shouldWrap>
            <CaseTiles given={rights} at={round.at} total={ROUND_SIZE} />
            {ended ? null : <Scoreboard you={you} law={rights.length - you} />}
          </Inline>
        </Stack>
      </Box>
      <Box xcss={table}>
        {ended ? (
          <QuizScore score={scoreRound(round.given)} stats={stats} counted={round.counted} onAgain={onPlay} />
        ) : (
          <QuizCase key={round.at} item={round.cases[round.at]} chosen={round.given[round.at]?.answer ?? null}
            nextLabel={round.at === ROUND_SIZE - 1 ? 'See the score' : 'Next case'} onChoose={onChoose} onNext={onNext} />
        )}
      </Box>
    </Box>
  );
}
