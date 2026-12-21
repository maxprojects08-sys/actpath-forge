import React from 'react';
import { Box, Heading, Icon, Inline, Pressable, Stack, xcss } from '@forge/react';
import { Line } from './Line.jsx';

const base = {
  borderWidth: 'border.width',
  borderStyle: /** @type {const} */ ('solid'),
  borderRadius: 'radius.large',
  padding: 'space.150',
  flexGrow: 1,
  textAlign: /** @type {const} */ ('start'),
};
const looks = {
  plain: { ...base, backgroundColor: 'elevation.surface', borderColor: 'color.border' },
  danger: { ...base, backgroundColor: 'color.background.danger', borderColor: 'color.border.danger' },
  warning: { ...base, backgroundColor: 'color.background.warning', borderColor: 'color.border.warning' },
  pressed: { ...base, backgroundColor: 'color.background.selected', borderColor: 'color.border.selected' },
};
const hovered = {
  plain: 'elevation.surface.hovered',
  danger: 'color.background.danger.hovered',
  warning: 'color.background.warning.hovered',
  pressed: 'color.background.selected.hovered',
};
// All tiles in one row, or on a narrower page in two even rows (five are 3 + 2, four are 2 + 2) that the tiles fill. The
// middle value of clamp() is negative on a page wider than the limit and huge on a narrower one, so it picks one of the two.
const columns = (many, few, limit) => `clamp(calc(${100 / many}% - 7px), calc((${limit}px - 100%) * 999), calc(${100 / few}% - 6px))`;
/** The width of one tile in a row of four or five. */
export const figureWidth = (count) => (count > 4 ? columns(5, 3, 860) : columns(4, 2, 680));
// A button centres its content: a full-height box keeps every tile's label on the same line.
const fill = xcss({ height: '100%' });

/**
 * One figure of the register. When it stands for a filter it is a button: pressing it lists its systems in the table,
 * and its last line says so in words, because the button cannot carry a pressed state of its own in UI Kit.
 * @param {{ figure: any, width: string, isPressed: boolean, onPress: (filter: string) => void }} props
 */
function FigureTile({ figure, width, isPressed, onPress }) {
  const name = isPressed ? 'pressed' : figure.tone ?? 'plain';
  const look = { ...looks[name], width };
  const body = (
    <Stack space="space.050">
      <Inline spread="space-between" alignBlock="center" space="space.050">
        <Line size="small" color="color.text.subtle" weight="medium">{figure.label}</Line>
        {figure.filter ? (
          <Icon glyph={isPressed ? 'check-mark' : 'filter'} size="small" label={isPressed ? 'Shown in the list below' : 'Show in the list below'}
            color={isPressed ? 'color.icon.selected' : 'color.icon.subtle'} />
        ) : null}
      </Inline>
      {/* A span: the number is not a heading of its own for people who jump between headings. */}
      <Heading as="span" size="xlarge">{figure.value}</Heading>
      <Line size="small" color="color.text.subtle">{figure.note}</Line>
    </Stack>
  );
  return figure.filter
    ? <Pressable xcss={xcss({ ...look, ':hover': { backgroundColor: hovered[name] } })} onClick={() => onPress(figure.filter)} testId={`actpath-figure-${figure.id}`}><Box xcss={fill}>{body}</Box></Pressable>
    : <Box xcss={xcss(look)} testId={`actpath-figure-${figure.id}`}>{body}</Box>;
}

/**
 * The figures at the top of the register. They always count the whole register, whatever the table is filtered by.
 * @param {{ figures: any[], filter: string, onFilter: (filter: string) => void }} props
 */
export function RegisterFigures({ figures, filter, onFilter }) {
  return (
    <Inline space="space.100" rowSpace="space.100" alignBlock="stretch" shouldWrap testId="actpath-register-figures">
      {figures.map((figure) => (
        <FigureTile key={figure.id} figure={figure} width={figureWidth(figures.length)} isPressed={figure.filter !== null && figure.filter !== 'all' && figure.filter === filter}
          onPress={(next) => onFilter(next === filter ? 'all' : next)} />
      ))}
    </Inline>
  );
}
