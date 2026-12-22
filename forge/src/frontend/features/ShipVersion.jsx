// "Find a version you can ship": one button that turns a "no" into the designs that can ship. The server rewrites the
// design, runs the whole law on every wording and answers once (src/shipversion); nothing is judged in the browser.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Icon, Inline, SectionMessage, SectionMessageAction, Spinner, Stack, Text, Tile, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { planChanges } from '../../shipversion/plan.js';
import { bridgeErrorResponse, plural, requestPayload, surfaceError } from '../components/model.js';
import { verdictLine } from './lines.js';
import { ShipCard } from './ShipCard.jsx';
import { ShipMyths } from './ShipMyths.jsx';
import { ShipStrip } from './ShipStrip.jsx';

const TITLE = 'Find a version you can ship';
/** Versions on screen before "Show more". */
const SHOWN = 3;
const noWayOut = xcss({ backgroundColor: 'color.background.neutral', borderRadius: 'radius.large', padding: 'space.200' });
// The way out is green and has the shape of the verdict above it: a card with one solid icon.
const wayOut = xcss({
  backgroundColor: 'color.background.success', borderColor: 'color.border.success', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'radius.large', padding: 'space.200',
});
const words = xcss({ flexGrow: 1, width: '0px', minWidth: '0px' });
// A default button has no surface of its own and would take the green of the card.
const onSurface = xcss({ backgroundColor: 'elevation.surface', borderRadius: 'radius.small' });

/**
 * Selecting a version calls `onVersion({ id, title, result })`, which draws its route on the map above; null takes it back.
 * @param {{ kind: 'issue' | 'page', state?: any, result: any, evidence?: any, saved?: any, answers?: any, graphSnapshot?: string,
 *   version?: any, onVersion?: (version: any) => void, canComment?: boolean, invoke?: (key: string, payload: any) => Promise<any> }} props
 */
export function ShipVersion({ kind, result, evidence, answers, graphSnapshot, version, onVersion, canComment = kind === 'issue', invoke = bridgeInvoke }) {
  const plan = useMemo(() => planChanges(result, evidence?.text ?? ''), [result, evidence?.text]);
  const [search, setSearch] = useState(/** @type {any} */ ({ step: 'closed' }));
  const [all, setAll] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const before = verdictLine(result);
  const banned = before?.rank === 0;
  // A design that can already ship needs no other version. A banned one for which there is none must not end in silence.
  if (!plan.count) {
    return banned ? (
      <Box testId="actpath-ship" xcss={noWayOut}>
        <Text>This design should not ship as described, and ActPath has no other version to suggest for this case. Take it to a legal review.</Text>
      </Box>
    ) : null;
  }

  const look = async () => {
    setSearch({ step: 'busy' });
    onVersion?.(null);
    let answer;
    try { answer = await invoke('shipVersions', requestPayload(answers, graphSnapshot)); } catch (error) { answer = bridgeErrorResponse(error); }
    // The panel may show another verdict by now; its features start afresh, so a late answer belongs to nobody.
    if (!mounted.current) return;
    setAll(false);
    setSearch(answer?.ok ? { step: 'done', data: answer } : { step: 'failed', problem: surfaceError(answer, 'ActPath could not look for other versions. Try again.') });
  };

  if (search.step === 'closed') {
    return (
      <Box testId="actpath-ship" xcss={wayOut}>
        <Inline space="space.150">
          <Tile size="large" label="" backgroundColor="color.background.success.bold"><Icon glyph="compass" label="" color="color.icon.inverse" /></Tile>
          <Box xcss={words}>
            <Stack space="space.150" alignInline="start">
              <BoxedText weight="medium">{banned ? 'This design should not ship as described. ActPath can look for one that can.' : `${before.ship.replace(/^Can/, 'This design can')}. ActPath can look for a lighter version.`}</BoxedText>
              {/* A design that can ship has its own first step, "Save to work item". A banned one has only this one. */}
              <Box xcss={banned ? undefined : onSurface}><Button appearance={banned ? 'primary' : 'default'} onClick={look}>{TITLE}</Button></Box>
            </Stack>
          </Box>
        </Inline>
      </Box>
    );
  }
  return (
    <Stack space="space.200" testId="actpath-ship">
      <Heading as="h3" size="small">{TITLE}</Heading>
      {search.step === 'busy' ? (
        <Stack space="space.100">
          <ShipStrip count={plan.count} />
          <Inline space="space.100" alignBlock="center">
            <Spinner size="small" label="Checking" />
            <BoxedText>{`Checking ${plural(plan.count, 'design change')} against the AI Act`}</BoxedText>
          </Inline>
        </Stack>
      ) : null}
      {search.step === 'failed' ? (
        <SectionMessage appearance="error" title={search.problem.title ?? 'The search did not finish'}
          actions={search.problem.retryable ? [<SectionMessageAction key="retry" onClick={look}>Try again</SectionMessageAction>] : undefined}>
          <BoxedText>{search.problem.message}</BoxedText>
        </SectionMessage>
      ) : null}
      {search.step === 'done' ? (
        <Found data={search.data} {...{ kind, result, version, onVersion, all, look }} showAll={() => setAll(true)}
          add={canComment ? (one) => invoke('shipVersionSave', { ...requestPayload(answers, search.data.snapshot ?? graphSnapshot), id: one.id, seen: one.seen }) : null} />
      ) : null}
    </Stack>
  );
}

