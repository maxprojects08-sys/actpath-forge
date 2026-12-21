// One version you can ship: what changes in the wording, the verdict and the duties, and what it costs.
import React, { useEffect, useRef, useState } from 'react';
import { Box, Button, ButtonGroup, Heading, Inline, Link, LoadingButton, SectionMessage, Stack, Strong, Text } from '@forge/react';
import { bridgeErrorResponse, eurlexUrlFor, plural, surfaceError } from '../components/model.js';
import { verdictLine } from './lines.js';

/** The Commission documents behind the examples (landing pages, checked 21 December 2026). Neither is binding. */
const GUIDELINES = {
  annex_iii: { name: 'Commission draft guidelines on high-risk AI, 19 May 2026', url: 'https://digital-strategy.ec.europa.eu/en/library/draft-commission-guidelines-classification-high-risk-ai-systems' },
  prohibited: { name: 'Commission guidelines on prohibited AI practices', url: 'https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-prohibited-artificial-intelligence-ai-practices-defined-ai-act' },
};
const SHORT_REST = 160;

/** @param {{ line: any, children?: any }} props a verdict as a coloured label; its words carry the meaning */
export const ShipVerdict = ({ line, children }) => (
  <Box xcss={{ backgroundColor: line.colors.bold, borderRadius: 'radius.small', paddingInline: 'space.100', paddingBlock: 'space.025' }}>
    <Text weight="bold" size="small" color={line.colors.onBold}>{children ?? line.short}</Text>
  </Box>
);

const Fact = ({ label, children }) => (
  <Stack space="space.025">
    <Text size="small" weight="bold" color="color.text.subtle">{label}</Text>
    {children}
  </Stack>
);

/**
 * @param {{ before: any, version: any, startsOpen?: boolean, chosen?: boolean, onChoose: () => void, onAdd?: (() => Promise<any>) | null }} props
 */
export function ShipCard({ before, version, startsOpen = false, chosen = false, onChoose, onAdd = null }) {
  const [open, setOpen] = useState(startsOpen);
  const was = verdictLine(before);
  const now = verdictLine(version.result);
  const { duties } = version;
  // A banned design has no duties that would make it shippable, so its count says nothing about the way ahead.
  const count = was.rank === 0 ? `${plural(duties.after, 'duty', 'duties')} left.` : `${plural(duties.before, 'duty', 'duties')}, now ${duties.after}.`;
  return (
    <Box testId={`actpath-ship-${version.id}`} xcss={{
      borderStyle: 'solid', borderWidth: 'border.width.selected', borderColor: chosen ? 'color.border.selected' : 'color.border',
      borderRadius: 'radius.medium', padding: 'space.200',
    }}>
      <Stack space="space.150">
        <Stack space="space.100">
          <Heading as="h4" size="xsmall">{version.title}</Heading>
          <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
            <ShipVerdict line={was} />
            <Text size="small">becomes</Text>
            <ShipVerdict line={now} />
          </Inline>
          <Text>{`${now.ship}. ${count}`}</Text>
          {version.givesUp ? <Text><Strong>Trade-off: </Strong>{version.givesUp}</Text> : null}
        </Stack>
        {open ? <Details {...{ version, now }} role={before.system?.role} /> : null}
        <Inline space="space.100" rowSpace="space.100" alignBlock="center" shouldWrap>
          <ButtonGroup label={version.title}>
            <Button isSelected={chosen} onClick={onChoose}>{chosen ? 'Put this version back' : 'Choose this version'}</Button>
            <Button appearance="subtle" onClick={() => setOpen(!open)}>{open ? 'Hide the new wording' : 'Show the new wording'}</Button>
          </ButtonGroup>
        </Inline>
        {chosen ? <Text size="small" color="color.text.selected">Chosen. The map above shows its route.</Text> : null}
        {open && onAdd ? <AddVersion onAdd={onAdd} /> : null}
      </Stack>
    </Box>
  );
}

function Details({ version, now, role }) {
  const { duties, law, example } = version;
  return (
    <Stack space="space.150">
      <Wording version={version} />
      {version.because ? <Fact label="Why it helps"><Text>{version.because}</Text></Fact> : null}
      {law?.words ? <Fact label={law.stays ? 'The exception' : law.leavesOut ? 'What the law leaves out' : 'What the rule covers'}><LawWords law={law} /></Fact> : null}
      {version.task ? <Fact label="What it takes"><Text>{exceptionText(role)}</Text></Fact> : null}
      {example ? <Fact label="The Commission’s own example"><Example example={example} /></Fact> : null}
      {duties.goneCount ? <Fact label={`${plural(duties.goneCount, 'duty goes', 'duties go')}`}><DutyNames items={duties.gone} count={duties.goneCount} /></Fact> : null}
      {duties.addedCount ? <Fact label={`${plural(duties.addedCount, 'duty is', 'duties are')} new`}><DutyNames items={duties.added} count={duties.addedCount} /></Fact> : null}
      {now.rank < 2 ? <Text size="small" color="color.text.subtle">{`${now.short} stays ${now.short.toLowerCase()}: only the number of duties changes.`}</Text> : null}
    </Stack>
  );
}

