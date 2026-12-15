import React, { useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Button, Link, SectionMessage, Text } from '@forge/react';
import { canCreateFria } from '../../fria/eligibility.js';

/** @param {{ saved: any, invoke?: (key: string) => Promise<any> }} props */
export function FriaButton({ saved, invoke = bridgeInvoke }) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(/** @type {any} */ (null));
  const [error, setError] = useState('');
  if (!canCreateFria(saved)) return null;

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await invoke('createFria');
      if (result?.ok) setDraft(result);
      else setError(result?.error ?? 'The FRIA draft could not be saved.');
    } catch {
      setError('Forge did not confirm the FRIA draft was saved. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button isDisabled={busy} onClick={create}>{busy ? 'Saving FRIA draft…' : 'Create FRIA draft'}</Button>
      {draft && !error ? (
        <SectionMessage appearance="success" title={draft.created ? 'FRIA draft created' : 'FRIA draft updated'}>
          <Link href={draft.url} openNewTab>{draft.title}</Link>
        </SectionMessage>
      ) : null}
      {error ? <SectionMessage appearance="error" title="FRIA draft could not be saved"><Text>{error}</Text></SectionMessage> : null}
    </>
  );
}
