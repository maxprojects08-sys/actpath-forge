import React, { useState } from 'react';
import { Button, Inline, Link, Stack, Strong, Text } from '@forge/react';

/** A short explanation first. Keep the underlying text separate and verbatim. */
export function FinancialSectorNote({ note }) {
  const [expanded, setExpanded] = useState(false);
  if (!note) return null;
  return (
    <Stack space="space.100">
      <Text><Strong>Financial services: </Strong>{note.summary}</Text>
      <Inline space="space.150" alignBlock="center" shouldWrap>
        <Link href={note.eurlex_url} openNewTab>{note.article} (EUR-Lex)</Link>
        {note.exception_url ? <Link href={note.exception_url} openNewTab>{note.exception_article} (EUR-Lex)</Link> : null}
        <Button appearance="subtle" onClick={() => setExpanded(!expanded)}>
          {`${expanded ? 'Hide' : 'Read'} ${note.article} text`}
        </Button>
      </Inline>
      {expanded ? <Text size="small">{`“${note.quote}”`}</Text> : null}
      {expanded && note.exception_quote ? <Text size="small">{`“${note.exception_quote}”`}</Text> : null}
    </Stack>
  );
}
