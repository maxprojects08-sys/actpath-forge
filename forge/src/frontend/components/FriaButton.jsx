import React from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Text } from '@forge/react';
import { canCreateFria } from '../../fria/eligibility.js';
import { DocumentCard } from './DocumentCard.jsx';
import { eurlexUrlFor } from './model.js';

/**
 * The fundamental rights impact assessment (FRIA), only when the saved result includes the Article 27 duty.
 * @param {{ saved: any, invoke?: (key: string) => Promise<any> }} props
 */
export function FriaButton({ saved, invoke = bridgeInvoke }) {
  if (!canCreateFria(saved)) return null;
  return (
    <DocumentCard
      testId="actpath-fria"
      title="Fundamental rights impact assessment"
      hint="Drafts the assessment of the impact on people's rights as a page under this one. The saved result lists it as a duty before first use."
      article={{ label: 'Article 27', url: eurlexUrlFor('Article 27') }}
      button="Create FRIA draft"
      subject={saved}
      create={() => invoke('createFria')}
      errorTitle="FRIA draft could not be saved"
      failed="The FRIA draft could not be saved. Try again."
      interrupted="Forge did not confirm the FRIA draft was saved. Try again: if the page was already created, it is updated."
      done={(reply) => ({
        title: reply.created ? 'FRIA draft created' : 'FRIA draft updated',
        children: <Text>Your team completes the assessment. Article 27(3) then asks the deployer to notify the market surveillance authority of its results.</Text>,
      })}
    />
  );
}
