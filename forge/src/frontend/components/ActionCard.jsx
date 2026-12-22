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
 * The children that draw something, also those inside a fragment, each with the key of its own place: when a line
 * appears above them the others keep their state and the keyboard focus.
 * @returns {{ key: string, child: any }[]}
 */
const each = (children, prefix = '') => React.Children.toArray(children).flatMap((item, i) => {
  const child = /** @type {any} */ (item);
  const key = `${prefix}${child.key ?? i}`;
  return child.type === React.Fragment ? each(child.props.children, key) : [{ key, child }];
});

/**
 * Texts under each other. The product page adds space above a text that is not the first child of its parent, so
 * every line gets its own box and the distance is the one asked for.
 * @param {{ space?: any, testId?: string, children?: any }} props
 */
export function Lines({ space = 'space.050', testId, children }) {
  return <Stack space={space} testId={testId}>{each(children).map(({ key, child }) => <Box key={key}>{child}</Box>)}</Stack>;
}

/**
 * Texts next to each other on one line of type, for the same reason each in its own element.
 * @param {{ space?: any, rowSpace?: any, spread?: 'space-between', alignBlock?: any, testId?: string, children?: any }} props
 */
export function Row({ space = 'space.100', rowSpace = 'space.025', spread, alignBlock = 'baseline', testId, children }) {
  return (
    <Inline space={space} rowSpace={rowSpace} spread={spread} alignBlock={alignBlock} shouldWrap testId={testId}>
      {each(children).map(({ key, child }) => <Inline key={key}>{child}</Inline>)}
    </Inline>
  );
}

/**
 * The shape of every action under a verdict: a short heading (with the state next to it), one plain sentence saying
 * what it does and why it matters, then the control and its result in the same place.
 * @param {{ title: string, hint?: any, aside?: any, level?: 'h2' | 'h3' | 'h4', testId?: string, children?: any }} props
 */
export function ActionCard({ title, hint, aside, level = 'h3', testId, children }) {
  return (
    <Box xcss={card} testId={testId}>
      <Section title={title} hint={hint} aside={aside ? <Inline>{aside}</Inline> : null} level={level}>
        <Lines space="space.150">{children}</Lines>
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
        <Lines>
          <Text weight="semibold">{title}</Text>
          {children}
        </Lines>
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
