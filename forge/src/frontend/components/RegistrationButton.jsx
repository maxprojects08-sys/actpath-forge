import React, { useState } from 'react';
import { Button, Link, SectionMessage, Stack, Text } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { requestPayload } from './model.js';

/** @param {{answers?: any, invoke?: (key: string, payload: any) => Promise<any>}} props */
export function RegistrationButton({ answers, invoke = bridgeInvoke }) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(/** @type {any} */ (null));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await invoke('createRegistrationDraft', answers ? requestPayload(answers) : { fromSaved: true });
      if (response?.ok) setDraft(response);
      else setError(response?.error ?? 'The registration draft could not be created.');
    } catch {
      setError('The registration draft could not be created. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack space="space.100">
      <Button isDisabled={busy} onClick={create}>{busy ? 'Preparing the registration draft…' : 'Create EU database registration draft'}</Button>
      {draft && !error ? (
        <SectionMessage appearance="success" title="EU database registration draft ready">
          <Link href={draft.url} openNewTab>{draft.title}</Link>
        </SectionMessage>
      ) : null}
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
    </Stack>
  );
}
