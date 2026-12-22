// The two pictures of the backlog X-ray: the film with one mark per work item, and one tile per kind of finding.
import React from 'react';
import { Box, Heading, Inline, Stack, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { verdictLine } from './lines.js';
import { groupOf, GROUPS } from './xrayModel.js';

const colorsOf = (label) => verdictLine({ status: 'classified', verdict: { label } }).colors;
// The colour of each group, from the shared verdict colours. A question has no verdict yet, so it stays grey.
const COLORS = Object.fromEntries(GROUPS.map(({ id, labels }) => [id, colorsOf(labels[0] ?? 'OUT OF SCOPE')]));

// The film hangs on the dark plate of the card (Xray.jsx), like a real X-ray. What was found lights up as a full square in a
// light shade of its verdict colour; everything else is a dot, so the few that matter stand out by size too, not only by
// colour. Squares and dots take the same room, so nothing moves while the run goes on.
const square = (px, color) => xcss({ width: `${px}px`, height: `${px}px`, borderRadius: px > 24 ? 'radius.medium' : 'radius.small', backgroundColor: color });
const dot = (color) => xcss({ width: '8px', height: '8px', borderRadius: 'radius.full', backgroundColor: color });
const fine = dot('color.background.accent.green.subtle');
const waiting = dot('color.background.accent.gray.bolder');
const marks = (px, aroundDot) => ({
  aroundDot: xcss({ padding: aroundDot }),
  reading: square(px, 'color.background.accent.gray.subtle'),
  found: {
    prohibited: square(px, 'color.background.accent.red.subtle'), high: square(px, COLORS.high.bold), gpai: square(px, 'color.background.accent.purple.subtle'),
    transparency: square(px, 'color.background.accent.blue.subtle'), question: square(px, 'color.background.accent.gray.subtlest'),
  },
});
// A short backlog, such as the sample work items, gets big marks, so that its film fills the plate too.
const SMALL = marks(24, 'space.100');
const BIG = marks(32, 'space.150');
const BIG_UP_TO = 24;

/** One work item on the film. @param {{ result: any, active: boolean, look: typeof SMALL }} props */
function Cell({ result, active, look: { aroundDot, reading, found } }) {
  const group = groupOf(result);
  if (active || found[group]) return <Box xcss={active ? reading : found[group]} />;
  return <Box xcss={aroundDot}><Box xcss={group ? fine : waiting} /></Box>;
}

/**
 * The backlog as an X-ray film, one mark per work item that could involve AI. It has no text on purpose: the live counter
 * and the tiles say the same in words.
 * @param {{ candidates: { key: string }[], results: Record<string, any>, active: string[] }} props
 */
export function XrayFilm({ candidates, results, active }) {
  const look = candidates.length > BIG_UP_TO ? SMALL : BIG;
  return (
    <Box testId="xray-film">
      <Inline space="space.050" rowSpace="space.050" shouldWrap>
        {candidates.map(({ key }) => <Cell key={key} result={results[key]} active={active.includes(key)} look={look} />)}
      </Inline>
    </Box>
  );
}

const BLANK = { rows: 5, columns: 11 };

/** A film nobody has exposed yet, for the card before the first click: every mark is still grey. */
export const BlankFilm = () => (
  <Stack space="space.050">
    {Array.from({ length: BLANK.rows }, (_, row) => (
      <Inline key={row} space="space.050">
        {Array.from({ length: BLANK.columns }, (_cell, column) => <Box key={column} xcss={SMALL.aroundDot}><Box xcss={waiting} /></Box>)}
      </Inline>
    ))}
  </Stack>
);

// Tiles in a row are equally wide. Four that do not fit in one row make two rows of two, not three and a long one.
const tilesOf = (minWidth) => Object.fromEntries(Object.entries(COLORS).map(([id, { soft, border }]) => [id, xcss({
  backgroundColor: soft, borderColor: border, borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'radius.medium',
  paddingBlock: 'space.100', paddingInline: 'space.150', minWidth, width: '0px', flexGrow: 1,
})]));
const tiles = tilesOf('156px');
const tilesOfFour = tilesOf('200px');

/** One tile per outcome that occurs, most serious first, so the numbers add up. @param {{ counts: Record<string, number> }} props */
export function XrayTiles({ counts }) {
  const shown = GROUPS.filter(({ id }) => counts[id]);
  const look = shown.length === 4 ? tilesOfFour : tiles;
  return (
    <Inline space="space.100" rowSpace="space.100" shouldWrap>
      {shown.map(({ id, name, says }) => (
        <Box key={id} xcss={look[id]} testId={`xray-tile-${id}`}>
          <Stack space="space.025">
            <Heading as="h4" size="large">{String(counts[id])}</Heading>
            <BoxedText weight="semibold">{name}</BoxedText>
            <BoxedText size="small" color="color.text.subtle">{says}</BoxedText>
          </Stack>
        </Box>
      ))}
    </Inline>
  );
}
