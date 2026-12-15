import React, { useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Button, Heading, Inline, Link, List, ListItem, SectionMessage, Stack, Text } from '@forge/react';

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
    <Stack space="space.100">
      <Heading as="h2" size="small">Possibly AI, not checked yet</Heading>
      <Text>Find keyword matches in work items updated in the last 180 days. Open a work item and run EU AI Act check for a verdict.</Text>
      <Button isDisabled={busy} onClick={load}>{busy ? 'Searching Jira…' : 'Find unchecked work items'}</Button>
      {!busy && results?.ok ? (
        <Stack space="space.075">
          {results.issues.length ? (
            <List type="unordered">
              {results.issues.map(({ key, summary, url }) => (
                <ListItem key={key}>
                  <Inline space="space.075" shouldWrap>
                    <Text>{[key, summary].filter(Boolean).join(' · ')}</Text>
                    <Link href={url}>{`Check now for ${key}`}</Link>
                  </Inline>
                </ListItem>
              ))}
            </List>
          ) : <Text>No unchecked work items matched these keywords.</Text>}
          {results.hasMore ? (
            <Link href={results.searchUrl}>{results.remainingEstimate
              ? `About ${results.remainingEstimate} more matches in Jira` : 'See more matches in Jira'}</Link>
          ) : null}
          <Text size="small" color="color.text.subtle">{`Search terms include ${results.terms.join(', ')}.`}</Text>
        </Stack>
      ) : null}
      {!busy && results && !results.ok ? <SectionMessage appearance="warning"><Text>{results.error}</Text></SectionMessage> : null}
    </Stack>
  );
}
