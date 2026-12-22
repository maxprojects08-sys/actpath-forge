// One case of "Beat the law": the text, the four answers and, once one is chosen, what the law says.
import React from 'react';
import { Bleed, Box, Button, Heading, Icon, Inline, Link, Pressable, Stack, Text, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { DOCUMENTS } from '../../quiz/cases.js';
import { lawUrl } from '../../quiz/law.js';
import { AnswerChip, LawQuote, PointChip } from './QuizParts.jsx';
import { optionFor, OPTIONS } from './quizLook.js';

// About half a space on each side of a word, so marking the words hardly moves them. A token, because UI Kit drops a width
// in pixels on some sites, and the words would then run together.
const word = (background) => xcss({ paddingInline: 'space.050', ...(background ? { backgroundColor: background } : {}) });

/**
 * The case text with the words that decide it marked like with a highlighter. A UI Kit heading holds plain text only, so
 * the marked version sets the words one by one; before the answer it is one normal heading.
 * @param {{ text: string, clue: string, color: string }} props
 */
function MarkedText({ text, clue, color }) {
  const start = text.indexOf(clue);
  const split = (part, background) => part.split(' ').filter(Boolean).map((item) => ({ item, background }));
  // Punctuation that follows the marked words stays with the last of them.
  const end = start + clue.length + (/^[.,:;]+/.exec(text.slice(start + clue.length))?.[0].length ?? 0);
  const all = [...split(text.slice(0, start)), ...split(text.slice(start, end), color), ...split(text.slice(end))];
  return (
    <Bleed inline="space.050">
      <Inline shouldWrap space="space.0" testId="actpath-quiz-marked">
        {all.map(({ item, background }, index) => (
          <Box key={index} xcss={word(background)}><Heading as="span" size="large">{item}</Heading></Box>
        ))}
      </Inline>
    </Bleed>
  );
}

const half = xcss({ width: '50%' });
// Two answers side by side. Two pairs share a line only where every answer still fits on its own lines.
const pair = xcss({ width: '420px', maxWidth: '100%', flexGrow: 1 });
const optionStyle = (extra) => xcss({
  width: '100%', height: '100%', paddingBlock: 'space.150', paddingInline: 'space.200', borderRadius: 'radius.large', borderWidth: 'border.width', borderStyle: 'solid', ...extra,
});
// The browser centres the content of a button; a content as high as the button starts at the top, in line with its neighbour.
const optionContent = xcss({ height: '100%' });
const swatch = (color) => xcss({ backgroundColor: color, width: '12px', height: '12px', borderRadius: 'radius.full' });

/**
 * One of the four answers, each on the soft shade of its own colour, so none stands out before the choice. Afterwards the
 * right one is filled and says so, a wrong choice says that it was yours, and the others go quiet. The chosen button stays
 * enabled, because a button that is switched off loses the keyboard focus, and the player would have to find the way back
 * to the answer.
 * @param {{ option: any, chosen: string | null, correct: string, onChoose: (id: string) => void }} props
 */
function Option({ option, chosen, correct, onChoose }) {
  const { id, label, hint, colors } = option;
  const isRight = Boolean(chosen) && id === correct;
  const isMine = id === chosen;
  const text = isRight ? colors.onBold : chosen && !isMine ? 'color.text.subtle' : 'color.text';
  const note = isRight ? (isMine ? 'Right answer, and yours' : 'Right answer') : isMine ? 'Your answer' : hint;
  const style = isRight
    ? { backgroundColor: colors.bold, borderColor: colors.bold }
    : isMine
      ? { backgroundColor: 'color.background.neutral', borderColor: 'color.border.bold' }
      : chosen
        ? { backgroundColor: 'elevation.surface', borderColor: 'color.border' }
        : { backgroundColor: colors.soft, borderColor: colors.border, ':hover': { backgroundColor: `${colors.soft}.hovered` } };
  return (
    <Pressable xcss={optionStyle(style)} isDisabled={Boolean(chosen) && !isMine} onClick={() => onChoose(id)} testId={`actpath-quiz-${id}`}>
      <Box xcss={optionContent}>
        <Stack space="space.050">
          <Inline space="space.100" alignBlock="center">
            {isRight ? <Icon glyph="check-mark" size="small" label="" color={/** @type {any} */ (colors.onBold.replace('color.text', 'color.icon'))} /> : <Box xcss={swatch(chosen ? 'color.background.neutral' : colors.bold)} />}
            <BoxedText weight="semibold" color={text}>{label}</BoxedText>
          </Inline>
          <BoxedText size="small" color={isRight ? colors.onBold : 'color.text.subtle'}>{note}</BoxedText>
        </Stack>
      </Box>
    </Pressable>
  );
}

const verdict = xcss({ paddingBlockStart: 'space.250' });

/** What the player reads first, and what a screen reader announces. @param {{ item: any, chosen: string }} props */
function Verdict({ item, chosen }) {
  const right = chosen === item.answer;
  return (
    <Box xcss={verdict}>
      <Stack space="space.075">
        <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
          <PointChip right={right} />
          <Heading as="h3" size="small">{`${right ? 'Right.' : 'Not this time.'} ${optionFor(item.answer).says}`}</Heading>
        </Inline>
        <BoxedText>{item.why}</BoxedText>
      </Stack>
    </Box>
  );
}

const evidence = xcss({ paddingBlockStart: 'space.200' });
const lawColumn = xcss({ flexGrow: 1, minWidth: '300px', width: '55%' });
const flipColumn = xcss({ flexGrow: 1, minWidth: '260px', width: '35%' });
const flipBox = xcss({ backgroundColor: 'color.background.neutral', borderRadius: 'radius.medium', padding: 'space.150' });

/** The law's words and the detail that changes the answer. @param {{ item: any }} props */
function Evidence({ item }) {
  return (
    <Inline space="space.250" rowSpace="space.200" shouldWrap>
      <Box xcss={lawColumn}>
        {/* A harmless case shows the rule it comes close to, or the answer would seem to contradict the quote. */}
        <LawQuote title={item.answer === 'no-special-rules' ? 'The rule it stays clear of' : 'What the law says'}
          quote={item.law.quote} provision={item.law.provision} url={lawUrl(item.law.provision)} border={optionFor(item.answer).colors.border} />
      </Box>
      <Box xcss={flipColumn}>
        <Box xcss={flipBox}>
          <Stack space="space.100">
            <Stack space="space.025">
              <BoxedText weight="semibold">Change one detail</BoxedText>
              <BoxedText>{item.flip.text}</BoxedText>
            </Stack>
            <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
              <AnswerChip answer={item.answer} />
              <Icon glyph="arrow-right" size="small" label="becomes" />
              <AnswerChip answer={item.flip.answer} />
            </Inline>
          </Stack>
        </Box>
      </Box>
    </Inline>
  );
}

const sourceLine = xcss({ maxWidth: '640px' });

/** @param {{ sources: { doc: 'prohibited' | 'draft', at: string }[] }} props */
function SourceLine({ sources }) {
  return (
    <Box xcss={sourceLine}>
      <Text size="small" color="color.text.subtle">
        {'Based on the '}
        {sources.map(({ doc, at }, index) => (
          <React.Fragment key={doc}>
            {index ? ' and the ' : ''}
            <Link href={DOCUMENTS[doc].url} openNewTab>{DOCUMENTS[doc].name}</Link>
            {`, ${at}`}
          </React.Fragment>
        ))}
        {'.'}
      </Text>
    </Box>
  );
}

/** @param {{ item: any, chosen: string | null, nextLabel: string, onChoose: (id: string) => void, onNext: () => void }} props */
export function QuizCase({ item, chosen, nextLabel, onChoose, onNext }) {
  const options = (from) => (
    <Box xcss={pair}>
      <Inline space="space.100" alignBlock="stretch">
        {OPTIONS.slice(from, from + 2).map((option) => (
          <Box key={option.id} xcss={half}><Option option={option} chosen={chosen} correct={item.answer} onChoose={onChoose} /></Box>
        ))}
      </Inline>
    </Box>
  );
  return (
    <Stack space="space.0">
      <Stack space="space.250">
        {chosen
          ? <MarkedText text={item.text} clue={item.clue} color={optionFor(item.answer).colors.soft} />
          : <Heading as="h3" size="large">{item.text}</Heading>}
        <Inline space="space.100" rowSpace="space.100" shouldWrap>
          {options(0)}
          {options(2)}
        </Inline>
      </Stack>
      {/* The live region is there before the answer, so that a screen reader announces what appears in it. */}
      <Box role="status">{chosen ? <Verdict item={item} chosen={chosen} /> : null}</Box>
      {chosen ? (
        <Box xcss={evidence}>
          <Stack space="space.200" testId="actpath-quiz-evidence">
            <Evidence item={item} />
            <Inline space="space.200" rowSpace="space.150" alignBlock="center" spread="space-between" shouldWrap>
              <SourceLine sources={item.sources} />
              <Button appearance="primary" iconAfter="arrow-right" onClick={onNext}>{nextLabel}</Button>
            </Inline>
          </Stack>
        </Box>
      ) : null}
    </Stack>
  );
}
