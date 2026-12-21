import React from 'react';
import { Bleed, Box, Button, Icon, Inline, SectionMessage, SectionMessageAction, Stack, Text, xcss } from '@forge/react';
import { Section } from './Section.jsx';

const card = xcss({
  width: '100%',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  borderRadius: 'radius.large',
  backgroundColor: 'elevation.surface',
  padding: 'space.200',
});
const full = xcss({ width: '100%' });
const fill = xcss({ flexGrow: 1, minWidth: '0px' });
const iconBox = xcss({ paddingBlockStart: 'space.025' });

/**
 * The shape of every action under a verdict: a short heading (with the state next to it), one plain sentence saying
 * what it does and why it matters, then the control and its result in the same place.
 * @param {{ title: string, hint?: any, aside?: any, level?: 'h2' | 'h3' | 'h4', testId?: string, children?: any }} props
 */
export function ActionCard({ title, hint, aside, level = 'h3', testId, children }) {
  return (
    <Box xcss={card} testId={testId}>
      <Section title={title} hint={hint} aside={aside} level={level}>
        <Stack space="space.150">{children}</Stack>
      </Section>
    </Box>
  );
}

/**
 * An icon on the first line of the text next to it. The label is empty when the text already says it.
 * @param {{ glyph: any, color?: any, label?: string }} props
 */
export function LineIcon({ glyph, color = 'color.icon.subtle', label = '' }) {
  return <Box xcss={iconBox}><Icon glyph={glyph} color={color} label={label} /></Box>;
}

/**
 * A row that starts with an icon: the icon, then content that takes the rest of the line.
 * @param {{ glyph: any, color?: any, label?: string, children?: any }} props
 */
export function IconRow({ glyph, color, label, children }) {
  return (
    <Inline space="space.100" alignBlock="start">
      <LineIcon glyph={glyph} color={color} label={label} />
      <Box xcss={fill}>{children}</Box>
    </Inline>
  );
}

/**
 * A quiet button under a list. Its text starts where the text above it starts.
 * @param {{ onClick: () => any, icon?: any, isDisabled?: boolean, children?: any }} props
 */
export function QuietButton({ onClick, icon, isDisabled, children }) {
  return (
    <Inline>
      <Bleed inline="space.150"><Button appearance="subtle" spacing="compact" iconBefore={icon} isDisabled={isDisabled} onClick={onClick}>{children}</Button></Bleed>
    </Inline>
  );
}

const TONES = {
  success: { glyph: /** @type {const} */ ('status-success'), color: /** @type {const} */ ('color.icon.success'), label: 'Done' },
  verified: { glyph: /** @type {const} */ ('status-verified'), color: /** @type {const} */ ('color.icon.success'), label: 'Verified' },
  warning: { glyph: /** @type {const} */ ('status-warning'), color: /** @type {const} */ ('color.icon.warning'), label: 'Warning' },
  error: { glyph: /** @type {const} */ ('status-error'), color: /** @type {const} */ ('color.icon.danger'), label: 'Problem' },
  information: { glyph: /** @type {const} */ ('status-information'), color: /** @type {const} */ ('color.icon.information'), label: 'Information' },
};

/**
 * What an action did, next to the control that caused it: one line with an icon, then what matters. Screen readers
 * announce it.
 * @param {{ title: any, tone?: keyof typeof TONES, testId?: string, children?: any }} props
 */
export function Outcome({ title, tone = 'success', testId, children }) {
  const { glyph, color, label } = TONES[tone];
  return (
    <Box xcss={full} role="status" testId={testId}>
      <IconRow glyph={glyph} color={color} label={label}>
        <Stack space="space.050">
          <Text weight="semibold">{title}</Text>
          {children}
        </Stack>
      </IconRow>
    </Box>
  );
}

/**
 * Why an action did not finish and what to do next.
 * @param {{ title: string, message?: any, retryLabel?: string, onRetry?: (() => any) | null, testId?: string }} props
 */
export function ActionError({ title, message, retryLabel = 'Try again', onRetry, testId }) {
  return (
    <SectionMessage appearance="error" title={title} testId={testId}
      actions={onRetry ? [<SectionMessageAction key="retry" onClick={onRetry}>{retryLabel}</SectionMessageAction>] : undefined}>
      <Text>{message}</Text>
    </SectionMessage>
  );
}
