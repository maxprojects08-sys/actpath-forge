import React from 'react';
import { Box, Icon, Inline, Pressable, Stack, xcss } from '@forge/react';
import { Line } from './Line.jsx';
import { riskChartData } from './registerChartData.js';

const track = xcss({ borderRadius: 'radius.small', overflow: 'hidden' });
const dot = (color) => xcss({ backgroundColor: color, borderRadius: 'radius.small', width: '12px', height: '12px' });
const segment = (color, share) => xcss({ backgroundColor: color, height: '16px', width: `${share}%` });
const chip = {
  borderWidth: 'border.width',
  borderStyle: /** @type {const} */ ('solid'),
  borderRadius: 'radius.large',
  paddingBlock: 'space.050',
  paddingInline: 'space.100',
};
const plain = xcss({ ...chip, backgroundColor: 'elevation.surface', borderColor: 'color.border', ':hover': { backgroundColor: 'elevation.surface.hovered' } });
const pressed = xcss({ ...chip, backgroundColor: 'color.background.selected', borderColor: 'color.border.selected', ':hover': { backgroundColor: 'color.background.selected.hovered' } });

/** @param {{ isPressed: boolean, onPress: () => void, color?: string, testId?: string, children: any }} props */
function LevelChip({ isPressed, onPress, color, testId, children }) {
  return (
    <Pressable xcss={isPressed ? pressed : plain} onClick={onPress} testId={testId}>
      <Inline space="space.075" alignBlock="center">
        {isPressed ? <Icon glyph="check-mark" size="small" label="Chosen:" color="color.icon.selected" /> : color ? <Box xcss={dot(color)} /> : null}
        <Line size="small" weight="medium" color={isPressed ? 'color.text.selected' : 'color.text'}>{children}</Line>
      </Inline>
    </Pressable>
  );
}

/**
 * The risk mix of the whole register, Jira and Confluence together: one bar, and under it every level with its count
 * in words. The levels double as the risk filter of the table. With a single level there is nothing to compare or to
 * filter, so there is no chart. `isCut` marks counts of a list that was not read to its end ("20+").
 * @param {{ rows: any[], filter: string, onFilter: (filter: string) => void, isCut?: boolean }} props
 */
export function RegisterRiskChart({ rows, filter, onFilter, isCut = false }) {
  const data = riskChartData(rows.map((row) => ({ riskLabel: row.label })));
  if (data.length < 2) return null;
  const total = data.reduce((sum, level) => sum + level.count, 0);
  const plus = isCut ? '+' : '';
  return (
    <Stack space="space.100" testId="actpath-register-risk-chart">
      <Box xcss={track}>
        <Inline space="space.025">
          {data.map(({ level, count, color }) => <Box key={level} xcss={segment(color, (100 * count) / total)} />)}
        </Inline>
      </Box>
      <Inline space="space.075" rowSpace="space.075" shouldWrap alignBlock="center">
        <LevelChip isPressed={filter === 'all'} onPress={() => onFilter('all')} testId="actpath-level-all">{`All levels ${total}${plus}`}</LevelChip>
        {data.map(({ level, risk, count, color }) => (
          <LevelChip key={level} color={color} isPressed={filter === level} testId={`actpath-level-${level.toLowerCase().replaceAll(' ', '-')}`}
            onPress={() => onFilter(filter === level ? 'all' : level)}>{`${risk} ${count}${plus}`}</LevelChip>
        ))}
      </Inline>
    </Stack>
  );
}
