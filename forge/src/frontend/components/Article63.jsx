import React, { useState } from 'react';
import { Button, Inline, Link, Stack, Text } from '@forge/react';
import { Section } from './Section.jsx';

/**
 * "Could Article 6(3) take this out of high-risk?" for an Annex III result: closed with the reason (profiling, an
 * Annex I product), or the four limited tasks the exception allows and what relying on it requires. A hypothetical,
 * never a finding: the provider decides, documents and registers.
 * @param {{ guide: any }} props
 */
export function Article63({ guide }) {
  const [open, setOpen] = useState(false);
  if (!guide) return null;
  const link = guide.url ? <Text as="span"><Link href={guide.url} openNewTab>Article 6(3) on EUR-Lex</Link></Text> : null;
  if (!guide.open) {
    return (
      <Section title="Article 6(3) exception: not available here" testId="actpath-art63">
        <Text as="span">{guide.why_closed ?? 'The Article 6(3) exception does not apply to this result.'}</Text>
        {link}
      </Section>
    );
  }
  const tasks = guide.tasks ?? [];
  return (
    <Section title="Could Article 6(3) take this out of high-risk?" testId="actpath-art63">
      <Text as="span">Only if the system does not profile people and poses no significant risk of harm to health, safety or fundamental rights, including by not materially influencing the outcome of decisions, and it does one of these:</Text>
      {open ? (
        <Stack space="space.100">
          {tasks.map((t) => <Text as="span" key={t.code}>{`${t.article}: ${t.summary}`}</Text>)}
          <Text as="span">{`If the provider relies on it, it must document the assessment first (Article 6(4)) and register the system (Article 49(2)).${guide.deployer_note ? ` ${guide.deployer_note}` : ''}`}</Text>
          <Text as="span" size="small" color="color.text.subtle">Ask the ActPath agent "What would take this out of high-risk?" to compare the duties. A hypothetical check, not a finding that the exception applies.</Text>
        </Stack>
      ) : null}
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button appearance="subtle" spacing="compact" iconBefore={open ? 'chevron-down' : 'chevron-right'} onClick={() => setOpen(!open)}>
          {open ? 'Hide the tasks and conditions' : `Show the ${tasks.length} tasks and the conditions`}
        </Button>
        {link}
      </Inline>
    </Section>
  );
}
