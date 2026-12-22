// One version you can ship: what changes in the wording, the verdict and the duties, and what it costs.
import React, { useEffect, useRef, useState } from 'react';
import { Box, Button, ButtonGroup, Heading, Inline, Link, LoadingButton, SectionMessage, Stack, Strong, Text } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { bridgeErrorResponse, eurlexUrlFor, plural, surfaceError } from '../components/model.js';
import { verdictLine } from './lines.js';

/** The Commission documents behind the examples (landing pages, checked 21 December 2026). Neither is binding. */
const GUIDELINES = {
  annex_iii: { name: 'Commission draft guidelines on high-risk AI, 19 May 2026', url: 'https://digital-strategy.ec.europa.eu/en/library/draft-commission-guidelines-classification-high-risk-ai-systems' },
  prohibited: { name: 'Commission guidelines on prohibited AI practices', url: 'https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-prohibited-artificial-intelligence-ai-practices-defined-ai-act' },
};
const SHORT_REST = 160;
const MOST_DUTIES = 8;
const MOST_REMOVED = 4;
/** Up to this many duties on each side stand next to each other, under the old and the new wording. */
const SIDE_BY_SIDE = 2;

/** @param {{ line: any, children?: any }} props a verdict as a coloured label; its words carry the meaning */
export const ShipVerdict = ({ line, children }) => (
  <Box xcss={{ backgroundColor: line.colors.bold, borderRadius: 'radius.small', paddingInline: 'space.100', paddingBlock: 'space.025' }}>
    <Text weight="bold" size="small" color={line.colors.onBold}>{children ?? line.short}</Text>
  </Box>
);

const Fact = ({ label, children }) => (
  <Stack space="space.025">
    <BoxedText size="small" weight="bold" color="color.text.subtle">{label}</BoxedText>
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
  // No duty makes a banned design shippable, so a count next to that verdict would only mislead.
  const dutiesWas = was.rank ? plural(version.duties.before, 'duty', 'duties') : null;
  const dutiesNow = plural(version.duties.after, 'duty', 'duties');
  return (
    <Box testId={`actpath-ship-${version.id}`} xcss={{
      borderStyle: 'solid', borderWidth: chosen ? 'border.width.selected' : 'border.width', borderColor: chosen ? 'color.border.selected' : 'color.border',
      borderRadius: 'radius.medium', padding: 'space.200',
    }}>
      <Stack space="space.150">
        <Heading as="h4" size="small">{version.title}</Heading>
        {open ? <Wording version={version} was={{ line: was, duties: dutiesWas }} now={{ line: now, duties: dutiesNow }} /> : (
          <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
            <ShipVerdict line={was} />
            {dutiesWas ? <BoxedText>{dutiesWas}</BoxedText> : null}
            <BoxedText color="color.text.subtle">becomes</BoxedText>
            <ShipVerdict line={now} />
            <BoxedText>{dutiesNow}</BoxedText>
          </Inline>
        )}
        <Stack space="space.050">
          <BoxedText weight="medium">{`${now.ship}.`}</BoxedText>
          {version.givesUp ? <BoxedText><Strong>Trade-off: </Strong>{version.givesUp}</BoxedText> : null}
        </Stack>
        {open ? <Reasons version={version} role={before.system?.role} /> : null}
        <Inline space="space.100" rowSpace="space.100" alignBlock="center" shouldWrap>
          <ButtonGroup label={version.title}>
            <Button isSelected={chosen} onClick={onChoose}>{chosen ? 'Put this version back' : 'Choose this version'}</Button>
            <Button appearance="subtle" onClick={() => setOpen(!open)}>{open ? 'Hide the new wording' : 'Show the new wording'}</Button>
          </ButtonGroup>
        </Inline>
        {chosen ? <BoxedText size="small" color="color.text.selected">Chosen. The map above shows its route.</BoxedText> : null}
        {open && onAdd ? <AddVersion onAdd={onAdd} /> : null}
      </Stack>
    </Box>
  );
}

/** The sentences that go under the old verdict, the sentences that come under the new one, and what stays. */
function Wording({ version, was, now }) {
  const [all, setAll] = useState(false);
  const of = (kind) => version.parts.filter((part) => part.kind === kind && part.text.trim()).map((part) => part.text.trim().replace(/^(?:[-*•–]|\d+[.)])\s+/, ''));
  const [removed, added, kept] = ['removed', 'added', 'kept'].map(of);
  // The first line of a work item or page is its title. When it goes, the new one takes its place in both boxes.
  const weight = (index) => (index === 0 && version.summary && added[0] === version.summary ? 'medium' : 'regular');
  const more = removed.length - MOST_REMOVED;
  const rest = kept.join(' ');
  return (
    <Stack space="space.075">
      <Inline space="space.100" rowSpace="space.100" alignBlock="stretch" shouldWrap>
        <Side {...was} word="Removed" background="color.background.danger" color="color.text.danger">
          {(more > 1 ? removed.slice(0, MOST_REMOVED) : removed).map((sentence, index) => <Text key={index} as="strike" weight={weight(index)}>{sentence}</Text>)}
          {more > 1 ? <BoxedText size="small">{`and ${more} more lines`}</BoxedText> : null}
        </Side>
        <Side {...now} word="New" background="color.background.success" color="color.text.success">
          {added.map((sentence, index) => <BoxedText key={index} weight={weight(index)}>{sentence}</BoxedText>)}
        </Side>
      </Inline>
      {rest && (all || rest.length <= SHORT_REST) ? <BoxedText size="small" color="color.text.subtle">{`Stays: ${rest}`}</BoxedText> : null}
      {rest && !all && rest.length > SHORT_REST ? (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <BoxedText size="small" color="color.text.subtle">{`${kept.length} other lines stay as they are.`}</BoxedText>
          <Button appearance="subtle" spacing="compact" onClick={() => setAll(true)}>Show them</Button>
        </Inline>
      ) : null}
    </Stack>
  );
}

