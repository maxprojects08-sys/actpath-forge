// The two pictures of the backlog X-ray: one small square per checked work item, and one tile per kind of finding.
import React from 'react';
import { Box, Heading, Inline, Stack, Text, xcss } from '@forge/react';
import { verdictLine } from './lines.js';
import { groupOf, GROUPS } from './xrayModel.js';

const colorsOf = (label) => verdictLine({ status: 'classified', verdict: { label } }).colors;
/** The colour of each group, from the shared verdict colours. A question has no verdict yet, so it stays grey. */
const COLORS = Object.fromEntries(GROUPS.map(({ id, labels }) => [id, colorsOf(labels[0] ?? 'OUT OF SCOPE')]));

const square = (style) => xcss({ width: '12px', height: '12px', borderRadius: 'radius.small', borderWidth: 'border.width', borderStyle: 'solid', ...style });
const waiting = square({ backgroundColor: 'color.background.neutral', borderColor: 'color.border' });
const reading = square({ backgroundColor: 'color.background.selected', borderColor: 'color.border.selected' });
const settled = square({ backgroundColor: 'color.background.success', borderColor: 'color.border.success' });
const nothing = square({ backgroundColor: 'elevation.surface', borderColor: 'color.border' });
const shades = Object.fromEntries(Object.entries(COLORS).map(([id, { bold }]) => [id, square({ backgroundColor: bold, borderColor: bold })]));

/**
 * The backlog as an X-ray film: grey squares light up in the colour of their verdict. It has no text on purpose: the
 * live counter and the tiles say the same in words.
 * @param {{ candidates: { key: string }[], results: Record<string, any>, active: string[] }} props
 */
export function XrayFilm({ candidates, results, active }) {
  return (
    <Inline space="space.050" rowSpace="space.050" shouldWrap testId="xray-film">
      {candidates.map(({ key }) => {
        const group = groupOf(results[key]);
        const style = shades[group] ?? (group === 'general' ? settled : results[key] ? nothing : active.includes(key) ? reading : waiting);
        return <Box key={key} xcss={style} />;
      })}
    </Inline>
  );
}

const tiles = Object.fromEntries(Object.entries(COLORS).map(([id, { soft, border }]) => [id, xcss({
  backgroundColor: soft, borderColor: border, borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'radius.medium',
  paddingBlock: 'space.100', paddingInline: 'space.150', minWidth: '132px',
})]));

/** One tile per kind of finding that occurs, most serious first. @param {{ counts: Record<string, number> }} props */
export function XrayTiles({ counts }) {
  return (
    <Inline space="space.100" rowSpace="space.100" shouldWrap>
      {GROUPS.filter(({ id }) => counts[id]).map(({ id, name }) => (
        <Box key={id} xcss={tiles[id]} testId={`xray-tile-${id}`}>
          <Stack space="space.0">
            <Heading as="h4" size="large">{String(counts[id])}</Heading>
            <Text size="small">{name}</Text>
          </Stack>
        </Box>
      ))}
    </Inline>
  );
}
