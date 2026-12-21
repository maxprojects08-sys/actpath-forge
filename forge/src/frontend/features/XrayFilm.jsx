// The two pictures of the backlog X-ray: one small square per checked work item, and one tile per kind of finding.
import React from 'react';
import { Box, Heading, Inline, Stack, Text, xcss } from '@forge/react';
import { verdictLine } from './lines.js';
import { groupOf, GROUPS } from './xrayModel.js';

const colorsOf = (label) => verdictLine({ status: 'classified', verdict: { label } }).colors;
// The colour of each group, from the shared verdict colours. A question has no verdict yet, so it stays grey.
const COLORS = Object.fromEntries(GROUPS.map(({ id, labels }) => [id, colorsOf(labels[0] ?? 'OUT OF SCOPE')]));

// The film is dark, like a real X-ray, so the few squares that matter stand out from the many that do not.
const film = xcss({ backgroundColor: 'color.background.brand.boldest', borderRadius: 'radius.medium', padding: 'space.150' });
const square = (color, border = color) => xcss({
  width: '16px', height: '16px', borderRadius: 'radius.small', borderWidth: 'border.width', borderStyle: 'solid', backgroundColor: color, borderColor: border,
});
const waiting = square('color.background.brand.boldest', 'color.background.accent.gray.bolder');
const reading = square('color.background.accent.blue.subtle');
const nothing = square('color.background.accent.gray.bolder');
// On the dark film a grey question would look unread, so it is the brightest square.
const ON_FILM = { question: 'color.background.accent.gray.subtlest', general: 'color.background.accent.green.bolder' };
const shades = Object.fromEntries(Object.entries(COLORS).map(([id, { bold }]) => [id, square(ON_FILM[id] ?? bold)]));

/**
 * The backlog as an X-ray film: grey squares light up in the colour of their verdict. It has no text on purpose: the
 * live counter and the tiles say the same in words.
 * @param {{ candidates: { key: string }[], results: Record<string, any>, active: string[] }} props
 */
export function XrayFilm({ candidates, results, active }) {
  return (
    <Box xcss={film} testId="xray-film">
      <Inline space="space.075" rowSpace="space.075" shouldWrap>
        {candidates.map(({ key }) => {
          const checked = shades[groupOf(results[key])] ?? nothing;
          return <Box key={key} xcss={results[key] ? checked : active.includes(key) ? reading : waiting} />;
        })}
      </Inline>
    </Box>
  );
}

const tiles = Object.fromEntries(Object.entries(COLORS).map(([id, { soft, border }]) => [id, xcss({
  backgroundColor: soft, borderColor: border, borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'radius.medium',
  paddingBlock: 'space.100', paddingInline: 'space.150', minWidth: '132px', flexGrow: 1,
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