function Found({ data, kind, result, version, onVersion, all, showAll, look, add }) {
  const thing = kind === 'page' ? 'page' : 'work item';
  if (data.status === 'linked') {
    const { label, quote } = data.source;
    // Comments are linked work too, but they stand on this very item.
    return label === 'Comments' ? (
      <SectionMessage appearance="information" title="The deciding words are in a comment">
        <BoxedText>{`“${quote}” stands in a comment on this ${thing}, not in its text. Change or delete that comment, then check again.`}</BoxedText>
      </SectionMessage>
    ) : (
      <SectionMessage appearance="information" title={`The deciding words are not in this ${thing}`}>
        <BoxedText>{`“${quote}” comes from linked work (${label}). ActPath does not rewrite somebody else’s text. Open the linked item and look for a version there.`}</BoxedText>
      </SectionMessage>
    );
  }
  if (data.status === 'not_needed') {
    return (
      <SectionMessage appearance="information" title="The text has changed">
        <BoxedText>{`This ${thing} reads differently now than in the check above. Check it again first.`}</BoxedText>
      </SectionMessage>
    );
  }
  const was = verdictLine(data.before);
  const { versions, noHelp, noBetter, tried, failed } = data;
  const goal = was.rank === 0 ? 'a version you can ship' : 'a lighter version';
  const outcome = versions.length ? `${versions.length} ${versions.length === 1 ? 'leads' : 'lead'} to ${goal}.` : `None leads to ${goal}.`;
  const moved = was.key !== verdictLine(result)?.key || data.before.duty_count !== (result.duty_count ?? 0);
  const shown = all ? versions : versions.slice(0, SHOWN);
  const rest = versions.length - shown.length;
  const conflict = data.linked?.status === 'conflict' ? data.linked : null;
  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <ShipStrip count={tried} colors={[
          ...versions.map((one) => verdictLine(one.result).colors.bold), ...noBetter.map(() => was.colors.bold),
          ...noHelp.map((one) => verdictLine(one.result)?.colors.bold ?? was.colors.bold)]} />
        <BoxedText weight="medium">{`Tried ${plural(tried, 'design change')}. ${outcome}`}</BoxedText>
      </Stack>
      {moved ? <BoxedText size="small" color="color.text.subtle">{`The text or its linked work has changed since the check above. These versions start from how it reads now: ${was.short.toLowerCase()}, ${plural(data.before.duty_count, 'duty', 'duties')}.`}</BoxedText> : null}
      {failed ? (
        <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
          <BoxedText size="small" color="color.text.subtle">{`${plural(failed, 'more change')} could not be checked this time.`}</BoxedText>
          <Button appearance="subtle" spacing="compact" onClick={look}>Check again</Button>
        </Inline>
      ) : null}
      {shown.map((one, index) => (
        <ShipCard key={one.id} before={data.before} version={one} startsOpen={index === 0} chosen={version?.id === one.id}
          onChoose={() => onVersion?.(version?.id === one.id ? null : { id: one.id, title: one.title, result: one.result })}
          onAdd={add ? () => add(one) : null} />
      ))}
      {rest > 0 ? <Box><Button onClick={showAll}>{`Show ${plural(rest, 'more version')}`}</Button></Box> : null}
      {versions.length ? null : <BoxedText>Take this design to a legal review, or describe a different use and check it again.</BoxedText>}
      {conflict ? (
        <SectionMessage appearance="warning" title="Linked work still describes the old design">
          <BoxedText>{`${conflict.source ? `“${conflict.source.quote}” (${conflict.source.label})` : 'Something in the linked work'} would bring the old verdict back. Change it there too, then check again.`}</BoxedText>
        </SectionMessage>
      ) : null}
      {noHelp.length ? <ShipMyths items={noHelp} /> : null}
      <BoxedText size="small" color="color.text.subtle">{`${versions.length ? `A version is a proposal until the ${kind === 'page' ? 'page' : 'description'} itself is changed and checked again. ` : ''}Legal information, not legal advice.`}</BoxedText>
    </Stack>
  );
}
