import React, { useState } from 'react';
import { Button, Inline, Link, Stack, Text } from '@forge/react';
import measures from '../../legal/measured.json';

/**
 * How ActPath was measured, with the evidence for each number. `isOpen` shows it without the button, for a tab.
 * @param {{ isOpen?: boolean }} props
 */
export function MeasuredBox({ isOpen = false }) {
  const [chosen, setOpen] = useState(false);
  const open = isOpen || chosen;
  return (
    <Stack space="space.100">
      {isOpen ? null : <Inline><Button appearance="subtle" iconBefore={open ? 'chevron-down' : 'chevron-right'} onClick={() => setOpen(!open)}>How accurate is ActPath?</Button></Inline>}
      {open ? <Stack space="space.150">
        <Text size="small">Free-text understanding is the weak spot, especially when a description leaves out what the system decides. The panel asks a question when needed. These case sets measure known examples; they do not prove accuracy on every real system.</Text>
        {measures.map((measure) => <Stack key={measure.name} space="space.050">
          <Link href={`https://github.com/maxprojects08-sys/actpath-forge/blob/main/${measure.evidence}`} openNewTab>{measure.name}</Link>
          <Text size="small">{`${measure.what}: ${measure.result}. ${measure.detail ?? ''} ${measure.revisionLabel}: ${measure.revision}.`}</Text>
          {measure.resultEvidence ? <Link href={`https://github.com/maxprojects08-sys/actpath-forge/blob/main/${measure.resultEvidence}`} openNewTab>Reported results</Link> : null}
        </Stack>)}
      </Stack> : null}
    </Stack>
  );
}
