import React from 'react';
import { Em, Heading, Inline, Link, Lozenge, Stack, Text } from '@forge/react';
import { annexPointOf, annexQuote, displayLabel, riskStyle } from './model.js';

/** Verdict header: a bold lozenge with the label as text (never colour alone), the plain label and what it means. */
/** @param {{ verdict: any, sectorOnly?: boolean, headingLevel?: 'h2' | 'h3' | 'h4' }} props */
export function RiskBadge({ verdict, sectorOnly = false, headingLevel = 'h2' }) {
  const style = riskStyle(displayLabel(verdict?.label, verdict?.plain_label));
  return (
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={style.appearance} isBold testId="actpath-risk-badge">
          {style.short}
        </Lozenge>
        {verdict?.verified ? <Lozenge>Graph-checked</Lozenge> : null}
      </Inline>
      {verdict?.plain_label ? <Heading as={headingLevel} size="small">{verdict.plain_label}</Heading> : null}
      <Text>{sectorOnly ? 'The sector rules determine the applicable product duties.' : style.meaning}</Text>
      {verdict?.why ? <Text color="color.text.subtle">{verdict.why}</Text> : null}
      {(verdict?.triggers ?? []).slice(0, 3).map((t) => {
        const code = annexPointOf(t.provision);
        const law = code ? annexQuote(code, 200) : null;
        return (
          <Stack key={t.provision} space="space.050">
            <Text testId="actpath-trigger">{`Because the text says "…${t.quote}…" → ${t.provision}`}</Text>
            {law ? (
              // Your words next to the law's words: the match can be checked against the official text at a glance.
              <Text size="small" color="color.text.subtle" testId="actpath-law-quote">
                {'The law: '}<Em>{`“${law.text}”`}</Em>{' '}<Link href={law.url} openNewTab>EUR-Lex</Link>
              </Text>
            ) : null}
          </Stack>
        );
      })}
    </Stack>
  );
}

/** Small inline version for list rows and bylines. */
/** @param {{ label: any, plainLabel?: any }} props */
export function RiskLozenge({ label, plainLabel }) {
  const style = riskStyle(displayLabel(label, plainLabel));
  return <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>;
}
