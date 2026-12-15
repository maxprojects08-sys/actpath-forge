import React, { useState } from 'react';
import { invoke as bridgeInvoke, router } from '@forge/bridge';
import { Button, Inline, Link, SectionMessage, Stack, Text } from '@forge/react';

/**
 * "Export evidence (CSV)": one file with every AI system in the register (the current filter), its verdict,
 * articles, duties, dates, edit state, text fingerprint and decision-log check. Opens the download at once and
 * keeps a link in case the browser blocked the new tab.
 * @param {{ riskLabel?: string | null, invoke?: (key: string, payload?: any) => Promise<any>, open?: (url: string) => any }} props
 */
export function ExportEvidence({ riskLabel = null, invoke = bridgeInvoke, open = (url) => router.open(url) }) {
  const [state, setState] = useState(/** @type {{ kind: string, data?: any, message?: string }} */ ({ kind: 'idle' }));
  const run = async () => {
    setState({ kind: 'working' });
    try {
      const data = await invoke('exportEvidence', riskLabel ? { riskLabel } : {});
      if (!data?.ok) { setState({ kind: 'error', message: data?.error ?? 'The export did not finish.' }); return; }
      setState({ kind: 'done', data });
      try { await open(data.url); } catch { /* the link below still works */ }
    } catch {
      setState({ kind: 'error', message: 'Forge did not answer. Try the export again in a moment.' });
    }
  };
  return (
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button appearance="primary" isDisabled={state.kind === 'working'} onClick={run}>
          {state.kind === 'working' ? 'Preparing the CSV…' : 'Export evidence (CSV)'}
        </Button>
        {state.kind === 'done' ? (
          <Text size="small" testId="actpath-export-done">
            {`${state.data.rows} ${state.data.rows === 1 ? 'AI system' : 'AI systems'} exported. `}
            <Link href={state.data.url} openNewTab>{`Download ${state.data.filename}`}</Link>
            {` (link works for ${state.data.minutes} minutes)`}
          </Text>
        ) : null}
      </Inline>
      {state.kind === 'error' ? (
        <SectionMessage appearance="warning" title="Not exported" testId="actpath-export-error"><Text>{state.message}</Text></SectionMessage>
      ) : null}
    </Stack>
  );
}
