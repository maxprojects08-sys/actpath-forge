import React, { createContext, useContext } from 'react';
import { Box, Heading, Inline, Stack, Text, xcss } from '@forge/react';

const base = {
  borderWidth: 'border.width',
  borderStyle: /** @type {const} */ ('solid'),
  borderColor: 'color.border',
  borderRadius: 'radius.large',
  backgroundColor: 'elevation.surface',
  flexGrow: 1,
};
const small = { ...base, paddingBlock: 'space.100', paddingInline: 'space.100' };
// The width is where a tile starts; it then grows to fill its row.
const fact = xcss({ ...small, width: '124px' });
const figure = xcss({ ...base, padding: 'space.150', width: '172px' });

// In a FactRow the width depends on how many tiles there are. The middle value is negative in a row wider than the
// limit and huge in a narrower one, so clamp() picks one number of columns or the other: four tiles are 4 or 2 + 2.
const columns = (share, limit) => xcss({ ...small, width: `clamp(calc(${share}% - 6.5px), calc((${limit}px - 100%) * 999), calc(50% - 4.5px))` });
const inRow = {
  1: xcss({ ...small, width: '100%' }),
  2: xcss({ ...small, width: 'calc(50% - 4.5px)' }),
  3: columns(33.33, 390),
  4: columns(25, 480),
};
const RowCount = createContext(0);

/**
 * One key fact: a small label, the value in large type and a short note. `figure` is the larger version for a page.
 * `children` replaces the note when it needs more than text.
 * @param {{ label: string, value: any, note?: any, size?: 'fact' | 'figure', testId?: string, children?: any }} props
 */
export function FactTile({ label, value, note, size = 'fact', testId, children }) {
  const count = useContext(RowCount);
  return (
    <Box xcss={size === 'figure' ? figure : inRow[count] ?? fact} testId={testId}>
      {/* Spans, so that the page's own paragraph margins do not stretch the tile. */}
      <Stack space="space.025">
        <Text as="span" size="small" color="color.text.subtle" weight="medium">{label}</Text>
        {/* A span: the number is not a heading of its own for people who jump between headings. */}
        <Heading as="span" size={size === 'figure' ? 'xlarge' : 'small'}>{value}</Heading>
        {children ?? (note ? <Text as="span" size="small" color="color.text.subtle">{note}</Text> : null)}
      </Stack>
    </Box>
  );
}

/** Up to four tiles of the same height, in one row or two by two, so four of them never wrap as three and one. */
/** @param {{ children: any }} props */
export function FactRow({ children }) {
  const tiles = React.Children.toArray(children).filter(Boolean);
  if (!tiles.length) return null;
  return (
    <RowCount.Provider value={Math.min(tiles.length, 4)}>
      <Inline space="space.100" rowSpace="space.100" alignBlock="stretch" shouldWrap>{tiles}</Inline>
    </RowCount.Provider>
  );
}
