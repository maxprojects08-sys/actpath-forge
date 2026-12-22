// Jira issue panel: classify the AI system the work item describes and save the result on it
// (searchable issue property, aiact-* label and a comment with the duties and articles).
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Box, SectionMessage, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { useGuidedTour } from './components/GuidedTour.jsx';
import { DateWhatIf } from './components/DateWhatIf.jsx';
import { IncidentClock } from './components/IncidentClock.jsx';
import { IssueFeatures } from './features/IssueFeatures.jsx';
import { AskRovo, ClassificationView, CompliancePlan, DecisionLog, GraphContext, ReviewBox, SaveResult, StaleNotice, isProhibited, rovoQuestion, savedSummary, useClassification, useSavedAnswers, useShownView } from './components/index.js';

export function IssuePanel() {
  const state = useShownView(useClassification('classifyIssue'));
  const tour = useGuidedTour();
  const [saved, setSaved] = useState(/** @type {any} */ (null));
  const [freshness, setFreshness] = useState(/** @type {any} */ (null));
  const [review, setReview] = useState(/** @type {string | null} */ (null));
  const store = (/** @type {any} */ property, /** @type {any} */ fresh, /** @type {boolean | undefined} */ reviewAsked) => {
    setSaved(property);
    setFreshness(fresh);
    // The record says "needed" for every serious result; whether anybody has to review it is up to the site's policy.
    const now = property?.reviewState ?? null;
    setReview(now === 'needed' && reviewAsked === false ? null : now);
  };

  useEffect(() => {
    invoke('issueState')
      .then((/** @type {any} */ reply) => { if (reply?.ok && reply.saved) store(reply.saved, reply.freshness ?? null, reply.reviewAsked); })
      .catch(() => {});
  }, []);

  // The review box asks for the current state itself; the header and the tab label follow its answer.
  const reviewInvoke = useCallback(async (/** @type {string} */ key, /** @type {any} */ payload) => {
    const reply = /** @type {any} */ (await invoke(key, payload));
    if (key === 'reviewState' && reply?.ok) {
      const now = reply.status?.state;
      setReview(now === 'reviewed' ? 'current' : now === 'stale' ? 'stale' : now === 'unreviewed' && reply.gated ? 'needed' : null);
    }
    return reply;
  }, []);

  // An edited text makes the saved result history: its verdict is not shown and its answers are not used again.
  const current = freshness?.stale ? null : saved;
  const answering = useSavedAnswers(state, current);

  const graphSnapshot = state.response?.graph?.snapshot;
  const checked = JSON.stringify([state.answers, graphSnapshot, state.checks]);
  const result = state.view.kind === 'result' ? state.view.result : null;
  const actions = (
    <>
      <SaveResult
        key={checked}
        graphSnapshot={graphSnapshot}
        resolverKey="saveIssue"
        answers={state.answers}
        target="issue"
        isSaved={savedSummary(current, result)?.differs === false}
        onSaved={(reply) => store(reply.saved?.property ?? null, null, reply.reviewAsked)}
        onCheckAgain={state.retry}
      />
      {/* Outside the tabs: it opens by itself when the dates of an existing plan have moved. */}
      {result && !isProhibited(result.verdict?.label) && (result.duties ?? []).length
        ? <CompliancePlan key={`plan-${checked}`} answers={state.answers} graphSnapshot={graphSnapshot} onCheckAgain={state.retry} /> : null}
      {result && state.response?.issueKey
        ? <AskRovo question={rovoQuestion({ item: state.response.issueKey, label: result.verdict?.label, plainLabel: result.verdict?.plain_label, role: result.system?.role })} /> : null}
    </>
  );
  const graph = (canPublish) => (
    <GraphContext
      answers={state.answers}
      canPublish={canPublish}
      inCheck={Number(state.response?.graph?.used) > 0}
      initial={state.response?.graph?.context ?? null}
      onRecheck={state.retry}
    />
  );
  const waiting = review === 'needed' || review === 'stale';
  const reviewStack = saved ? (
    <Stack space="space.200">
      <ReviewBox invoke={reviewInvoke} refreshKey={JSON.stringify(saved)} />
      {saved.riskLabel ? <Box><DecisionLog autoLoad /></Box> : null}
      <IncidentClock saved={saved} />
    </Stack>
  ) : null;
  const tabs = [
    { id: 'review', label: 'Review', count: saved && waiting ? 1 : 0, waiting: true, lazy: true, content: saved ? reviewStack : <Text color="color.text.subtle">Save the result to this work item first. Then a second person can review it, and every decision is kept in a log anyone can verify.</Text> },
    { id: 'linked', label: 'Linked work', count: Number(state.response?.graph?.used) || 0, lazy: true, content: graph(true) },
  ];
  return (
    <Stack space="space.200">
      {/* Jira already titles the panel "EU AI Act check", so no heading of our own. */}
      <StaleNotice freshness={freshness} saved={saved} target="issue" />
      {!state.loading && state.response?.textTruncated ? (
        <SectionMessage appearance="warning" title="Part of the description was left out">
          <Text>This work item was too long to check in full. Move the AI system’s purpose, users and affected people to the top, then check again.</Text>
        </SectionMessage>
      ) : null}
      <ClassificationView
        state={answering ? { ...state, view: { kind: 'loading' } } : state}
        kind="issue"
        saved={current}
        review={review}
        extraActions={actions}
        guide={tour}
        features={(shown) => (
          <IssueFeatures state={state} result={shown.result} evidence={shown.evidence} saved={saved} answers={state.answers} graphSnapshot={graphSnapshot} />
        )}
        todo={result && result.duty_count !== 0 ? <DateWhatIf key={checked} answers={state.answers} graphSnapshot={graphSnapshot} current={result} onCheckAgain={state.retry} /> : null}
        tabs={tabs}
        questionExtra={graph(false)}
        record={saved?.riskLabel ? reviewStack : null}
      />
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanel />
  </React.StrictMode>,
);
