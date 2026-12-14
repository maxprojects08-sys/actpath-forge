import React from 'react';
import { Link, SectionMessage, Stack, Text } from '@forge/react';

/**
 * "Could Article 6(3) take this out of high-risk?" for an Annex III result: closed with the reason (profiling, an
 * Annex I product), or the four limited tasks the exception allows and what relying on it requires. A hypothetical,
 * never a finding: the provider decides, documents and registers.
 * @param {{ guide: any }} props
 */
export function Article63({ guide }) {
  if (!guide) return null;
  if (!guide.open) {
    return (
      <SectionMessage appearance="information" title="Article 6(3) exception: not available here" testId="actpath-art63">
        <Text>{guide.why_closed ?? 'The Article 6(3) exception does not apply to this result.'}</Text>
      </SectionMessage>
    );
  }
  return (
    <SectionMessage appearance="information" title="Could Article 6(3) take this out of high-risk?" testId="actpath-art63">
      <Stack space="space.100">
        <Text>Only if the system does not profile people and poses no significant risk of harm to health, safety or fundamental rights, including by not materially influencing the outcome of decisions, and it does one of these:</Text>
        {(guide.tasks ?? []).map((t) => <Text key={t.code}>{`${t.article}: ${t.summary}`}</Text>)}
        <Text>{`If the provider relies on it, it must document the assessment first (Article 6(4)) and register the system (Article 49(2)).${guide.deployer_note ? ` ${guide.deployer_note}` : ''}`}</Text>
        <Text size="small" color="color.text.subtle">Ask the ActPath agent "What would take this out of high-risk?" to compare the duties. A hypothetical check, not a finding that the exception applies.</Text>
        {guide.url ? <Link href={guide.url} openNewTab>Article 6(3) on EUR-Lex</Link> : null}
      </Stack>
    </SectionMessage>
  );
}
