import React from 'react';
import { DonutChart, Heading, List, ListItem, Stack, Text } from '@forge/react';
import { riskChartData } from './registerChartData.js';

/** @param {{ rows: any[] }} props */
export function RegisterRiskChart({ rows }) {
  const data = riskChartData(rows);
  if (!data.length) return null;
  return (
    <Stack space="space.100" testId="actpath-register-risk-chart">
      <Heading as="h2" size="small">Jira work items by risk</Heading>
      <DonutChart data={data} colorAccessor="risk" valueAccessor="count" labelAccessor="risk"
        colorPalette={data.map(({ risk, color }) => ({ key: risk, value: color }))}
        height={220} hideMenu />
      <List type="unordered">
        {data.map(({ risk, count }) => <ListItem key={risk}><Text>{`${risk} · ${count}`}</Text></ListItem>)}
      </List>
    </Stack>
  );
}
