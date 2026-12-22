import React from 'react';
import { Inline, Link, LoadingButton, Stack, Text } from '@forge/react';
import { ActionCard, ActionError, IconRow, Outcome } from './ActionCard.jsx';
import { useAction } from './useAction.js';

/**
 * One document ActPath can draft as a page under the open one: what it is, for whom and from which article, one button,
 * and then the link to the draft first.
 * @param {{ title: string, hint: string, article: { label: string, url: string }, button: string, subject: any,
 *   create: () => Promise<any>, done: (reply: any) => { title: string, children?: any }, errorTitle: string,
 *   failed: string, interrupted: string, onCreated?: () => any, testId: string }} props
 */
export function DocumentCard({ title, hint, article, button, subject, create, done, errorTitle, failed, interrupted, onCreated, testId }) {
  const creating = useAction(subject);
  const run = async () => {
    const reply = await creating.run(create, { failed, interrupted });
    if (reply) onCreated?.();
  };
  const outcome = creating.kind === 'done' ? done(creating.reply) : null;
  return (
    <ActionCard title={title} hint={hint} testId={testId} aside={<Text size="small"><Link href={article.url} openNewTab>{article.label}</Link></Text>}>
      {outcome ? (
        <Outcome title={outcome.title} testId={`${testId}-done`}>
          <IconRow glyph="page"><Text weight="medium"><Link href={creating.reply.url} openNewTab>{creating.reply.title}</Link></Text></IconRow>
          {outcome.children}
          <Text size="small" color="color.text.subtle">If you create it again on another visit, ActPath updates this page. The page history keeps the earlier version.</Text>
        </Outcome>
      ) : (
        <Stack space="space.150">
          <Inline><LoadingButton isLoading={creating.kind === 'busy'} onClick={run}>{button}</LoadingButton></Inline>
          {creating.kind === 'error' ? <ActionError title={errorTitle} message={creating.message} testId={`${testId}-error`} /> : null}
        </Stack>
      )}
    </ActionCard>
  );
}
