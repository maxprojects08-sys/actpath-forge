// The end of a round of "Beat the law": the score, one line per case, what Article 4 asks and the totals of the site.
import React from 'react';
import { Box, Button, Heading, Inline, Stack, Strong, Text, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { lawText, lawUrl } from '../../quiz/law.js';
import { caseById } from '../../quiz/round.js';
import { formatDate, plural } from '../components/model.js';
import { AnswerChip, LawQuote, PointTile, Scoreboard } from './QuizParts.jsx';

const FOLLOW_UP = [
  'The law is trickier than it looks. Now you know five answers more.',
  'The law is trickier than it looks. One point is a start.',
  'A close one. The small details decide.',
  'A close one. Two cases got past you.',
  'Well played. Only one case got past you.',
  'A clean sweep. Nothing got past you.',
];

/** True for every round: tests/test_quiz_cases.py and test/quiz.live.test.js ask the engine for all 24 cases. */
const ACTPATH_TOO = 'ActPath gets all five right from the same words, by rules and without a language model. It reads your work items and pages the same way.';

/** @param {{ right: number, total: number }} score */
const headline = ({ right, total }) => (right > total - right
  ? `You beat the law ${right} to ${total - right}`
  : `The law wins ${total - right} to ${right}`);

/**
 * "Played 14 times on this site since 21 Dec 2026, 68% right." Null while there are too few rounds.
 * @param {any} stats from the quizStats or quizFinish resolver
 */
export function statsSentence(stats) {
  if (!stats?.since) return null;
  const hardest = stats.hardest ? ` Most people get “${stats.hardest.name}” wrong.` : '';
  return `Played ${plural(stats.rounds, 'time')} on this site since ${formatDate(stats.since)}, ${stats.share}% right.${hardest}`;
}

// Beside the scoreboard where 280px are left for it, below it on a narrow screen.
const result = xcss({ flexGrow: 1, width: '280px' });
const row = xcss({ borderBottomWidth: 'border.width', borderBottomStyle: 'solid', borderBottomColor: 'color.border', paddingBlock: 'space.100' });
const caseName = xcss({ flexGrow: 1, minWidth: '150px', paddingInlineEnd: 'space.100' });
// As wide as the longest answer, so that the answers of all five cases stand in two columns.
const yours = xcss({ width: '200px' });
const theirs = xcss({ width: '215px' });

/** @param {{ entry: { id: string, answer: string, correct: string, right: boolean } }} props */
function CaseRow({ entry }) {
  const said = (words, answer) => (
    <Inline space="space.100" alignBlock="center">
      <BoxedText color="color.text.subtle">{words}</BoxedText>
      {answer ? <AnswerChip answer={answer} /> : null}
    </Inline>
  );
  return (
    <Box xcss={row}>
      <Inline space="space.150">
        <PointTile right={entry.right} />
        <Box xcss={xcss({ flexGrow: 1 })}>
          <Inline rowSpace="space.050" alignBlock="center" shouldWrap>
            <Box xcss={caseName}><Text weight="semibold">{caseById(entry.id).name}</Text></Box>
            <Box xcss={yours}>{said('You said', entry.answer)}</Box>
            <Box xcss={theirs}>{entry.right ? said('so does the law') : said('the law says', entry.correct)}</Box>
          </Inline>
        </Box>
      </Inline>
    </Box>
  );
}

const literacy = xcss({ backgroundColor: 'color.background.discovery', borderRadius: 'radius.medium', padding: 'space.200' });

/** Article 4 has applied since 2 February 2025, with its current wording since 27 July 2026: data/ai_act.json, date_article4 and date_article4_amended. */
function LiteracyBox() {
  return (
    <Box xcss={literacy}>
      <Stack space="space.150">
        <Stack space="space.050">
          <Heading as="h4" size="small">This is AI literacy, and the EU AI Act already asks for it</Heading>
          <BoxedText>
            Article 4 has applied since 2 February 2025 to every organisation that provides or uses AI in the EU. Every round helps train
            your team.
          </BoxedText>
        </Stack>
        <LawQuote quote={lawText('Article 4(1)').replace(/^1\. /, '')} provision="Article 4(1)" url={lawUrl('Article 4(1)')}
          border="color.border.discovery" note="wording in force since 27 July 2026" />
      </Stack>
    </Box>
  );
}

/**
 * @param {{ score: any, stats: any, counted: 'saving' | 'yes' | 'no' | null, onAgain: () => void }} props
 *   `counted`: whether this round is in the totals of the site yet; null where nobody counts
 */
export function QuizScore({ score, stats, counted, onAgain }) {
  const sentence = statsSentence(stats);
  return (
    <Stack space="space.300" testId="actpath-quiz-score">
      <Inline space="space.300" rowSpace="space.200" alignBlock="center" shouldWrap>
        <Scoreboard you={score.right} law={score.total - score.right} size="large" />
        <Box xcss={result}>
          <Stack space="space.050">
            <Heading as="h3" size="large">{headline(score)}</Heading>
            <BoxedText>{FOLLOW_UP[score.right]}</BoxedText>
            <BoxedText size="small" color="color.text.subtle">{ACTPATH_TOO}</BoxedText>
          </Stack>
        </Box>
      </Inline>
      <Stack space="space.0">
        {score.cases.map((entry) => <CaseRow key={entry.id} entry={entry} />)}
      </Stack>
      <LiteracyBox />
      <Inline space="space.200" rowSpace="space.150" alignBlock="center" spread="space-between" shouldWrap>
        {counted ? <Stack space="space.050">
          {counted === 'no' ? <BoxedText>This round could not be added to the totals of your site. Your score is not affected.</BoxedText> : null}
          {sentence ? <BoxedText><Strong>{sentence}</Strong></BoxedText> : null}
          <BoxedText size="small" color="color.text.subtle">
            {sentence
              ? 'ActPath counts rounds, never who played. These totals can go with your AI literacy records.'
              : 'ActPath counts rounds, never who played. The totals of your site appear after five rounds.'}
          </BoxedText>
        </Stack> : null}
        <Button appearance="primary" onClick={onAgain}>Play again</Button>
      </Inline>
    </Stack>
  );
}
