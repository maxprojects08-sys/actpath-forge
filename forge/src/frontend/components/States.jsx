// What a panel or a page shows when there is no verdict to show: loading, an error, nothing to check. They share one
// quiet card. Its surface stays neutral, because in ActPath a coloured surface always means a risk level: a check that
// failed must not look like a prohibited system.
import React, { useEffect, useState } from 'react';
import { Box, Button, Heading, Icon, Inline, Spinner, Stack, Text, xcss } from '@forge/react';

const card = xcss({
  backgroundColor: 'elevation.surface.sunken',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.200',
});
const inset = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.150',
});
const fill = xcss({ flexGrow: 1, minWidth: '0px' });
const iconBox = xcss({ paddingBlockStart: 'space.025' });
const tile = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.100',
  width: '124px',
  flexGrow: 1,
});
const bar = (width, height) => xcss({ backgroundColor: 'color.background.neutral', borderRadius: 'radius.small', width, height });
const labelBar = bar('45%', '10px');
const valueBar = bar('70%', '16px');
const noteBar = bar('60%', '10px');

/** @type {Record<string, { glyph: any, color: any, label: string }>} */
const TONES = {
  error: { glyph: 'status-error', color: 'color.icon.danger', label: 'Problem' },
  warning: { glyph: 'status-warning', color: 'color.icon.warning', label: 'Warning' },
  information: { glyph: 'status-information', color: 'color.icon.information', label: 'Information' },
  success: { glyph: 'status-success', color: 'color.icon.success', label: 'Done' },
  permission: { glyph: 'lock', color: 'color.icon.subtle', label: 'No access' },
  empty: { glyph: 'edit', color: 'color.icon.subtle', label: '' },
};

/**
 * One state: what happened as a short title, what to do about it, and at most one main button. Screen readers announce
 * it. `isInset` is the smaller white version for inside a card.
 * @param {{ tone?: keyof typeof TONES, title: string, testId?: string, size?: 'small' | 'xsmall', isInset?: boolean, children?: any, actions?: any }} props
 */
export function StateCard({ tone = 'information', title, testId, isInset = false, size = isInset ? 'xsmall' : 'small', children, actions }) {
  const { glyph, color, label } = TONES[tone];
  return (
    <Box xcss={isInset ? inset : card} testId={testId} role="status">
      <Inline space="space.100" alignBlock="start">
        <Box xcss={iconBox}><Icon glyph={glyph} color={color} label={label} /></Box>
        <Box xcss={fill}>
          <Stack space="space.150">
            <Stack space="space.075">
              <Heading as={isInset ? 'h3' : 'h2'} size={size}>{title}</Heading>
              {children}
            </Stack>
            {actions ? <Inline space="space.100" rowSpace="space.100" shouldWrap>{actions}</Inline> : null}
          </Stack>
        </Box>
      </Inline>
    </Box>
  );
}

/** True once a wait has lasted this long. 0 means never. */
export function useSlow(afterMs) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!afterMs) return undefined;
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => clearTimeout(timer);
  }, [afterMs]);
  return slow;
}

/** Said when a wait gets long. A first check can wake the serverless API, and a silent wait looks like a hang. */
export const SLOW_NOTE = 'Still working. The ActPath service may be starting up, which can take up to 20 seconds the first time.';

/**
 * Loading: a labelled spinner (announced to screen readers), what ActPath is doing in plain words, and the outline of
 * the result, so the panel keeps its height when the answer arrives.
 * @param {{ label?: string, detail?: string, slowAfterMs?: number }} props
 */
export function LoadingState({ label = 'Checking against the EU AI Act…', detail, slowAfterMs = 6000 }) {
  // The slow note takes the place of the detail, so nothing below it moves.
  const note = useSlow(slowAfterMs) ? SLOW_NOTE : detail;
  return (
    <Box xcss={card} testId="actpath-loading">
      <Stack space="space.150">
        <Stack space="space.075">
          <Inline space="space.100" alignBlock="center">
            <Spinner size="medium" label={label} />
            <Heading as="h2" size="small">{label}</Heading>
          </Inline>
          {note ? <Text color="color.text.subtle">{note}</Text> : null}
        </Stack>
        <Inline space="space.100" rowSpace="space.100" shouldWrap>
          {[0, 1, 2, 3].map((index) => (
            <Box key={index} xcss={tile}>
              <Stack space="space.075"><Box xcss={labelBar} /><Box xcss={valueBar} /><Box xcss={noteBar} /></Stack>
            </Box>
          ))}
        </Inline>
      </Stack>
    </Box>
  );
}

/** Errors say what happened and what to do next, with a retry when retrying can help. */
/** @param {{ message: string, onRetry?: () => any, retryable?: boolean, title?: string, kind?: string }} props */
export function ErrorState({ message, onRetry, retryable = true, title = 'ActPath could not check this', kind }) {
  const permission = kind === 'permission';
  return (
    <StateCard tone={permission ? 'permission' : 'error'} title={title} testId={permission ? 'actpath-permission' : 'actpath-error'}
      actions={retryable && onRetry ? <Button iconBefore="retry" onClick={onRetry}>Try again</Button> : null}>
      <Text>{message}</Text>
    </StateCard>
  );
}

