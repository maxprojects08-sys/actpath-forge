import React from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Text } from '@forge/react';
import { DocumentCard } from './DocumentCard.jsx';
import { eurlexUrlFor, requestPayload } from './model.js';

/**
 * The data that Article 49 asks for in the EU database. Without `answers` the draft is made from the saved result.
 * @param {{answers?: any, invoke?: (key: string, payload: any) => Promise<any>}} props
 */
export function RegistrationButton({ answers, invoke = bridgeInvoke }) {
  return (
    <DocumentCard
      testId="actpath-registration"
      title="EU database registration"
      hint="Drafts the entry for the EU database as a page under this one, for the provider or a public body that uses the system. ActPath does not submit it."
      article={{ label: 'Article 49', url: eurlexUrlFor('Article 49') }}
      button="Create EU database registration draft"
      subject={answers ?? 'saved'}
      create={() => invoke('createRegistrationDraft', answers ? requestPayload(answers) : { fromSaved: true })}
      errorTitle="Registration draft not created"
      failed="The registration draft could not be created. Try again."
      interrupted="Forge did not confirm the registration draft. Try again: if the page was already created, it is updated."
      done={() => ({
        title: 'EU database registration draft ready',
        children: <Text>Your team completes the draft and enters it in the EU database separately.</Text>,
      })}
    />
  );
}
