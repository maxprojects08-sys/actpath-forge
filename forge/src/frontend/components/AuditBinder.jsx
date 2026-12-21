import React, { useState } from 'react';
import { Box, Button, Inline, Label, Link, SectionMessage, Select, Stack, Text, xcss } from '@forge/react';
import { invoke as bridgeInvoke, router } from '@forge/bridge';
import { surfaceError } from './model.js';

const card = xcss({
  borderWidth: 'border.width', borderStyle: 'solid', borderColor: 'color.border', borderRadius: 'radius.large',
  backgroundColor: 'elevation.surface', padding: 'space.200',
});
const picker = xcss({ width: '360px', maxWidth: '100%' });

/**
 * The audit binder: a signed PDF with one section per system. The person chooses what goes in; the download opens by
 * itself and stays as a link for as long as it works.
 * @param {{jira: any, confluence: any, risk?: string | null, invoke?: (key: string, payload: any) => Promise<any>, open?: (url: string) => any}} props
 */
export function AuditBinder({ jira, confluence, risk, invoke = bridgeInvoke, open = (url) => router.open(url) }) {
  const options = [
    { label: 'Whole register', value: 'portfolio' },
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
    <Box xcss={card} testId="actpath-audit-binder">
      <Stack space="space.150">
        <Stack space="space.025">
          <Text weight="medium">Audit binder (PDF)</Text>
          <Text size="small" color="color.text.subtle">One section per system: verdict, cited articles, dated duties, review, compliance plan and decision log check.</Text>
        </Stack>
        <Inline space="space.100" rowSpace="space.100" alignBlock="end" shouldWrap>
          <Box xcss={picker}>
            <Stack space="space.050">
              <Label labelFor="actpath-binder-selection">Systems to include</Label>
              <Select inputId="actpath-binder-selection" value={choice} options={options} isDisabled={working}
                onChange={(option) => {
                  if (option && 'value' in option) setPicked(option.value ?? 'portfolio');
                  setResult(null);
                  setError(null);
                }} />
            </Stack>
          </Box>
          <Button isDisabled={working} onClick={download}>{working ? 'Preparing the audit binder…' : 'Download audit binder (PDF)'}</Button>
        </Inline>
        {result ? (
          <SectionMessage appearance="success" title="Audit binder ready">
            <Text><Link href={result.url} openNewTab>{`Download ${result.filename}`}</Link></Text>
            <Text>{`The link works for ${result.minutes} minutes.`}</Text>
            {result.missingSources?.length ? (
              <Text>{`Sources unavailable during export: ${result.missingSources.join(', ')}.`}</Text>
            ) : null}
          </SectionMessage>
        ) : null}
        {error ? <SectionMessage appearance="warning" title="Audit binder could not be exported"><Text>{error}</Text></SectionMessage> : null}
      </Stack>
    </Box>
  );
}
