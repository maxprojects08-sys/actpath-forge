import React from 'react';
import { Heading, Inline, Lozenge, Stack, Text } from '@forge/react';
import { riskStyle } from './model.js';

/** Verdict header: a bold lozenge with the label as text (never colour alone), the plain label and what it means. */
/** @param {{ verdict: any, headingLevel?: 'h2' | 'h3' | 'h4' }} props */
export function RiskBadge({ verdict, headingLevel = 'h2' }) {
  // ActPath can label a result PROHIBITED while its own words hedge ("Potentially prohibited practice"). The badge
  // then says "Possibly prohibited", so it never claims more than the verdict does.
  const hedged = String(verdict?.label ?? '').toUpperCase() === 'PROHIBITED' && /potential|possibl/i.test(String(verdict?.plain_label ?? ''));
  const style = riskStyle(hedged ? 'POSSIBLY PROHIBITED' : verdict?.label);
  return (
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={style.appearance} isBold testId="actpath-risk-badge">
          {style.short}
        </Lozenge>
        {verdict?.verified ? <Lozenge>Graph-checked</Lozenge> : null}
      </Inline>
      {verdict?.plain_label ? <Heading as={headingLevel} size="small">{verdict.plain_label}</Heading> : null}
      <Text>{style.meaning}</Text>
      {verdict?.why ? <Text color="color.text.subtle">{verdict.why}</Text> : null}
      {(verdict?.triggers ?? []).slice(0, 3).map((t) => (
        <Text key={t.provision} testId="actpath-trigger">{`Because the text says "…${t.quote}…" → ${t.provision}`}</Text>
      ))}
    </Stack>
  );
}

/** Small inline version for list rows and bylines. */
export function RiskLozenge({ label }) {
  const style = riskStyle(label);
  return <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>;
}
