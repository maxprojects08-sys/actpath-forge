import React from 'react';
import { Box, Heading, Inline, Stack, Text, xcss } from '@forge/react';

const base = {
  borderWidth: 'border.width',
  borderStyle: /** @type {const} */ ('solid'),
  borderColor: 'color.border',
  borderRadius: 'radius.large',
  backgroundColor: 'elevation.surface',
  padding: 'space.150',
  flexGrow: 1,
};
// The width is where a tile starts; it then grows to fill its row.
const fact = xcss({ ...base, width: '124px' });
const figure = xcss({ ...base, width: '172px' });
const pair = xcss({ width: '256px', flexGrow: 1 });

/**
 * One key fact: a small label, the value in large type and a short note. `figure` is the larger version for a page.
 * `children` replaces the note when it needs more than text.
 * @param {{ label: string, value: any, note?: any, size?: 'fact' | 'figure', testId?: string, children?: any }} props
 */
export function FactTile({ label, value, note, size = 'fact', testId, children }) {
  return (
    <Box xcss={size === 'figure' ? figure : fact} testId={testId}>
      <Stack space="space.050">
        <Text size="small" color="color.text.subtle" weight="medium">{label}</Text>
        {/* A span: the number is not a heading of its own for people who jump between headings. */}
        <Heading as="span" size={size === 'figure' ? 'xlarge' : 'small'}>{value}</Heading>
        {children ?? (note ? <Text size="small" color="color.text.subtle">{note}</Text> : null)}
      </Stack>
    </Box>
  );
}

/** Tiles two by two, so four of them make one row or two rows, never three and one. */
/** @param {{ children: any }} props */
export function FactRow({ children }) {
  const tiles = React.Children.toArray(children).filter(Boolean);
  const pairs = [];
  for (let i = 0; i < tiles.length; i += 2) pairs.push(tiles.slice(i, i + 2));
  return (
    <Inline space="space.100" rowSpace="space.100" shouldWrap>
      {pairs.map((two, i) => <Box key={i} xcss={pair}><Inline space="space.100" alignBlock="stretch">{two}</Inline></Box>)}
    </Inline>
  );
}
