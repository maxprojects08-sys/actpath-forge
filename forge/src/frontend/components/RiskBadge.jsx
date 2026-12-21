import React from 'react';
import { Heading, Icon, Inline, Lozenge, Stack, Text, Tile } from '@forge/react';
import { displayLabel, legalLabel, riskStyle } from './model.js';

/**
 * The verdict in words, big: the risk level next to its icon (never colour alone), then the legal label on one line.
 * @param {{ verdict: any, headingLevel?: 'h2' | 'h3' | 'h4' }} props
 */
export function RiskBadge({ verdict, headingLevel = 'h2' }) {
  const style = riskStyle(displayLabel(verdict?.label, verdict?.plain_label));
  const label = legalLabel(verdict?.plain_label, style.short);
  return (
    <Inline space="space.150" alignBlock="start">
      <Tile size="large" label="" backgroundColor={style.solid}>
        <Icon glyph={style.icon} label="" color={style.onSolid} />
      </Tile>
      <Stack space="space.025" grow="fill">
        <Inline space="space.100" rowSpace="space.050" alignBlock="center" spread="space-between" shouldWrap>
          <Heading as={headingLevel} size="xlarge" testId="actpath-risk-badge">{style.short}</Heading>
          {verdict?.verified ? <Lozenge>Graph-checked</Lozenge> : null}
        </Inline>
        {label && label !== style.short ? <Text as="span" weight="medium">{label}</Text> : null}
      </Stack>
    </Inline>
  );
}

/** Small inline version for list rows and bylines. */
/** @param {{ label: any, plainLabel?: any }} props */
export function RiskLozenge({ label, plainLabel }) {
  const style = riskStyle(displayLabel(label, plainLabel));
  return <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>;
}
