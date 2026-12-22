import React, { useState } from 'react';
import { Box, Button, Inline, Spinner, Stack, Text } from '@forge/react';
import { VerdictHeader } from './VerdictHeader.jsx';
import { PanelTabs } from './PanelTabs.jsx';
import { DutyList } from './DutyList.jsx';
import { WhyTab } from './WhyTab.jsx';
import { UnderstoodList } from './UnderstoodList.jsx';
import { QuestionCard } from './QuestionCard.jsx';
import { MISSING_USE, MissingUse } from './MissingUse.jsx';
import { SavedLine } from './SavedLine.jsx';
import { ProvenanceFooter } from './ProvenanceFooter.jsx';
import { Fold } from './Toggle.jsx';
import { EmptyPageState, ErrorState, LanguageUnsureState, LoadingState, NoVerdictState, NotAiState, Notices } from './States.jsx';
import { answeredSummary, displayLabel, GRAPH_CONTEXT_HEADING, isProhibited, savedResult } from './model.js';
import { hasOwnSectorLaw } from '../../legal/penalties.js';

/** The answers the user gave, with a way to undo them. */
/** @param {{ answers: any, onStartOver?: () => any, isBusy?: boolean }} props */
function AnsweredBar({ answers, onStartOver, isBusy }) {
  const lines = answeredSummary(answers);
  if (!lines.length) return null;
  return (
    <Inline space="space.050" alignBlock="center" shouldWrap testId="actpath-answers">
      <Text as="span" size="small" color="color.text.subtle">{`You told us: ${lines.join(' · ')}`}</Text>
      <Button appearance="subtle" spacing="compact" isDisabled={isBusy} onClick={onStartOver}>Change answers</Button>
    </Inline>
  );
}

/**
 * The saved verdict, shown at once: while the text as it is now is being read, or when that fails (`children`). Only
 * the record is shown, with the date it was saved.
 * @param {{ saved: any, review?: string | null, thing: string, children?: any }} props
 */
function SavedVerdict({ saved, review, thing, children }) {
  return (
    <Stack space="space.300">
      <VerdictHeader result={savedResult(saved)} saved={saved} review={review} thing={thing} today={new Date().toISOString().slice(0, 10)} />
      {children ?? (
        <Inline space="space.100" alignBlock="center" testId="actpath-loading">
          <Spinner size="small" label="Checking" />
          <Text as="span" color="color.text.subtle">{`Checking the ${thing} as it is now. This can take a few seconds.`}</Text>
        </Inline>
      )}
      <ProvenanceFooter />
    </Stack>
  );
}

/** What the duty list says around the duties, which depends on the verdict and on whether the panel offers the plan. */
function dutyWords(result, hasPlan) {
  const label = String(result.verdict?.label ?? '').toUpperCase();
  return {
    hint: isProhibited(label) ? 'Article 5 comes first. These duties from other articles apply as well.' : undefined,
    empty: label === 'OUT OF SCOPE' ? 'No duties for this use as described. Check again if the use changes.'
      : hasOwnSectorLaw(result.verdict?.plain_label) ? 'The AI Act lists no duties for this product. Check the approval rules of its own sector.' : undefined,
    rest: hasPlan ? `“Plan the duties as sub-tasks” lists all ${result.duty_count}.` : undefined,
    calm: label === 'MINIMAL' || label === 'NOT HIGH-RISK',
  };
}

/**
 * A classified result: the verdict's header, one row of actions, the panel's extra features, the tabs and a quiet
 * footer. What to do about the verdict stays next to it, however much the features show. `extraActions` are the panel's
 * own buttons (the first one is the primary action), `features` draws the extra features (features/) from the result
 * and the text that was read, `todo` follows the duties in the first tab, and `tabs` are the panel's own tabs after
 * "To do" and "Why". `guide` is help for a first visit: it comes after the verdict, never above it. `onAdd` takes a use
 * that the text leaves out.
 * @param {{ result: any, answers?: any, evidence?: any, history?: any[], graph?: any, description?: string, saved?: any, review?: string | null,
 *   kind?: 'page' | 'issue', onStartOver?: () => any, onRecheck?: () => any, onAdd?: (option: any) => any, extraActions?: any,
 *   features?: (shown: { result: any, evidence: any }) => any, guide?: any, todo?: any,
 *   tabs?: { id: string, label: string, content: any, count?: number, waiting?: boolean, lazy?: boolean }[], tab?: number, onTab?: (index: number) => void, isBusy?: boolean }} props
 */
