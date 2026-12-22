import React, { useState } from 'react';
import { Article63 } from './Article63.jsx';
import { ProductRoute } from './ProductRoute.jsx';
import { Box, Button, Inline, Link, SectionMessage, Stack, Text, xcss } from '@forge/react';
import { RiskBadge } from './RiskBadge.jsx';
import { DutyList } from './DutyList.jsx';
import { Citations } from './Citations.jsx';
import { UnderstoodList } from './UnderstoodList.jsx';
import { QuestionCard } from './QuestionCard.jsx';
import { ProvenanceFooter } from './ProvenanceFooter.jsx';
import { EmptyPageState, ErrorState, LanguageUnsureState, LoadingState, NoVerdictState, NotAiState, Notices } from './States.jsx';
import { answeredSummary, deadlineSentence, GRAPH_CONTEXT_HEADING, isProhibited } from './model.js';
import { penaltyFor } from '../../legal/penalties.js';

const deadlineStyle = xcss({
  backgroundColor: 'color.background.warning',
  borderRadius: 'radius.medium',
  padding: 'space.100',
});

const divider = xcss({
  borderTopWidth: 'border.width',
  borderTopStyle: 'solid',
  borderTopColor: 'color.border',
  paddingTop: 'space.150',
});

/** The Article 5 banner text. When the verdict itself is hedged ("potentially", "possibly"), so is the banner. */
function prohibitionNotice(verdict) {
  const hedged = /POSSIBLY/.test(String(verdict?.label ?? '').toUpperCase()) || /potential|possibl|may /i.test(String(verdict?.plain_label ?? ''));
  return hedged
    ? 'Article 5 of the AI Act prohibits practices like this, with narrow exceptions. Do not use the system until a lawyer has checked whether an exception applies.'
    : 'Article 5 of the AI Act prohibits this practice. Stop or redesign the system before anyone uses it, and get legal advice.';
}

/** The answers the user gave, with a way to undo them. */
/** @param {{ answers: any, onStartOver?: () => any, isBusy?: boolean }} props */
function AnsweredBar({ answers, onStartOver, isBusy }) {
  const lines = answeredSummary(answers);
  if (!lines.length) return null;
  return (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Text size="small" color="color.text.subtle">{`You told us: ${lines.join(' · ')}`}</Text>
      <Button appearance="subtle" spacing="compact" isDisabled={isBusy} onClick={onStartOver}>Change answers</Button>
    </Inline>
  );
}

/**
 * A classified result: verdict, next date, duties by date, sources, what was read, and provenance.
 * `features` draws the panel's extra features (features/) right under the verdict; it gets the result and the text
 * that was read. `guide` is help for first-time users: it goes under the verdict and its actions, never above them.
 * @param {{ result: any, answers?: any, evidence?: any, onStartOver?: () => any, onRecheck?: () => any, extraActions?: any,
 *   features?: (shown: { result: any, evidence: any }) => any, guide?: any, isBusy?: boolean }} props
 */
export function ClassifiedResult({ result, answers, evidence, onStartOver, onRecheck, extraActions, features, guide, isBusy }) {
  const deadline = deadlineSentence(result.next_deadline);
  const penalty = result.penalty ?? penaltyFor(result.verdict);
  return (
    <Stack space="space.250">
      <RiskBadge verdict={result.verdict} />
      {penalty ? <Text size="small" color="color.text.subtle">{penalty.text}{' '}<Link href={penalty.url} openNewTab>{penalty.article}</Link></Text> : null}
      {isProhibited(result.verdict?.label) ? (
        <SectionMessage appearance="error" title="Stop before anyone uses this in the EU" testId="actpath-prohibited">
          <Text>{prohibitionNotice(result.verdict)}</Text>
        </SectionMessage>
      ) : null}
      {features?.({ result, evidence })}
      {deadline ? (
        <Box xcss={deadlineStyle}>
          <Text>{`Next date: ${deadline}`}</Text>
        </Box>
      ) : null}
      <AnsweredBar answers={answers} onStartOver={onStartOver} isBusy={isBusy} />
      <Inline space="space.100" shouldWrap>
        {extraActions}
        {onRecheck ? <Button appearance="subtle" iconBefore="refresh" isDisabled={isBusy} onClick={onRecheck}>Check again</Button> : null}
      </Inline>
      {guide}
      <DutyList duties={result.duties} dutyCount={result.duty_count} webAppUrl={result.web_app_url} role={result.system?.role} />
      {result.market_surveillance_authority ? (
        <SectionMessage appearance="information" title="Market surveillance authority">
          <Stack space="space.050">
            <Text>{result.market_surveillance_authority.summary}{' '}
              <Link href={result.market_surveillance_authority.eurlex_url} openNewTab>{result.market_surveillance_authority.article}</Link>
            </Text>
            <Text size="small" color="color.text.subtle">{result.market_surveillance_authority.quote}</Text>
            {result.market_surveillance_authority.exception_quote ? (
              <Text size="small" color="color.text.subtle">{result.market_surveillance_authority.exception_quote}{' '}
                <Link href={result.market_surveillance_authority.exception_url} openNewTab>{result.market_surveillance_authority.exception_article}</Link>
              </Text>
            ) : null}
          </Stack>
        </SectionMessage>
      ) : null}
      <ProductRoute route={result.product_route} />
      <Article63 guide={result.article_6_3} />
      <Citations result={result} />
      <Box xcss={divider}>
        <UnderstoodList system={result.system} evidence={evidence} answers={answers} collapsible />
      </Box>
      <Box xcss={divider}>
      <ProvenanceFooter provenance={result.provenance} disclaimer={result.disclaimer} webAppUrl={result.web_app_url} />
      </Box>
    </Stack>
  );
}

