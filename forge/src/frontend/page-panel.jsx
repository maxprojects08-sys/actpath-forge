// Confluence byline panel: classify the AI system the open page describes, right where it is designed,
// and save the verdict on the page (byline, label and a CQL-searchable property).
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Heading, Inline, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { AskRovo, ClassificationView, DossierButton, SaveResult, StaleNotice, DecisionLog, rovoQuestion, savedSummary, useClassification, useSavedAnswers, useShownView } from './components/index.js';
import { PageFeatures } from './features/PageFeatures.jsx';
import { FriaButton } from './components/FriaButton.jsx';
import { RegistrationButton } from './components/RegistrationButton.jsx';

export function PagePanel() {
  const state = useShownView(useClassification('classifyPage'));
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

  // An edited page makes the saved result history: its verdict is not shown and its answers are not used again.
  const current = freshness?.stale ? null : saved;
  const answering = useSavedAnswers(state, current);

  const title = state.response?.title;
  const checked = JSON.stringify(state.answers);
  const hasResult = state.view.kind === 'result';
  const fria = <FriaButton key={`fria-${JSON.stringify(saved)}`} saved={(freshness?.stale ?? saved?.stale) ? null : saved} />;
  const verdict = hasResult ? state.view.result.verdict : null;
  const actions = (
    <>
      <SaveResult
        key={checked}
        resolverKey="savePage"
        answers={state.answers}
        target="page"
        isSaved={savedSummary(current, state.view.result)?.differs === false}
        onSaved={(r) => {
          setSaved(r.saved?.property ?? null);
          setFreshness(null);
          setSavedRegistration(state.response?.registrationDraft === true);
        }}
      />
      {verdict ? <AskRovo question={rovoQuestion({ item: 'this Confluence page', label: verdict.label, role: state.view.result.system?.role })} /> : null}
    </>
  );
  const tabs = [
    { id: 'documents', label: 'Documents', content: (
      <Stack space="space.200">
        <Box><DossierButton key={`dossier-${checked}`} answers={state.answers} /></Box>
        {state.response?.registrationDraft === true ? <Box><RegistrationButton key={`registration-${checked}`} answers={state.answers} /></Box> : null}
        <Box>{fria}</Box>
      </Stack>
    ) },
    { id: 'log', label: 'Log', lazy: true, content: saved?.riskLabel ? <DecisionLog autoLoad />
      : <Text color="color.text.subtle">Save the result to this page first. From then on, every decision is kept in a log anyone can verify.</Text> },
  ];
  return (
    <Stack space="space.200">
      <Inline space="space.100" rowSpace="space.0" alignBlock="baseline" shouldWrap>
        <Heading as="h1" size="small">EU AI Act check</Heading>
        {title ? <Text as="span" size="small" color="color.text.subtle">{`Page: ${title}`}</Text> : null}
      </Inline>
      <StaleNotice freshness={freshness} saved={saved} target="page" />
      {hasResult ? null : fria}
      {!hasResult && savedRegistration ? <RegistrationButton /> : null}
      <ClassificationView
        state={answering ? { ...state, view: { kind: 'loading' } } : state}
        kind="page"
        saved={current}
        extraActions={actions}
        features={({ result, evidence }) => (
          <PageFeatures state={state} result={result} evidence={evidence} saved={saved} answers={state.answers} />
        )}
        tabs={tabs}
      />
      {/* Without a verdict there are no tabs, but a saved result keeps its log within reach. */}
      {!hasResult && !state.loading && saved?.riskLabel ? <DecisionLog /> : null}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <PagePanel />
  </React.StrictMode>,
);
