import React from 'react';
import { Heading, Inline, Stack, Text } from '@forge/react';

/**
 * A titled block of a panel or a page: a heading, one line saying what it is for, then the content. `aside` sits next
 * to the heading (a badge or a count).
 * @param {{ title: string, hint?: any, aside?: any, level?: 'h2' | 'h3' | 'h4', size?: 'small' | 'xsmall', testId?: string, children?: any }} props
 */
export function Section({ title, hint, aside, level = 'h3', size = 'xsmall', testId, children }) {
  return (
    <Stack space="space.100" testId={testId}>
      <Stack space="space.025">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Heading as={level} size={size}>{title}</Heading>
          {aside}
        </Inline>
        {hint ? <Text size="small" color="color.text.subtle">{hint}</Text> : null}
      </Stack>
      {children}
    </Stack>
  );
}
