import React, { useRef, useState } from 'react';
import { Button, Heading, Inline, Label, Link, List, ListItem, SectionMessage, Stack, Text, Textfield } from '@forge/react';
import { invoke } from '@forge/bridge';
import { formatDate } from './model.js';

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
    <Stack space="space.100" testId="actpath-space-coverage">
      <Heading as="h2" size="small">Pages never checked</Heading>
      <Label labelFor="actpath-coverage-space">Confluence space key</Label>
      <Inline space="space.100">
        <Textfield id="actpath-coverage-space" name="space" value={space} onChange={(event) => setSpace(event.target.value)} />
        <Button isDisabled={busy || !space.trim()} onClick={check}>{busy ? 'Loading…' : 'Show coverage'}</Button>
      </Inline>
      {answer?.ok ? (
        <Stack space="space.075">
          <Text>{`${answer.space}: ${answer.checked} of ${answer.total} pages checked (${answer.percent}%).`}</Text>
          {answer.unchecked.length ? (
            <List type="unordered">
              {answer.unchecked.map((page) => (
                <ListItem key={page.id}>
                  {page.url ? <Link href={page.url}>{page.title}</Link> : <Text>{page.title}</Text>}
                  {page.modified ? <Text>{`Updated ${formatDate(page.modified) ?? page.modified}`}</Text> : null}
                </ListItem>
              ))}
            </List>
          ) : <Text>No unchecked pages in this space.</Text>}
        </Stack>
      ) : answer ? <SectionMessage appearance="warning"><Text>{answer.error}</Text></SectionMessage> : null}
    </Stack>
  );
}
