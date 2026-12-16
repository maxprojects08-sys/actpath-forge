import React, { useState } from 'react';
import { Button, Inline, Label, Link, SectionMessage, Select, Stack, Text } from '@forge/react';
import { invoke as bridgeInvoke, router } from '@forge/bridge';
import { surfaceError } from './model.js';

/** @param {{jira: any, confluence: any, risk?: string | null, invoke?: (key: string, payload: any) => Promise<any>, open?: (url: string) => any}} props */
export function AuditBinder({ jira, confluence, risk, invoke = bridgeInvoke, open = (url) => router.open(url) }) {
  const options = [
    { label: 'Whole portfolio', value: 'portfolio' },
    ...(risk ? [{ label: 'Systems in this risk filter', value: 'filtered' }] : []),
    ...(jira?.ok ? jira.issues ?? [] : []).filter((item) => item.riskLabel)
      .map((item) => ({ label: [item.key, item.summary].filter(Boolean).join(' '), value: 'jira:' + item.key })),
    ...(confluence?.ok ? confluence.pages ?? [] : []).filter((item) => item.riskLabel)
      .map((item) => ({ label: (item.title || 'Page ' + item.id) + ' (Confluence)', value: 'page:' + item.id })),
  ];
  const [picked, setPicked] = useState(risk ? 'filtered' : 'portfolio');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState(/** @type {any} */ (null));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const choice = options.find((option) => option.value === picked) ?? options[0];

  async function download() {
    setWorking(true);
    setResult(null);
    setError(null);
    try {
      const selection = choice.value === 'filtered' ? { selection: 'portfolio', riskLabel: risk } : { selection: choice.value };
      const response = await invoke('exportEvidence', { format: 'pdf', ...selection });
      if (!response?.ok) {
        setError(surfaceError(response, 'The audit binder could not be exported. Try again.').message);
        return;
      }
      setResult(response);
      try { await open(response.url); } catch { /* The same download remains available as a link. */ }
    } catch {
      setError('The audit binder could not be exported. Try again.');
    } finally {
      setWorking(false);
    }
  }

  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="end" shouldWrap>
        <Stack space="space.050">
          <Label labelFor="actpath-binder-selection">Systems to include</Label>
          <Select inputId="actpath-binder-selection" value={choice} options={options} isDisabled={working}
            onChange={(option) => {
              if (option && 'value' in option) setPicked(option.value ?? 'portfolio');
              setResult(null);
              setError(null);
            }} />
        </Stack>
        <Button isDisabled={working} onClick={download}>{working ? 'Preparing the audit binder…' : 'Download audit binder (PDF)'}</Button>
      </Inline>
      {result ? (
        <Stack space="space.075">
          <Link href={result.url} openNewTab>{`Download ${result.filename}`}</Link>
          <Text size="small">{`The link expires in ${result.minutes} minutes.`}</Text>
          {result.missingSources?.length ? (
            <Text size="small">{`Sources unavailable during export: ${result.missingSources.join(', ')}.`}</Text>
          ) : null}
        </Stack>
      ) : null}
      {error ? <SectionMessage appearance="warning" title="Audit binder could not be exported"><Text>{error}</Text></SectionMessage> : null}
    </Stack>
  );
}
