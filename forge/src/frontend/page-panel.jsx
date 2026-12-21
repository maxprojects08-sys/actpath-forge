// Confluence byline panel: classify the AI system the open page describes, right where it is designed,
// and save the verdict on the page (byline, label and a CQL-searchable property).
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Inline, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { ClassificationView, DossierButton, SaveResult, RiskLozenge, StaleNotice, DecisionLog, formatDate, useClassification } from './components/index.js';
import { PageFeatures } from './features/PageFeatures.jsx';
import { FriaButton } from './components/FriaButton.jsx';
import { RegistrationButton } from './components/RegistrationButton.jsx';

export function PagePanel() {
  const state = useClassification('classifyPage');
  const [saved, setSaved] = useState(/** @type {any} */ (null));
  const [freshness, setFreshness] = useState(/** @type {any} */ (null));
  const [savedRegistration, setSavedRegistration] = useState(false);

  useEffect(() => {
    invoke('pageState').then((/** @type {any} */ r) => {
      if (r?.ok && r.saved) {
        setSaved(r.saved);
        setFreshness(r.freshness ?? null);
        setSavedRegistration(r.registrationDraft === true);
      }
    }).catch(() => {});
  }, []);

  const title = state.response?.title;
  const fria = <FriaButton key={`fria-${JSON.stringify(saved)}`} saved={(freshness?.stale ?? saved?.stale) ? null : saved} />;
  const showActionsWithVerdict = state.view.kind === 'result';
  const save = (
    <SaveResult
      key={JSON.stringify(state.answers)}
      resolverKey="savePage"
      answers={state.answers}
      target="page"
      onSaved={(r) => {
        setSaved(r.saved?.property ?? null);
        setFreshness(null);
        setSavedRegistration(state.response?.registrationDraft === true);
      }}
    />
  );
  const actions = (
    <Stack space="space.100">
      {save}
      <DossierButton key={`dossier-${JSON.stringify(state.answers)}`} answers={state.answers} />
      {state.response?.registrationDraft === true ? <RegistrationButton key={`registration-${JSON.stringify(state.answers)}`} answers={state.answers} /> : null}
      {showActionsWithVerdict ? fria : null}
    </Stack>
  );
  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Heading as="h1" size="medium">EU AI Act check</Heading>
        {title ? <Text color="color.text.subtle">{`Page: ${title}`}</Text> : null}
        {saved?.riskLabel ? (
          <Inline space="space.075" alignBlock="center" shouldWrap>
            <Text size="small" color="color.text.subtle">Saved on this page:</Text>
            <RiskLozenge label={saved.riskLabel} plainLabel={saved.plainLabel} />
            {saved.classifiedOn ? <Text size="small" color="color.text.subtle">{`on ${formatDate(saved.classifiedOn) ?? saved.classifiedOn}`}</Text> : null}
          </Inline>
        ) : null}
      </Stack>
      <StaleNotice freshness={freshness} saved={saved} target="page" />
      {showActionsWithVerdict ? null : fria}
      {!showActionsWithVerdict && savedRegistration ? <RegistrationButton /> : null}
      <ClassificationView state={state} kind="page" extraActions={actions} features={({ result, evidence }) => (
        <PageFeatures state={state} result={result} evidence={evidence} saved={saved} answers={state.answers} />
      )} />
      {saved?.riskLabel ? <DecisionLog /> : null}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <PagePanel />
  </React.StrictMode>,
);