const thingOf = (kind) => (kind === 'issue' ? 'work item' : 'page');

/** Nothing to read: say what to write, with an example, instead of showing an error. */
/** @param {{ kind?: string, onRetry?: () => any }} props */
export function EmptyPageState({ kind = 'page', onRetry }) {
  const thing = thingOf(kind);
  return (
    <StateCard tone="empty" title={`This ${thing} has nothing to check yet`} testId="actpath-empty"
      actions={onRetry ? <Button appearance="primary" onClick={onRetry}>Check again</Button> : null}>
      <Text>{`Describe the AI system in the ${thing}: what it does, who uses it and on whom. Then check again.`}</Text>
      <Text size="small" color="color.text.subtle">For example: “We use a vendor’s AI to rank job applicants. A recruiter makes the final decision.”</Text>
    </StateCard>
  );
}

/** Classified, but no verdict: say so plainly and point to what would help. */
/** @param {{ onRetry?: () => any }} props */
export function NoVerdictState({ onRetry }) {
  return (
    <StateCard title="No AI Act verdict for this text" testId="actpath-no-verdict"
      actions={onRetry ? <Button onClick={onRetry}>Check again</Button> : null}>
      <Text>ActPath did not find an AI system it can classify. If this describes one, add what it does, who uses it and on whom. Then check again.</Text>
    </StateCard>
  );
}

/** The text does not sound like an AI system: say so instead of a verdict, and let the user check anyway. */
/** @param {{ kind?: string, message?: string, onCheckAnyway?: () => any }} props */
export function NotAiState({ kind = 'page', message, onCheckAnyway }) {
  return (
    <StateCard title="No AI system described" testId="actpath-not-ai"
      actions={onCheckAnyway ? <Button onClick={onCheckAnyway}>Check anyway</Button> : null}>
      <Text>{message || `This ${thingOf(kind)} does not seem to describe an AI system, so the AI Act has nothing to check here. If it does use AI, add what the AI does, who uses it and on whom, or check it as it is.`}</Text>
    </StateCard>
  );
}

/** Above a result: only a title was read, the text may not be in English, or it may not describe AI that is really in use. */
/** @param {{ notices?: string[] }} props */
export function Notices({ notices }) {
  const language = notices?.includes('non_english');
  const notReal = notices?.includes('not_real_use');
  const linked = notices?.includes('title_and_linked');
  const titleOnly = linked || notices?.includes('title_only');
  if (!language && !notReal && !titleOnly) return null;
  return (
    <Stack space="space.100">
      {titleOnly ? (
        <StateCard tone="information" size="xsmall" title={linked ? 'Only the title and linked work were read' : 'Only the title was read'} testId="actpath-notice-title-only">
          <Text size="small">There is no description yet. Add what the AI does, who uses it and on whom, then check again for a more reliable result.</Text>
        </StateCard>
      ) : null}
      {language ? (
        <StateCard tone="warning" size="xsmall" title="This text may not be in English" testId="actpath-notice-language">
          <Text size="small">ActPath reads English best. In other languages it can miss facts, so the result below may be incomplete. An English summary of the AI system gives a more reliable check.</Text>
        </StateCard>
      ) : null}
      {notReal ? (
        <StateCard tone="warning" size="xsmall" title="Check what this text says the AI really does" testId="actpath-notice-not-real-use">
          <Text size="small">The text says that something is not used, was removed or turned down, is only an idea, or it quotes someone else. ActPath can read a practice named in the text as if the system does it, so the result below may be stricter than the facts.</Text>
          <Text size="small">If the system does what the result says, keep it. If not, describe only what the system does today and check again.</Text>
        </StateCard>
      ) : null}
    </Stack>
  );
}

/**
 * Non-English text with nothing found that triggers a duty: ActPath may simply not have understood it. Ask for an
 * English summary instead of showing "Minimal risk" as if it were checked.
 * @param {{ kind?: string, onShowAnyway?: () => any, onRetry?: () => any }} props
 */
export function LanguageUnsureState({ kind = 'page', onShowAnyway, onRetry }) {
  const thing = thingOf(kind);
  return (
    <StateCard tone="warning" title="ActPath needs more information" testId="actpath-language-unsure" actions={onRetry || onShowAnyway ? (
      <>
        {onRetry ? <Button onClick={onRetry}>Check again</Button> : null}
        {onShowAnyway ? <Button appearance="subtle" onClick={onShowAnyway}>Show the low-risk result anyway</Button> : null}
      </>
    ) : null}>
      <Text>{`Add a short English description of the AI system to this ${thing}: what it does, who uses it and on whom. Then check again.`}</Text>
      <Text size="small" color="color.text.subtle">{`This ${thing} does not look like English. ActPath found nothing in it that triggers an AI Act duty, but that does not mean the system is low risk: it may have missed the facts that matter.`}</Text>
    </StateCard>
  );
}
