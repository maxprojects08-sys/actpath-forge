// "Create system dossier" on the Confluence page panel: writes an Annex IV-style technical documentation draft as a
// child page, filled only with what ActPath knows, and says how much is left for the team to complete.
import React from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Code, Text } from '@forge/react';
import { DocumentCard } from './DocumentCard.jsx';
import { recordChanged } from './recordChanges.js';
import { eurlexUrlFor, requestPayload } from './model.js';

/** @param {{ answers: any, invoke?: (key: string, payload: any) => Promise<any> }} props */
export function DossierButton({ answers, invoke = bridgeInvoke }) {
  return (
    <DocumentCard
      testId="actpath-dossier"
      title="System dossier"
      hint="Drafts the technical documentation of Article 11 and Annex IV as a page under this one, for the team that builds the system."
      article={{ label: 'Article 11', url: eurlexUrlFor('Article 11') }}
      button="Create system dossier"
      subject={answers}
      create={() => invoke('createDossier', requestPayload(answers))}
      // The resolver also writes the dossier to the decision log.
      onCreated={recordChanged}
      errorTitle="Dossier not created"
      failed="The dossier was not created. Try again."
      interrupted="Forge did not confirm the dossier. Try again: if the page was already created, it is updated."
      done={(reply) => ({
        title: reply.created ? 'System dossier created' : 'System dossier updated',
        children: (
          <>
            <Text>{`${reply.points} Annex IV points: ${reply.prefilled} pre-filled, ${reply.related} linked to your duties, ${reply.toComplete} for the team to complete.${reply.required ? ' Article 11 requires this documentation for this result.' : ''}`}</Text>
            <Text size="small" color="color.text.subtle">{'Fingerprint '}<Code>{String(reply.fingerprint).slice(0, 16)}</Code>{'. It changes when the page text, the answers, the result or the law version changes.'}</Text>
          </>
        ),
      })}
    />
  );
}
