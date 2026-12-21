// One case of "Beat the law": the text, the four answers and, once one is chosen, what the law says.
import React from 'react';
import { Box, Button, Heading, Icon, Inline, Link, Pressable, Stack, Text, xcss } from '@forge/react';
import { DOCUMENTS } from '../../quiz/cases.js';
import { lawUrl } from '../../quiz/law.js';
import { AnswerChip, LawQuote } from './QuizParts.jsx';
import { optionFor, OPTIONS } from './quizLook.js';

const word = (background) => xcss({ paddingInline: '2px', ...(background ? { backgroundColor: background } : {}) });

/**
 * The case text with the words that decide it marked like with a highlighter. A UI Kit heading holds plain text only, so
 * the marked version sets the words one by one; before the answer it is one normal heading.
 * @param {{ text: string, clue: string, color: string }} props
 */
function MarkedText({ text, clue, color }) {
  const start = text.indexOf(clue);
  const words = (part, background) => part.split(' ').filter(Boolean).map((item) => ({ item, background }));
  // Punctuation that follows the marked words stays with the last of them.
  const end = start + clue.length + (/^[.,:;]+/.exec(text.slice(start + clue.length))?.[0].length ?? 0);
  const all = [...words(text.slice(0, start)), ...words(text.slice(start, end), color), ...words(text.slice(end))];
  return (
    <Inline shouldWrap space="space.0" testId="actpath-quiz-marked">
      {all.map(({ item, background }, index) => (
        <Box key={index} xcss={word(background)}><Heading as="span" size="medium">{item}</Heading></Box>
      ))}
    </Inline>
  );
}

const half = xcss({ width: '50%' });
const pair = xcss({ flexGrow: 1, minWidth: '300px', width: '45%' });
const optionStyle = (extra) => xcss({
  width: '100%', height: '100%', padding: 'space.150', borderRadius: 'radius.large', borderWidth: '1px', borderStyle: 'solid', ...extra,
});
const swatch = (color) => xcss({ backgroundColor: color, width: '12px', height: '12px', borderRadius: 'radius.full' });

/**
 * One of the four answers. Before the choice they all look alike; afterwards the right one is filled and says so, and a
 * wrong choice says that it was yours.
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
      : { backgroundColor: 'elevation.surface', borderColor: 'color.border', ...(chosen ? {} : { ':hover': { backgroundColor: 'elevation.surface.hovered' } }) };
  return (
    <Pressable xcss={optionStyle(style)} isDisabled={Boolean(chosen)} onClick={() => onChoose(id)} testId={`actpath-quiz-${id}`}>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center">
          {isRight ? <Icon glyph="check-mark" size="small" label="" color="color.icon.inverse" /> : <Box xcss={swatch(chosen ? 'color.background.neutral' : colors.bold)} />}
          <Text weight="semibold" color={text}>{label}</Text>
        </Inline>
        <Text size="small" color={isRight ? colors.onBold : 'color.text.subtle'}>{note}</Text>
      </Stack>
    </Pressable>
  );
}

const explainColumn = xcss({ flexGrow: 1, minWidth: '300px', width: '55%' });
const flipColumn = xcss({ flexGrow: 1, minWidth: '260px', width: '35%' });
const flipBox = xcss({ backgroundColor: 'color.background.neutral', borderRadius: 'radius.large', padding: 'space.200' });

/** @param {{ item: any, chosen: string, nextLabel: string, onNext: () => void }} props */
function Reveal({ item, chosen, nextLabel, onNext }) {
  const { label, colors } = optionFor(item.answer);
  const right = chosen === item.answer;
  return (
    <Stack space="space.200" testId="actpath-quiz-reveal">
      <Inline space="space.200" rowSpace="space.200" shouldWrap>
        <Box xcss={explainColumn}>
          <Stack space="space.150">
            <Stack space="space.050">
              <Heading as="h4" size="small">{right ? `Right: ${label.toLowerCase()}. A point for you.` : `No, the answer is ${label.toLowerCase()}. A point for the law.`}</Heading>
              <Text>{item.why}</Text>
            </Stack>
            <LawQuote quote={item.law.quote} provision={item.law.provision} url={lawUrl(item.law.provision)} border={colors.border} />
          </Stack>
        </Box>
        <Box xcss={flipColumn}>
          <Box xcss={flipBox}>
            <Stack space="space.100">
              <Text size="small" weight="semibold" color="color.text.subtle">Change one detail</Text>
              <Text>{item.flip.text}</Text>
              <Inline space="space.100" alignBlock="center">
                <Icon glyph="arrow-right" size="small" label="Then the answer is" />
                <AnswerChip answer={item.flip.answer} />
              </Inline>
            </Stack>
          </Box>
        </Box>
      </Inline>
      <Inline space="space.200" rowSpace="space.150" alignBlock="center" spread="space-between" shouldWrap>
        <SourceLine sources={item.sources} />
        <Button appearance="primary" iconAfter="arrow-right" onClick={onNext}>{nextLabel}</Button>
      </Inline>
    </Stack>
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
    <Stack space="space.250">
      {chosen
        ? <MarkedText text={item.text} clue={item.clue} color={optionFor(item.answer).colors.soft} />
        : <Heading as="h3" size="medium">{item.text}</Heading>}
      <Inline space="space.100" rowSpace="space.100" shouldWrap>
        {options(0)}
        {options(2)}
      </Inline>
      {/* The live region is there before the answer, so that a screen reader announces what appears in it. */}
      <Box role="status">
        {chosen ? <Reveal item={item} chosen={chosen} nextLabel={nextLabel} onNext={onNext} /> : null}
      </Box>
    </Stack>
  );
}
