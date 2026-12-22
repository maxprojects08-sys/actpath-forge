// Jira issue panel: classify the AI system the work item describes and save the result on it
// (searchable issue property, aiact-* label and a comment with the duties and articles).
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, SectionMessage, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { useGuidedTour } from './components/GuidedTour.jsx';
import { DateWhatIf } from './components/DateWhatIf.jsx';
import { IncidentClock } from './components/IncidentClock.jsx';
import { IssueClassification } from './components/VerdictTrace.jsx';
import { IssueFeatures } from './features/IssueFeatures.jsx';
import { CompliancePlan, DecisionLog, GraphContext, ReviewBox, RiskLozenge, SaveResult, StaleNotice, formatDate, roleText, useClassification } from './components/index.js';

/** @param {{ saved: any }} props */
function SavedLine({ saved }) {
  if (!saved?.riskLabel) return null;
  const parts = [
    saved.role ? roleText(saved.role) : null,
    saved.nextDeadline ? `next duties start ${formatDate(saved.nextDeadline) ?? saved.nextDeadline}` : null,
    saved.classifiedOn ? `saved ${formatDate(saved.classifiedOn) ?? saved.classifiedOn}` : null,
  ].filter(Boolean);
  return (
    <Inline space="space.075" alignBlock="center" shouldWrap>
      <Text size="small" color="color.text.subtle">Saved on this work item:</Text>
      <RiskLozenge label={saved.riskLabel} plainLabel={saved.plainLabel} />
      {parts.length ? <Text size="small" color="color.text.subtle">{parts.join(' · ')}</Text> : null}
    </Inline>
  );
}

export function IssuePanel() {
  const state = useClassification('classifyIssue');
  const tour = useGuidedTour();
  const [saved, setSaved] = useState(/** @type {any} */ (null));
  const [freshness, setFreshness] = useState(/** @type {any} */ (null));

  useEffect(() => {
    invoke('issueState')
      .then((/** @type {any} */ reply) => { if (reply?.ok && reply.saved) { setSaved(reply.saved); setFreshness(reply.freshness ?? null); } })
      .catch(() => {});
  }, []);

  const graphSnapshot = state.response?.graph?.snapshot;
  const rulesAsOf = state.response?.result?.provenance?.as_of;
  const save = (
    <SaveResult
      key={JSON.stringify([state.answers, graphSnapshot])}
      graphSnapshot={graphSnapshot}
      resolverKey="saveIssue"
      answers={state.answers}
      target="issue"
      onSaved={(reply) => { setSaved(reply.saved?.property ?? null); setFreshness(null); }}
      onCheckAgain={state.retry}
    />
  );
  return (
    <Stack space="space.200">
      {/* Jira already titles the panel "EU AI Act check", so no heading of our own. */}
      <SavedLine saved={saved} />
      <StaleNotice freshness={freshness} saved={saved} target="issue" />
      {!state.loading && state.response?.textTruncated ? (
        <SectionMessage appearance="warning" title="Part of the description was left out">
          <Text>This work item was too long to check in full. Move the AI system’s purpose, users and affected people to the top, then check again.</Text>
        </SectionMessage>
      ) : null}
      {rulesAsOf ? <Text size="small">{`Rules as of ${formatDate(rulesAsOf) ?? rulesAsOf}`}</Text> : null}
      <IssueClassification state={state} extraActions={save} guide={tour} features={({ result, evidence }) => (
        <IssueFeatures state={state} result={result} evidence={evidence} saved={saved} answers={state.answers} graphSnapshot={graphSnapshot} />
      )} />
      {state.view.kind === 'result' ? <DateWhatIf key={JSON.stringify([state.answers, graphSnapshot])} answers={state.answers} graphSnapshot={graphSnapshot} onCheckAgain={state.retry} /> : null}
      {state.view.kind === 'result' && state.view.result?.verdict?.label !== 'PROHIBITED' && (state.view.result?.duties ?? []).length ? (
        <CompliancePlan key={`plan-${JSON.stringify([state.answers, graphSnapshot])}`} answers={state.answers} graphSnapshot={graphSnapshot} onCheckAgain={state.retry} />
      ) : null}
      {saved ? <IncidentClock saved={saved} /> : null}
      {saved ? <ReviewBox refreshKey={JSON.stringify(saved)} /> : null}
      {state.view.kind === 'result' || state.view.kind === 'question' ? (
        <GraphContext
          answers={state.answers}
          canPublish={state.view.kind === 'result'}
          inCheck={Number(state.response?.graph?.used) > 0}
          initial={state.response?.graph?.context ?? null}
          onRecheck={state.retry}
        />
      ) : null}
      {saved?.riskLabel ? <DecisionLog /> : null}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanel />
  </React.StrictMode>,
);