export function ClassifiedResult({ result, answers, evidence, history, graph, description, saved, review, kind = 'page', onStartOver, onRecheck, onAdd, extraActions, features, guide, todo, tabs = [], tab, onTab, isBusy }) {
  const thing = kind === 'issue' ? 'work item' : 'page';
  const all = [
    { id: 'todo', label: 'To do', content: (
      <Stack space="space.300">
        <DutyList duties={result.duties} dutyCount={result.duty_count} webAppUrl={result.web_app_url} role={result.system?.role} nextDeadline={result.next_deadline} {...dutyWords(result, kind === 'issue' && Boolean(extraActions))} />
        {todo ? <Box>{todo}</Box> : null}
      </Stack>
    ) },
    { id: 'why', label: 'Why', content: <WhyTab result={result} answers={answers} evidence={evidence} history={history} graph={graph} description={description} /> },
    ...tabs,
  ];
  // The gate asks people to review "in the panel": one click in the header brings them to it. The tabs choose by
  // themselves which one is open, so they start again at the review.
  const [jumps, setJumps] = useState(0);
  const at = all.findIndex(({ id }) => id === 'review');
  const openReview = at < 0 ? null : () => { onTab?.(at); setJumps(jumps + 1); };
  return (
    <Stack space="space.300">
      <VerdictHeader result={result} evidence={evidence} saved={saved} review={review} onReview={openReview} thing={thing}>
        <AnsweredBar answers={answers} onStartOver={onStartOver} isBusy={isBusy} />
      </VerdictHeader>
      <Inline space="space.100" rowSpace="space.100" alignBlock="center" shouldWrap testId="actpath-actions">
        {extraActions}
        {onRecheck ? <Button appearance="subtle" iconBefore="refresh" isDisabled={isBusy} onClick={onRecheck}>{isBusy ? 'Checking again…' : 'Check again'}</Button> : null}
      </Inline>
      {onAdd && displayLabel(result.verdict?.label) === 'MINIMAL' ? <MissingUse onAdd={onAdd} isBusy={isBusy} /> : null}
      {guide}
      {features?.({ result, evidence })}
      <PanelTabs key={jumps} tabs={all} selected={tab} onSelect={onTab} />
      <ProvenanceFooter provenance={result.provenance} disclaimer={result.disclaimer} webAppUrl={result.web_app_url} />
    </Stack>
  );
}

/**
 * Renders whichever state the classification is in. Both panels use this, so Jira and Confluence look identical.
 * `kind` is 'page' or 'issue' and only changes wording. `saved` and `review` go to the verdict's header, `todo` and
 * `tabs` to its tabs, `questionExtra` to what was read so far under an open question, and `guide` goes under the
 * verdict, the question or the problem. `record` is what a saved result keeps within reach (its review and its log)
 * while there is no verdict and so there are no tabs.
 * @param {{ state: any, kind?: 'page' | 'issue', extraActions?: any, features?: (shown: { result: any, evidence: any }) => any,
 *   loadingDetail?: string, saved?: any, review?: string | null, guide?: any, todo?: any, tabs?: any[], questionExtra?: any, record?: any }} props
 */