/** The sentences that go and the sentences that come. Everything that stays is only named, so the change is easy to see. */
function Wording({ version }) {
  const of = (kind) => version.parts.filter((part) => part.kind === kind && part.text.trim()).map((part) => part.text.trim());
  const [removed, added, kept] = ['removed', 'added', 'kept'].map(of);
  if (!removed.length && !added.length) return <Text>The wording stays the same. Only who builds the system changes.</Text>;
  const rest = kept.join(' ');
  return (
    <Stack space="space.075">
      {removed.length ? (
        <Box xcss={{ backgroundColor: 'color.background.danger', borderRadius: 'radius.small', padding: 'space.100' }}>
          <Stack space="space.025">
            <Text size="small" weight="bold" color="color.text.danger">Removed</Text>
            {removed.map((sentence, index) => <Text key={index}><Text as="strike">{sentence}</Text></Text>)}
          </Stack>
        </Box>
      ) : null}
      {added.length ? (
        <Box xcss={{ backgroundColor: 'color.background.success', borderRadius: 'radius.small', padding: 'space.100' }}>
          <Stack space="space.025">
            <Text size="small" weight="bold" color="color.text.success">New</Text>
            {added.map((sentence, index) => <Text key={index}>{sentence}</Text>)}
          </Stack>
        </Box>
      ) : null}
      {rest ? <Text size="small" color="color.text.subtle">{rest.length <= SHORT_REST ? `Stays: ${rest}` : `${plural(kept.length, 'other sentence stays', 'other sentences stay')} as ${kept.length === 1 ? 'it is' : 'they are'}.`}</Text> : null}
    </Stack>
  );
}

function LawWords({ law }) {
  const url = law.url ?? eurlexUrlFor(law.provision);
  return (
    <Text>
      {law.stays ? 'A listed system is not high-risk when it poses no significant risk of harm, ' : ''}{`“${law.words}” `}
      {url ? <Link href={url} openNewTab>{law.provision}</Link> : law.provision}
    </Text>
  );
}

/** Only the provider can use Article 6(3): it writes the assessment down (6(4)) and registers the system (49(2)). */
const exceptionText = (role) => (role === 'provider'
  ? 'You write down why the exception applies before you ship (Article 6(4)) and register the system (Article 49(2)).'
  : 'Only the provider can use this exception. Ask your vendor for its written assessment (Article 6(4)) and its registration (Article 49(2)).');

function Example({ example }) {
  const { name, url } = GUIDELINES[example.doc];
  return (
    <Text>
      {`“${example.words}” `}
      {example.status === 'outside' ? 'is listed as outside this rule: ' : 'is listed as able to use the exception: '}
      <Link href={url} openNewTab>{name}</Link>{`, page ${example.page}. Not binding.`}
    </Text>
  );
}

function DutyNames({ items, count }) {
  const more = count - items.length;
  return <Text>{`${items.map(({ title, article }) => `${title} (${article.replace('Article ', '')})`).join(' · ')}${more > 0 ? ` · and ${more} more` : ''}`}</Text>;
}

/** The one write action: a comment on this work item, after the server has worked the version out again. */
function AddVersion({ onAdd }) {
  const [status, setStatus] = useState(/** @type {any} */ ({ step: 'ready' }));
  const mounted = useRef(true);
  const sending = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const add = async () => {
    if (sending.current) return;
    sending.current = true;
    setStatus({ step: 'sending' });
    let answer;
    try { answer = await onAdd(); } catch (error) { answer = bridgeErrorResponse(error); }
    sending.current = false;
    if (!mounted.current) return;
    setStatus(answer?.ok ? { step: 'added', ...answer } : { step: 'failed', problem: surfaceError(answer, 'The version was not added. Try again.') });
  };
  if (status.step === 'added') {
    return (
      <SectionMessage appearance="success" title={status.already ? 'Already added to the work item' : 'Added to the work item'}>
        <Text>
          {'It is a comment with the new wording, both verdicts and the articles. Change the description, then check again. '}
          {status.commentId && status.issueKey ? <Link href={`/browse/${status.issueKey}?focusedCommentId=${status.commentId}`} openNewTab>Open the comment</Link> : null}
        </Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100" alignInline="start">
      {status.step === 'failed' ? <SectionMessage appearance="error" title={status.problem.title ?? 'Not added'}><Text>{status.problem.message}</Text></SectionMessage> : null}
      <LoadingButton appearance="primary" isLoading={status.step === 'sending'} onClick={add}>Add this version to the work item</LoadingButton>
      <Text size="small" color="color.text.subtle">Posts a comment in your name. The description and the saved result stay as they are.</Text>
    </Stack>
  );
}
