import React, { useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Button, Inline, Link, List, ListItem, SectionMessage, Stack, Text } from '@forge/react';
import { Line } from './Line.jsx';
import { Section } from './Section.jsx';

/** @param {{ invoke?: (key: string) => Promise<any> }} props */
export function JiraCoverage({ invoke = bridgeInvoke }) {
  const [results, setResults] = useState(/** @type {any} */ (null));
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    try {
      setResults(await invoke('jiraCoverage'));
    } catch {
      setResults({ ok: false, error: 'Jira did not finish the search. Try again.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Possibly AI, not checked yet" level="h2" size="small"
      hint="Finds keyword matches in work items updated in the last 180 days. A match is only a hint: open it and run EU AI Act check for a verdict.">
      <Inline><Button isDisabled={busy} onClick={load}>{busy ? 'Searching Jira…' : 'Find unchecked work items'}</Button></Inline>
      {!busy && results?.ok ? (
        <Stack space="space.075">
          {results.issues.length ? (
            <List type="unordered">
              {results.issues.map(({ key, summary, url }) => (
                <ListItem key={key}>
                  <Inline space="space.075" shouldWrap>
                    <Line>{[key, summary].filter(Boolean).join(' · ')}</Line>
                    <Line><Link href={url}>{`Check now for ${key}`}</Link></Line>
                  </Inline>
                </ListItem>
              ))}
            </List>
          ) : <Text>No unchecked work items matched these keywords.</Text>}
          {results.hasMore ? (
            <Link href={results.searchUrl}>{results.remainingEstimate
              ? `About ${results.remainingEstimate} more matches in Jira` : 'See more matches in Jira'}</Link>
          ) : null}
          <Line size="small" color="color.text.subtle">{`Search terms include ${results.terms.join(', ')}.`}</Line>
        </Stack>
      ) : null}
      {!busy && results && !results.ok ? <SectionMessage appearance="warning"><Text>{results.error}</Text></SectionMessage> : null}
    </Section>
  );
}
