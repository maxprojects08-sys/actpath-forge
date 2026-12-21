import React, { useRef, useState } from 'react';
import { Box, Button, Inline, Label, Link, List, ListItem, ProgressBar, SectionMessage, Stack, Text, Textfield, xcss } from '@forge/react';
import { invoke } from '@forge/bridge';
import { Line } from './Line.jsx';
import { formatDate } from './model.js';
import { Section } from './Section.jsx';

const field = xcss({ width: '320px', maxWidth: '100%' });

/** How many pages of one space have a saved check, and the latest ones without. */
export function ConfluenceCoverage() {
  const [space, setSpace] = useState('');
  const [answer, setAnswer] = useState(/** @type {any} */ (null));
  const [busy, setBusy] = useState(false);
  const cache = useRef(new Map());
  const check = async () => {
    const key = space.trim();
    if (cache.current.has(key)) { setAnswer(cache.current.get(key)); return; }
    setBusy(true);
    setAnswer(null);
    try {
      const result = /** @type {any} */ (await invoke('confluenceCoverage', { space: key }));
      if (result?.ok) cache.current.set(key, result);
      setAnswer(result);
    } catch { setAnswer({ ok: false, error: 'Space coverage did not load. Try again.' }); }
    finally { setBusy(false); }
  };
  return (
    <Section title="Pages never checked" level="h2" size="small" testId="actpath-space-coverage"
      hint="See how many pages of a space have a saved check and which ones do not. Not every page describes an AI system.">
      <Inline space="space.100" rowSpace="space.100" alignBlock="end" shouldWrap>
        <Box xcss={field}>
          <Stack space="space.050">
            <Label labelFor="actpath-coverage-space">Confluence space key</Label>
            <Textfield id="actpath-coverage-space" name="space" value={space} onChange={(event) => setSpace(event.target.value)} />
          </Stack>
        </Box>
        <Button isDisabled={busy || !space.trim()} onClick={check}>{busy ? 'Loading…' : 'Show coverage'}</Button>
      </Inline>
      {answer?.ok ? (
        <Stack space="space.100">
          <Text weight="medium">{`${answer.space}: ${answer.checked} of ${answer.total} pages checked (${answer.percent}%).`}</Text>
          <ProgressBar value={answer.percent / 100} ariaLabel={`Pages checked in ${answer.space}`} />
          {answer.unchecked.length ? (
            <List type="unordered">
              {answer.unchecked.map((page) => (
                <ListItem key={page.id}>
                  <Stack space="space.025">
                    <Line>{page.url ? <Link href={page.url}>{page.title}</Link> : page.title}</Line>
                    {page.modified ? <Line size="small" color="color.text.subtle">{`Updated ${formatDate(page.modified) ?? page.modified}`}</Line> : null}
                  </Stack>
                </ListItem>
              ))}
            </List>
          ) : <Text>No unchecked pages in this space.</Text>}
        </Stack>
      ) : answer ? <SectionMessage appearance="warning"><Text>{answer.error}</Text></SectionMessage> : null}
    </Section>
  );
}
