// The two pictures of the backlog X-ray: the film with one mark per work item, and one tile per kind of finding.
import React from 'react';
import { Box, Heading, Inline, Stack, Text, xcss } from '@forge/react';
import { verdictLine } from './lines.js';
import { groupOf, GROUPS } from './xrayModel.js';

const colorsOf = (label) => verdictLine({ status: 'classified', verdict: { label } }).colors;
// The colour of each group, from the shared verdict colours. A question has no verdict yet, so it stays grey.
const COLORS = Object.fromEntries(GROUPS.map(({ id, labels }) => [id, colorsOf(labels[0] ?? 'OUT OF SCOPE')]));

// The film is dark, like a real X-ray. What was found lights up as a full square in a light shade of its verdict colour;
// everything else is a dot, so the few that matter stand out by size too, not only by colour. Squares and dots take the
// same room, so nothing moves while the run goes on.
const film = xcss({ backgroundColor: 'color.background.brand.boldest', borderRadius: 'radius.medium', padding: 'space.150' });
const square = (color) => xcss({ width: '16px', height: '16px', borderRadius: 'radius.small', backgroundColor: color });
const dot = (color) => xcss({ width: '8px', height: '8px', borderRadius: 'radius.full', backgroundColor: color });
const aroundDot = xcss({ padding: 'space.050' });
const found = {
  prohibited: square('color.background.accent.red.subtle'), high: square(COLORS.high.bold), gpai: square('color.background.accent.purple.subtle'),
  transparency: square('color.background.accent.blue.subtle'), question: square('color.background.accent.gray.subtlest'),
};
const reading = square('color.background.accent.gray.subtle');
const fine = dot('color.background.accent.green.subtle');
const waiting = dot('color.background.accent.gray.bolder');

/** One work item on the film. @param {{ result: any, active: boolean }} props */
function Cell({ result, active }) {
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
  return (
    <Box xcss={film} testId="xray-film">
      <Inline space="space.075" rowSpace="space.075" shouldWrap>
        {candidates.map(({ key }) => <Cell key={key} result={results[key]} active={active.includes(key)} />)}
      </Inline>
    </Box>
  );
}

const tiles = Object.fromEntries(Object.entries(COLORS).map(([id, { soft, border }]) => [id, xcss({
  backgroundColor: soft, borderColor: border, borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'radius.medium',
  paddingBlock: 'space.100', paddingInline: 'space.150', minWidth: '156px', flexGrow: 1,
})]));

/** One tile per outcome that occurs, most serious first, so the numbers add up. @param {{ counts: Record<string, number> }} props */
export function XrayTiles({ counts }) {
  return (
    <Inline space="space.100" rowSpace="space.100" shouldWrap>
      {GROUPS.filter(({ id }) => counts[id]).map(({ id, name, says }) => (
        <Box key={id} xcss={tiles[id]} testId={`xray-tile-${id}`}>
          <Stack space="space.025">
            <Heading as="h4" size="large">{String(counts[id])}</Heading>
            <Text weight="semibold">{name}</Text>
            <Text size="small" color="color.text.subtle">{says}</Text>
          </Stack>
        </Box>
      ))}
    </Inline>
  );
}
