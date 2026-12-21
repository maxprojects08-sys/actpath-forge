import React, { useState } from 'react';
import { Button, DynamicTable, Inline, Link, Stack } from '@forge/react';
import measures from '../../legal/measured.json';
import { Line } from './Line.jsx';
import { Section } from './Section.jsx';

const file = (path) => `https://github.com/maxprojects08-sys/actpath-forge/blob/main/${path}`;
const HEAD = { cells: [
  { key: 'test', content: 'What was tested', width: 34 },
  { key: 'result', content: 'Result', width: 12 },
  { key: 'meaning', content: 'What it shows', width: 54 },
] };

/**
 * How ActPath was measured, with the evidence for each number. `isOpen` shows it without the button, for a tab.
 * @param {{ isOpen?: boolean }} props
 */
export function MeasuredBox({ isOpen = false }) {
  const [chosen, setChosen] = useState(false);
  const rows = measures.map((measure) => ({ key: measure.name, cells: [
    {
      key: measure.name,
      content: (
        <Stack space="space.025">
          <Line><Link href={file(measure.evidence)} openNewTab>{measure.name}</Link></Line>
          <Line size="small" color="color.text.subtle">{`${measure.revisionLabel}: ${measure.revision}`}</Line>
          {measure.resultEvidence ? <Line size="small"><Link href={file(measure.resultEvidence)} openNewTab>Reported results</Link></Line> : null}
        </Stack>
      ),
    },
    { key: `result ${measure.name}`, content: <Line weight="bold">{measure.result}</Line> },
    {
      key: `meaning ${measure.name}`,
      content: (
        <Stack space="space.025">
          <Line>{measure.what}</Line>
          {measure.detail ? <Line size="small" color="color.text.subtle">{measure.detail}</Line> : null}
        </Stack>
      ),
    },
  ] }));
  return (
    <Stack space="space.100">
      {isOpen ? null : (
        <Inline>
          <Button appearance="subtle" iconBefore={chosen ? 'chevron-down' : 'chevron-right'} onClick={() => setChosen(!chosen)}>How accurate is ActPath?</Button>
        </Inline>
      )}
      {isOpen || chosen ? (
        <Section title="How ActPath was tested" level="h2" size="small"
          hint="Free-text understanding is the weak spot, especially when a description leaves out what the system decides. The panel asks a question when needed. These case sets measure known examples; they do not prove accuracy on every real system.">
          <DynamicTable head={HEAD} rows={rows} label="Test results of ActPath" />
        </Section>
      ) : null}
    </Stack>
  );
}
