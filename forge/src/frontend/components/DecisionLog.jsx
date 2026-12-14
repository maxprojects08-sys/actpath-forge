import React, { useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Button, Code, SectionMessage, Stack, Text } from '@forge/react';
import { formatDate, riskStyle } from './model.js';

const ACTION_TEXT = {
  saved: 'Result saved',
  edited: 'Text edited after the save',
  'edit-reverted': 'Edit undone: text matches the save again',
  reviewed: 'Reviewed',
  'review-withdrawn': 'Review withdrawn',
  dossier: 'System dossier generated',
};
const TITLE = {
  intact: 'Decision log verified',
  mismatch: 'The saved result does not match the decision log',
  broken: 'The decision log has been altered',
  empty: 'No decisions recorded yet',
};
const APPEARANCE = { intact: 'success', mismatch: 'warning', broken: 'error', empty: 'information' };

/** One line per entry: "3. 14 Dec 2026 · Result saved · High-risk · 1a2b3c4d5e6f". */
export function entryLine(entry) {
  const parts = [
    `${entry.seq}. ${formatDate(String(entry.at ?? '').slice(0, 10)) ?? entry.at}`,
    ACTION_TEXT[entry.action] ?? entry.action,
    entry.riskLabel ? riskStyle(entry.riskLabel).short : null,
  ].filter(Boolean);
  return parts.join(' · ');
}

/**
 * "Verify decision log": checks the hash chain of every save, edit and review of this item, and that what is
 * saved on it now is the last recorded decision.
 * @param {{ invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function DecisionLog({ invoke = bridgeInvoke }) {
  const [state, setState] = useState(/** @type {{ kind: string, data?: any, message?: string }} */ ({ kind: 'idle' }));
  const verify = async () => {
    setState({ kind: 'checking' });
    try {
      const data = await invoke('verifyDecisions');
      setState(data?.ok ? { kind: 'done', data } : { kind: 'error', message: data?.error ?? 'The decision log could not be read.' });
    } catch {
      setState({ kind: 'error', message: 'Forge did not answer. Try again in a moment.' });
    }
  };
  const button = (
    <Button appearance="subtle" isDisabled={state.kind === 'checking'} onClick={verify}>
      {state.kind === 'checking' ? 'Verifying…' : state.kind === 'done' ? 'Verify again' : 'Verify decision log'}
    </Button>
  );
  if (state.kind === 'error') {
    return <Stack space="space.075"><SectionMessage appearance="error" title="Not verified" testId="actpath-log-error"><Text>{state.message}</Text></SectionMessage>{button}</Stack>;
  }
  if (state.kind !== 'done') return button;
  const { status, findings = [], entries = [], head } = state.data;
  return (
    <Stack space="space.075">
      <SectionMessage appearance={APPEARANCE[status] ?? 'information'} title={TITLE[status] ?? 'Decision log'} testId="actpath-log">
        <Stack space="space.050">
          {findings.map((f, i) => <Text key={`f${i}`}>{f}</Text>)}
          {entries.map((e) => <Text key={`e${e.seq}`} size="small">{entryLine(e)}</Text>)}
          {head ? <Text size="small" color="color.text.subtle">{'Latest hash '}<Code>{head.slice(0, 16)}</Code></Text> : null}
        </Stack>
      </SectionMessage>
      {button}
    </Stack>
  );
}