/**
 * Renders whichever state the classification is in. Both panels use this, so Jira and Confluence look identical.
 * `kind` is 'page' or 'issue' and only changes wording.
 * @param {{ state: any, kind?: 'page' | 'issue', extraActions?: any, features?: (shown: { result: any, evidence: any }) => any,
 *   guide?: any, loadingDetail?: string }} props
 */
export function ClassificationView({ state, kind = 'page', extraActions, features, guide, loadingDetail }) {
  const { view, answers, answer, retry, startOver, checkAnyway, loading } = state;
  const description = state.response?.request?.description;
  const hasLinkedWork = Number(state.response?.graph?.used) > 0;
  const delimiter = `\n\n${GRAPH_CONTEXT_HEADING}\n`;
  const split = hasLinkedWork ? description?.lastIndexOf(delimiter) ?? -1 : -1;
  const evidence = split >= 0
    ? { text: description.slice(0, split), linkedText: description.slice(split + delimiter.length), hasLinkedWork }
    : { text: hasLinkedWork ? undefined : description, hasLinkedWork };
  const [showLowAnyway, setShowLowAnyway] = useState(false);
  const body = renderView();
  const notices = view.notices?.length ? <Notices notices={view.notices} /> : null;
  // A result places the guide itself; a question or a problem comes before it, and nothing distracts from a running check.
  const showsResult = view.kind === 'result' || (view.kind === 'language-unsure' && showLowAnyway);
  const below = showsResult || view.kind === 'loading' || view.kind === 'idle' ? null : guide;
  return notices || below ? <Stack space="space.200">{notices}{body}{below}</Stack> : body;

  function renderView() {
  switch (view.kind) {
    case 'idle':
    case 'loading':
      return <LoadingState detail={loadingDetail ?? `Reading this ${kind === 'issue' ? 'work item' : 'page'} and checking it against the legal graph. The first check can take a few seconds.`} />;
    case 'empty':
      return <EmptyPageState kind={kind} onRetry={retry} />;
    case 'not-ai':
      return <NotAiState kind={kind} message={view.message} onCheckAnyway={checkAnyway} />;
    case 'error':
    case 'permission':
      return <ErrorState title={view.title} message={view.message} retryable={view.retryable} onRetry={retry} kind={view.kind} />;
    case 'question':
      return (
        <Stack space="space.250">
          <QuestionCard question={view.result.question} onAnswer={answer} isBusy={loading} />
          <AnsweredBar answers={answers} onStartOver={startOver} isBusy={loading} />
          <UnderstoodList system={view.result.system} evidence={evidence} answers={answers} />
          <ProvenanceFooter disclaimer={view.result.disclaimer} webAppUrl={view.result.web_app_url} />
        </Stack>
      );
    case 'no-verdict':
      return <NoVerdictState onRetry={retry} />;
    case 'language-unsure':
      if (!showLowAnyway) return <LanguageUnsureState kind={kind} onShowAnyway={() => setShowLowAnyway(true)} />;
      // falls through: the user asked to see the result anyway
    case 'result':
      return (
        <ClassifiedResult
          result={view.result}
          answers={answers}
          evidence={evidence}
          onStartOver={startOver}
          onRecheck={retry}
          extraActions={extraActions}
          features={features}
          guide={guide}
          isBusy={loading}
        />
      );
    default:
      return <ErrorState message="ActPath could not show this result. Check again." onRetry={retry} />;
  }
  }
}
