// "Add all N to the register": asks first, says what will be written, and tells afterwards what was added and what not.
import React, { useState } from 'react';
import { Button, Inline, SectionMessage, SectionMessageAction, Stack, Text } from '@forge/react';
import { plural } from '../components/model.js';

/** What was added to the register, and why the rest was not. @param {{ summary: any }} props */
function Added({ summary }) {
  return (
    <SectionMessage appearance={summary.lines.length ? 'warning' : 'success'} title={summary.title}>
      <Stack space="space.050">
        {summary.lines.map((line) => <Text key={line}>{line}</Text>)}
        {summary.complete ? <Text>Each work item added now carries the verdict, a label and a comment with the articles.</Text> : null}
      </Stack>
    </SectionMessage>
  );
}

/**
 * @param {{ ready: string[], unanswered: number, adding: { keys: string[], done: number } | null, added: any, onAdd: (keys: string[]) => void }} props
 * `ready` are the keys that can be added now, `unanswered` how many findings need an answer first.
 */
export function XrayAdd({ ready, unanswered, adding, added, onAdd }) {
  const [confirming, setConfirming] = useState(false);
  const several = adding && adding.keys.length > 1;
  return (
    <>
      {added ? <Added summary={added} /> : null}
      {confirming ? (
        <SectionMessage title={`Add ${plural(ready.length, 'work item')} to the register?`} actions={[
          <SectionMessageAction key="add" onClick={() => { setConfirming(false); onAdd(ready); }}>{`Add ${ready.length} now`}</SectionMessageAction>,
          <SectionMessageAction key="cancel" onClick={() => setConfirming(false)}>Cancel</SectionMessageAction>,
        ]}>
          <Text>ActPath checks each one again, now with its linked work, and then writes to it as you: the result, a label such as aiact-high-risk, and a comment with the duties and articles.</Text>
        </SectionMessage>
      ) : null}
      {several || (ready.length > 1 && !confirming) ? (
        <Inline space="space.150" rowSpace="space.075" alignBlock="center" shouldWrap>
          <Button appearance="primary" isDisabled={Boolean(adding)} onClick={() => setConfirming(true)}>
            {several ? `Adding to the register: ${adding.done} of ${adding.keys.length}` : `Add all ${ready.length} to the register`}
          </Button>
          {unanswered && !several ? <Text size="small" color="color.text.subtle">{`${unanswered} more ${unanswered === 1 ? 'needs' : 'need'} one answer from you first.`}</Text> : null}
        </Inline>
      ) : null}
    </>
  );
}