export function ClassificationView({ state, kind = 'page', extraActions, features, loadingDetail, saved, review, guide, todo, tabs, questionExtra, record }) {
  const { view, answers, retry, checkAnyway, loading } = state;
  const description = state.response?.request?.description;
  const hasLinkedWork = Number(state.response?.graph?.used) > 0;
  const delimiter = `\n\n${GRAPH_CONTEXT_HEADING}\n`;
  const split = hasLinkedWork ? description?.lastIndexOf(delimiter) ?? -1 : -1;
  const evidence = split >= 0
    ? { text: description.slice(0, split), linkedText: description.slice(split + delimiter.length), hasLinkedWork }
    : { text: hasLinkedWork ? undefined : description, hasLinkedWork };
  const thing = kind === 'issue' ? 'work item' : 'page';
  const [showLowAnyway, setShowLowAnyway] = useState(false);
  // The open tab, so that "Check again" comes back to it.
  const [tab, setTab] = useState(0);
  // The questions and the chosen options exactly as shown, for the "Why" tab. Only the option's facts go to Forge.
  const [history, setHistory] = useState([]);
  const answer = (option, { id, question } = view.result.question) => {
    setHistory((previous) => [...previous.filter((item) => item.id !== id), { id, question, option }]);
    return state.answer(option);
  };
  const startOver = () => { setHistory([]); return state.startOver(); };
  const current = history.filter(({ option }) => Object.entries(option.facts ?? {}).every(([key, value]) =>
    JSON.stringify(answers[key]) === JSON.stringify(value)));

  // This state explains the language itself, so the notice about it would say the same twice.
  const askingForEnglish = view.kind === 'language-unsure' && !showLowAnyway;
  const body = renderView();
  const notices = view.notices?.length && !askingForEnglish ? <Notices notices={view.notices} /> : null;
  // These show the saved result themselves; next to anything else (a question, an empty text) one line says it.
  const line = ['idle', 'loading', 'result', 'error', 'permission'].includes(view.kind) || !saved?.riskLabel ? null : <SavedLine saved={saved} thing={thing} />;
  // A result places the guide itself; a question or a problem comes before it, and nothing distracts from a running check.
  const showsResult = view.kind === 'result' || (view.kind === 'language-unsure' && !askingForEnglish);
  const isQuiet = showsResult || view.kind === 'loading' || view.kind === 'idle';
  const below = isQuiet ? null : guide;
  const kept = isQuiet ? null : record;
  return notices || line || below || kept ? <Stack space="space.200">{line}{notices}{body}{below}{kept}</Stack> : body;

  function renderView() {
  switch (view.kind) {
    case 'idle':
    case 'loading':
      if (saved?.riskLabel) return <SavedVerdict saved={saved} review={review} thing={thing} />;
      return <LoadingState detail={loadingDetail ?? `Reading this ${thing} and finding the articles that apply. The first check can take a few seconds.`} />;
    case 'empty':
      return <EmptyPageState kind={kind} onRetry={retry} />;
    case 'not-ai':
      return <NotAiState kind={kind} message={view.message} onCheckAnyway={checkAnyway} />;
    case 'error':
    case 'permission': {
      const problem = <ErrorState title={view.title} message={view.message} retryable={view.retryable} onRetry={retry} kind={view.kind} />;
      return saved?.riskLabel ? <SavedVerdict saved={saved} review={review} thing={thing}>{problem}</SavedVerdict> : problem;
    }
    case 'question':
      return (
        <Stack space="space.250">
          <QuestionCard question={view.result.question} onAnswer={(option) => answer(option)} isBusy={loading} />
          <AnsweredBar answers={answers} onStartOver={startOver} isBusy={loading} />
          <Fold show="Show what ActPath read so far" hide="Hide what ActPath read so far">
            <UnderstoodList system={view.result.system} evidence={evidence} answers={answers} showPhrases />
            {questionExtra}
          </Fold>
          <ProvenanceFooter disclaimer={view.result.disclaimer} webAppUrl={view.result.web_app_url} />
        </Stack>
      );
    case 'no-verdict':
      return <NoVerdictState onRetry={retry} />;
    case 'language-unsure':
      if (askingForEnglish) {
        const next = { onRetry: retry, onShowAnyway: () => setShowLowAnyway(true) };
        return <LanguageUnsureState kind={kind} {...next} />;
      }
      // falls through: the user asked to see the result anyway
    case 'result':
      return (
        <ClassifiedResult
          result={view.result}
          answers={answers}
          evidence={evidence}
          history={current}
          graph={state.response?.graph}
          description={description}
          saved={saved}
          review={review}
          kind={kind}
          onStartOver={startOver}
          onRecheck={retry}
          onAdd={(option) => answer(option, MISSING_USE)}
          extraActions={extraActions}
          features={features}
          guide={guide}
          todo={todo}
          tabs={tabs}
          tab={tab}
          onTab={setTab}
          isBusy={loading}
        />
      );
    default:
      return <ErrorState message="ActPath could not show this result. Check again." onRetry={retry} />;
  }
  }
}
