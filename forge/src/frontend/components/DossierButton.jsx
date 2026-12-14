// "Create system dossier" on the Confluence page panel: writes an Annex IV-style technical documentation draft as a
// child page, filled only with what ActPath knows, and says how much is left for the team to complete.
import React, { useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Button, Code, Link, SectionMessage, SectionMessageAction, Stack, Text } from '@forge/react';
import { requestPayload } from './model.js';

/** @param {{ answers: any, invoke?: (key: string, payload: any) => Promise<any> }} props */
export function DossierButton({ answers, invoke = bridgeInvoke }) {
  const [status, setStatus] = useState(/** @type {any} */ ({ kind: 'idle' }));

  const create = async () => {
    setStatus({ kind: 'busy' });
    try {
      const r = /** @type {any} */ (await invoke('createDossier', requestPayload(answers)));
      if (r?.ok) setStatus({ kind: 'done', r });
      else setStatus({ kind: 'error', message: r?.error ?? 'The dossier was not created.', retryable: r?.retryable !== false });
    } catch {
      setStatus({ kind: 'error', message: 'Forge did not finish creating the dossier. Try again.', retryable: true });
    }
  };

  if (status.kind === 'done') {
    const r = status.r;
    return (
      <SectionMessage appearance="success" title={r.created ? 'System dossier created' : 'System dossier updated'} testId="actpath-dossier-done">
        <Stack space="space.075">
          <Link href={r.url} openNewTab>{r.title}</Link>
          <Text>{`${r.points} Annex IV points: ${r.prefilled} pre-filled, ${r.related} linked to your duties, ${r.toComplete} for the team to complete.${r.required ? ' Article 11 requires this documentation for this result.' : ''}`}</Text>
          <Text size="small">{'Fingerprint '}<Code>{String(r.fingerprint).slice(0, 16)}</Code>{' (SHA-256 of the description, answers, result and law version).'}</Text>
        </Stack>
      </SectionMessage>
    );
  }
  if (status.kind === 'error') {
    const actions = status.retryable ? [<SectionMessageAction key="retry" onClick={create}>Try again</SectionMessageAction>] : undefined;
    return (
      <SectionMessage appearance="error" title="Dossier not created" actions={actions} testId="actpath-dossier-error">
        <Text>{status.message}</Text>
      </SectionMessage>
    );
  }
  return (
    <Button isDisabled={status.kind === 'busy'} onClick={create}>
      {status.kind === 'busy' ? 'Creating dossier…' : 'Create system dossier'}
    </Button>
  );
}
