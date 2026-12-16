import React, { useEffect, useState } from 'react';
import { Box, Button, EmptyState, Inline, SectionMessage, SectionMessageAction, Spinner, Stack, Text, xcss } from '@forge/react';

const bar = (width) => xcss({ backgroundColor: 'color.background.neutral', borderRadius: 'radius.small', height: '12px', width });
const placeholders = [bar('120px'), bar('80%'), bar('60%'), bar('70%')];

/**
 * Loading: a labelled spinner (announced to screen readers) plus placeholder bars, so the panel does not jump.
 * @param {{ label?: string, detail?: string, slowAfterMs?: number }} props
 */
export function LoadingState({ label = 'Checking against the EU AI Act…', detail, slowAfterMs = 6000 }) {
  // A first check can wake the serverless API; after a few seconds say so, so the wait does not look like a hang.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!slowAfterMs) return undefined;
    const timer = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(timer);
  }, [slowAfterMs]);
  return (
    <Stack space="space.200" testId="actpath-loading">
      <Inline space="space.100" alignBlock="center">
        <Spinner size="medium" label={label} />
        <Text>{label}</Text>
      </Inline>
      {detail ? <Text color="color.text.subtle">{detail}</Text> : null}
      {slow ? <Text color="color.text.subtle">Still working. The ActPath service may be starting up, which can take up to 20 seconds the first time.</Text> : null}
      <Stack space="space.100">
        {placeholders.map((style, index) => <Box key={index} xcss={style} />)}
      </Stack>
    </Stack>
  );
}

/** Errors say what happened and what to do next, with a retry when retrying can help. */
/** @param {{ message: string, onRetry?: () => any, retryable?: boolean, title?: string, kind?: string }} props */
export function ErrorState({ message, onRetry, retryable = true, title = 'ActPath could not check this', kind }) {
  const actions = retryable && onRetry ? [<SectionMessageAction key="retry" onClick={onRetry}>Try again</SectionMessageAction>] : undefined;
  const permission = kind === 'permission';
  return (
    <SectionMessage appearance={permission ? 'warning' : 'error'} title={title} actions={actions} testId={permission ? 'actpath-permission' : 'actpath-error'}>
      <Text>{message}</Text>
    </SectionMessage>
  );
}

/** Nothing to read: guide the user to the fix instead of showing an error. */
/** @param {{ kind?: string, onRetry?: () => any }} props */
export function EmptyPageState({ kind = 'page', onRetry }) {
  const thing = kind === 'issue' ? 'work item' : 'page';
  return (
    <EmptyState
      header={`This ${thing} has nothing to check yet`}
      description={`Describe the AI system in the ${thing}: what it does, who uses it and on whom. Then check again.`}
      primaryAction={onRetry ? <Button appearance="primary" onClick={onRetry}>Check again</Button> : undefined}
      testId="actpath-empty"
    />
  );
}

/** Classified, but no verdict: say so plainly and point to what would help. */
/** @param {{ onRetry?: () => any }} props */
export function NoVerdictState({ onRetry }) {
  return (
    <SectionMessage appearance="information" title="No AI Act verdict for this text" testId="actpath-no-verdict">
      <Stack space="space.100">
        <Text>ActPath did not find an AI system it can classify. If this describes one, add what it does, who uses it and on whom.</Text>
        {onRetry ? <Box><Button onClick={onRetry}>Check again</Button></Box> : null}
      </Stack>
    </SectionMessage>
  );
}

/** The text does not sound like an AI system: say so instead of a verdict, and let the user check anyway. */
/** @param {{ kind?: string, message?: string, onCheckAnyway?: () => any }} props */
export function NotAiState({ kind = 'page', message, onCheckAnyway }) {
  const thing = kind === 'issue' ? 'work item' : 'page';
  return (
    <SectionMessage appearance="information" title="No AI system described" testId="actpath-not-ai">
      <Stack space="space.100">
        <Text>{message || `This ${thing} does not seem to describe an AI system, so the AI Act has nothing to check here.`}</Text>
        {message ? null : <Text color="color.text.subtle">If it does use AI, add what the AI does, who uses it and on whom, or check it as it is.</Text>}
        {onCheckAnyway ? <Box><Button onClick={onCheckAnyway}>Check anyway</Button></Box> : null}
      </Stack>
    </SectionMessage>
  );
}

/** Banners above a result: the text may not be in English, or it may not describe AI that is really in use. */
/** @param {{ notices?: string[] }} props */
export function Notices({ notices }) {
  const language = notices?.includes('non_english');
  const notReal = notices?.includes('not_real_use');
  if (!language && !notReal) return null;
  return (
    <Stack space="space.100">
      {language ? (
        <SectionMessage appearance="warning" title="This text may not be in English" testId="actpath-notice-language">
          <Text>ActPath reads English best. In other languages it can miss facts, so the result below may be incomplete. An English summary of the AI system gives a more reliable check.</Text>
        </SectionMessage>
      ) : null}
      {notReal ? (
        <SectionMessage appearance="warning" title="Check what this text says the AI really does" testId="actpath-notice-not-real-use">
          <Text>This text says that something is not used, was removed or turned down, is only an idea, or it quotes someone else (the law, a customer, a vendor). ActPath can read a practice named in the text as if the system does it, so the result below may be stricter than the facts.</Text>
          <Text>If the system does what the result says, keep it. If not, describe only what the system does today and check again.</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
}

/**
 * Non-English text with nothing found that triggers a duty: ActPath may simply not have understood it. Ask for an
 * English summary instead of showing "Minimal risk" as if it were checked.
 * @param {{ kind?: string, onShowAnyway?: () => any }} props
 */
export function LanguageUnsureState({ kind = 'page', onShowAnyway }) {
  const thing = kind === 'issue' ? 'work item' : 'page';
  return (
    <SectionMessage appearance="warning" title="ActPath needs more information" testId="actpath-language-unsure">
      <Stack space="space.100">
        <Text>{`ActPath found nothing that triggers an AI Act duty, but this ${thing} does not look like English. That does not mean the system is low risk: ActPath reads English, so it may have missed the facts that matter.`}</Text>
        <Text>Add a short English description of the AI system: what it does, who uses it and on whom. Then check again.</Text>
        {onShowAnyway ? <Box><Button onClick={onShowAnyway}>Show the low-risk result anyway</Button></Box> : null}
      </Stack>
    </SectionMessage>
  );
}
