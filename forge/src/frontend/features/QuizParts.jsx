// Small pieces of "Beat the law" that the question, the answer and the score share.
import React from 'react';
import { Box, Heading, Icon, Inline, Link, Stack, Text, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { optionFor, SIDES } from './quizLook.js';

/** Words that stay on one line in a narrow window. @param {string} words */
export const oneLine = (words) => words.replaceAll(' ', '\u00a0');

const chip = (background) => xcss({
  backgroundColor: background, borderRadius: 'radius.small', paddingInline: 'space.075', paddingBlock: 'space.025', display: 'inline-block',
});

/** An answer as a solid label in its colour. @param {{ answer: string }} props */
export function AnswerChip({ answer }) {
  const { label, colors } = optionFor(answer);
  return <Box xcss={chip(colors.bold)}><Text weight="semibold" color={colors.onBold}>{label}</Text></Box>;
}

/** Who gets the point, in the colour of that side of the scoreboard. @param {{ right: boolean }} props */
export function PointChip({ right }) {
  const { point, background } = SIDES[right ? 'you' : 'law'];
  return <Box xcss={chip(background)}><Text weight="semibold" color="color.text.inverse">{point}</Text></Box>;
}

const side = ({ background }, size, edge) => xcss({
  backgroundColor: background,
  paddingInline: size === 'large' ? 'space.300' : 'space.100',
  paddingBlock: size === 'large' ? 'space.150' : 'space.050',
  minWidth: size === 'large' ? '104px' : '56px',
  textAlign: 'center',
  ...(edge === 'start'
    ? { borderStartStartRadius: 'radius.medium', borderEndStartRadius: 'radius.medium' }
    : { borderStartEndRadius: 'radius.medium', borderEndEndRadius: 'radius.medium' }),
});

/** "You 3 | The law 1". @param {{ you: number, law: number, size?: 'small' | 'large' }} props */
export function Scoreboard({ you, law, size = 'small' }) {
  const half = (who, points, edge) => (
    <Box xcss={side(SIDES[who], size, edge)}>
      {size === 'large' ? (
        <Stack space="space.0" alignInline="center">
          <BoxedText weight="semibold" color="color.text.inverse">{SIDES[who].label}</BoxedText>
          <Heading as="span" size="xxlarge" color="color.text.inverse">{String(points)}</Heading>
        </Stack>
      ) : <BoxedText weight="semibold" color="color.text.inverse">{oneLine(`${SIDES[who].label} ${points}`)}</BoxedText>}
    </Box>
  );
  return (
    <Inline space="space.025">
      {half('you', you, 'start')}
      {half('law', law, 'end')}
    </Inline>
  );
}

// A number is 20px high and a small icon 12px: with their padding both make a tile of 24px.
const tile = (background, paddingBlock) => xcss({
  backgroundColor: background, borderRadius: 'radius.small', width: '24px', minWidth: '24px', paddingBlock, textAlign: 'center',
});

/**
 * One small tile per case: who got the point, which case is on now, which ones are still to come.
 * @param {{ given: boolean[], at: number, total: number }} props `given`: right or wrong for every answered case
 */
export function CaseTiles({ given, at, total }) {
  return (
    <Inline space="space.050">
      {Array.from({ length: total }, (_, index) => {
        if (index < given.length) return <PointTile key={index} right={given[index]} />;
        const now = index === at;
        return (
          <Box key={index} xcss={tile(now ? 'elevation.surface' : 'color.background.neutral', 'space.025')}>
            <Text weight={now ? 'bold' : 'regular'} color={now ? 'color.text.discovery' : 'color.text.subtle'}>{String(index + 1)}</Text>
          </Box>
        );
      })}
    </Inline>
  );
}

/** @param {{ right: boolean }} props */
export function PointTile({ right }) {
  const { glyph, background } = SIDES[right ? 'you' : 'law'];
  return (
    <Box xcss={tile(background, 'space.075')}>
      <Inline alignInline="center">
        <Icon glyph={/** @type {any} */ (glyph)} size="small" color="color.icon.inverse" label={right ? 'Right' : 'Wrong'} />
      </Inline>
    </Box>
  );
}

const quoteBox = (border) => xcss({
  borderLeftWidth: '3px', borderLeftStyle: 'solid', borderLeftColor: border, paddingInlineStart: 'space.150', paddingBlock: 'space.025',
});

/**
 * The law's own words with the link to EUR-Lex.
 * @param {{ title?: string, quote: string, provision: string, url: string, border?: string, note?: string }} props
 */
export function LawQuote({ title, quote, provision, url, border = 'color.border', note }) {
  return (
    <Box xcss={quoteBox(border)}>
      <Stack space="space.050">
        {title ? <BoxedText weight="semibold">{title}</BoxedText> : null}
        <BoxedText>{`“${quote.replaceAll(' [...] ', ' … ')}”`}</BoxedText>
        <BoxedText size="small" color="color.text.subtle">
          <Link href={url} openNewTab>{`${provision} on EUR-Lex`}</Link>{note ? `, ${note}` : ''}
        </BoxedText>
      </Stack>
    </Box>
  );
}
