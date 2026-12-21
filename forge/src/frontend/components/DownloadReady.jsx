import React, { useEffect, useState } from 'react';
import { Link, SectionMessage, Stack, Text } from '@forge/react';
import { Line } from './Line.jsx';

const clock = (time) => `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;

/**
 * An exported file that is ready: its link and until when the link works. After that it says the link has expired,
 * instead of leaving a dead link on the page. Give it a `key` per file, so a new export starts a new countdown.
 * @param {{ title: string, file: { url: string, filename: string, minutes: number }, testId?: string, children?: any }} props `children`: what else to say about the file
 */
export function DownloadReady({ title, file, testId, children }) {
  const minutes = Number(file.minutes) || 0;
  const [until] = useState(() => clock(new Date(Date.now() + minutes * 60_000)));
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!minutes) return undefined;
    const timer = /** @type {any} */ (setTimeout(() => setExpired(true), minutes * 60_000));
    timer.unref?.(); // in Node (the tests) a pending timer would keep the process alive
    return () => clearTimeout(timer);
  }, [minutes]);
  if (expired) {
    return (
      <SectionMessage appearance="information" title="The download link has expired" testId={testId && `${testId}-expired`}>
        <Text>{`Export again for a new link to ${file.filename}.`}</Text>
      </SectionMessage>
    );
  }
  return (
    <SectionMessage appearance="success" title={title} testId={testId}>
      <Stack space="space.050">
        <Line weight="medium"><Link href={file.url} openNewTab>{`Download ${file.filename}`}</Link></Line>
        <Line>{[children, minutes ? `The link works for ${minutes} minutes, until ${until}.` : null].filter(Boolean).join(' ')}</Line>
      </Stack>
    </SectionMessage>
  );
}