/** Two columns that become one in a narrow panel. */
const HALF = /** @type {const} */ ({ flexGrow: 1, width: '0px', minWidth: '210px' });

const Side = ({ line, duties, word, background, color, children }) => (
  <Box xcss={{ ...HALF, backgroundColor: background, borderRadius: 'radius.medium', padding: 'space.150' }}>
    <Stack space="space.075">
      <Inline space="space.100" rowSpace="space.050" alignBlock="center" spread="space-between" shouldWrap>
        <Inline space="space.100" alignBlock="center"><ShipVerdict line={line} />{duties ? <BoxedText>{duties}</BoxedText> : null}</Inline>
        <BoxedText size="small" weight="bold" color={color}>{word}</BoxedText>
      </Inline>
      {children}
    </Stack>
  </Box>
);

function Reasons({ version, role }) {
  const { duties, law, example } = version;
  const left = duties.after ? <Fact label={plural(duties.after, 'duty is left', 'duties are left')}><DutyNames items={version.result.duties ?? []} count={duties.after} added={duties.added} /></Fact> : null;
  const goes = duties.goneCount ? <Fact label={plural(duties.goneCount, 'duty goes', 'duties go')}><DutyNames items={duties.gone} count={duties.goneCount} /></Fact> : null;
  return (
    <Stack space="space.150">
      <Fact label="Why it helps">
        <BoxedText>{version.because}{law?.words && !law.stays ? ` ${law.leavesOut ? 'The law itself leaves out' : 'The rule covers'} ` : ' '}{law ? <LawWords law={law} /> : null}</BoxedText>
      </Fact>
      {version.task ? <Fact label="What it takes"><BoxedText>{exceptionText(role)}</BoxedText></Fact> : null}
      {example ? <Fact label="The Commission’s own example"><Example example={example} /></Fact> : null}
      {duties.goneCount && duties.after && Math.max(duties.goneCount, duties.after) <= SIDE_BY_SIDE ? (
        <Inline space="space.200" rowSpace="space.150" shouldWrap><Box xcss={HALF}>{goes}</Box><Box xcss={HALF}>{left}</Box></Inline>
      ) : <>{left}{goes}</>}
    </Stack>
  );
}

/** Quoted words of the law, then the article as a link. Used inside a Text. */
function LawWords({ law }) {
  const url = law.url ?? eurlexUrlFor(law.provision);
  return (
    <>
      {law.stays ? `A listed system is not high-risk when it poses no significant risk of harm, “${law.words}” ` : law.words ? `“${law.words}” ` : ''}
      {'('}{url ? <Link href={url} openNewTab>{law.provision}</Link> : law.provision}{').'}
    </>
  );
}

/** Only the provider can use Article 6(3): it writes the assessment down (6(4)) and registers the system (49(2)). */
const exceptionText = (role) => (role === 'provider'
  ? 'You write down why the exception applies before you ship (Article 6(4)) and register the system (Article 49(2)). Until then, treat it as high-risk.'
  : 'Only the provider can use this exception. Ask your vendor for its written assessment (Article 6(4)) and its registration (Article 49(2)). Without them, treat it as high-risk.');

function Example({ example }) {
  const { name, url } = GUIDELINES[example.doc];
  return (
    <BoxedText>
      {`“${example.words}” `}
      {example.status === 'outside' ? 'is listed as outside this rule: ' : 'is listed as able to use the exception: '}
      <Link href={url} openNewTab>{name}</Link>{`, page ${example.page}. Not binding.`}
    </BoxedText>
  );
}

function DutyNames({ items, count, added = [] }) {
  // The builder of a high-risk system drops about twenty at once; the first ones say enough.
  const named = count > MOST_DUTIES ? items.slice(0, MOST_DUTIES - 2) : items;
  return (
    <Stack space="space.025">
      {named.map(({ id, title, article }) => <BoxedText key={id} size="small">{`${title} · ${article}${added.some((one) => one.id === id) ? ' · new' : ''}`}</BoxedText>)}
      {count > named.length ? <BoxedText size="small">{`and ${count - named.length} more`}</BoxedText> : null}
    </Stack>
  );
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
        <BoxedText>
          {'It is a comment with the new wording, both verdicts and the articles. Change the description, then check again. '}
          {status.commentId && status.issueKey ? <Link href={`/browse/${status.issueKey}?focusedCommentId=${status.commentId}`} openNewTab>Open the comment</Link> : null}
        </BoxedText>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100" alignInline="start">
      {status.step === 'failed' ? <SectionMessage appearance="error" title={status.problem.title ?? 'Not added'}><Text>{status.problem.message}</Text></SectionMessage> : null}
      <LoadingButton appearance="primary" isLoading={status.step === 'sending'} onClick={add}>Add this version to the work item</LoadingButton>
      <BoxedText size="small" color="color.text.subtle">Posts a comment in your name. The description and the saved result stay as they are.</BoxedText>
    </Stack>
  );
}
