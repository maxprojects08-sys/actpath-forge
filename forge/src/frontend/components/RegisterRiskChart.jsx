import React from 'react';
import { Box, Icon, Inline, Pressable, Stack, Text, xcss } from '@forge/react';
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
        <Text size="small" weight="medium" color={isPressed ? 'color.text.selected' : 'color.text'}>{children}</Text>
      </Inline>
    </Pressable>
  );
}

/**
 * The risk mix of the whole register, Jira and Confluence together: one bar, and under it every level with its count
 * in words. The levels double as the risk filter of the table.
 * @param {{ rows: any[], filter: string, onFilter: (filter: string) => void }} props
 */
export function RegisterRiskChart({ rows, filter, onFilter }) {
  const data = riskChartData(rows.map((row) => ({ riskLabel: row.label })));
  if (!data.length) return null;
  const total = data.reduce((sum, level) => sum + level.count, 0);
  return (
    <Stack space="space.100" testId="actpath-register-risk-chart">
      {data.length > 1 ? (
        <Box xcss={track}>
          <Inline space="space.025">
            {data.map(({ level, count, color }) => <Box key={level} xcss={segment(color, (100 * count) / total)} />)}
          </Inline>
        </Box>
      ) : null}
      <Inline space="space.075" rowSpace="space.075" shouldWrap alignBlock="center">
        <LevelChip isPressed={filter === 'all'} onPress={() => onFilter('all')} testId="actpath-level-all">{`All levels ${total}`}</LevelChip>
        {data.map(({ level, risk, count, color }) => (
          <LevelChip key={level} color={color} isPressed={filter === level} testId={`actpath-level-${level.toLowerCase().replaceAll(' ', '-')}`}
            onPress={() => onFilter(filter === level ? 'all' : level)}>{`${risk} ${count}`}</LevelChip>
        ))}
      </Inline>
    </Stack>
  );
}
