// "X-ray my backlog": finds the AI systems in Jira that nobody has checked and runs the AI Act on them live.
import React, { useRef } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, ProgressBar, SectionMessage, SectionMessageAction, Stack, Text, xcss } from '@forge/react';
import { ErrorState } from '../components/States.jsx';
import { surfaceError } from '../components/model.js';
import { XrayAdd } from './XrayAdd.jsx';
import { XrayFilm, XrayTiles } from './XrayFilm.jsx';
import { XrayList, XrayOthers } from './XrayList.jsx';
import { canAdd, headline, nextRun, progressLine, restLine, searchedLine, tally, unsaidLine } from './xrayModel.js';
import { useXray } from './xrayRun.js';

const frame = xcss({
  backgroundColor: 'elevation.surface.sunken', borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid',
  borderRadius: 'radius.large', padding: 'space.250',
});

/** The card before the first click. @param {{ onStart: () => void, canSave: boolean }} props */
const Closed = ({ onStart, canSave }) => (
  <Stack space="space.150">
    <Heading as="h2" size="medium">X-ray my backlog</Heading>
    <Text>One click searches every work item you can see, finds the AI systems nobody has checked, and runs the EU AI Act on each one.</Text>
    <Inline space="space.150" rowSpace="space.100" alignBlock="center" shouldWrap>
      <Button appearance="primary" onClick={onStart}>X-ray my backlog</Button>
      <Text size="small" color="color.text.subtle">{`Takes seconds. Nothing is written${canSave ? ' until you add a result to the register' : ''}.`}</Text>
    </Inline>
  </Stack>
);

/** The live counter. Its words are also what a screen reader gets. @param {{ xray: any }} props */
function Progress({ xray: { phase, total, target, items, found } }) {
  const searching = phase === 'searching';
  return (
    <Stack space="space.150">
      <Text>{searching ? 'Searching every work item you can see for AI systems nobody has checked.'
        : progressLine({ total, toCheck: target, done: items.length, found: found.length })}</Text>
      <ProgressBar value={target ? items.length / target : 0} ariaLabel="Work items checked" isIndeterminate={searching} />
    </Stack>
  );
}

/** What the X-ray found, in one sentence, and what it looked at. @param {{ xray: any, counts: any, complete: boolean }} props */
function Outcome({ xray, counts, complete }) {
  return (
    <Stack space="space.075">
      <Heading as="h3" size="large">{headline(counts, complete)}</Heading>
      {counts.unsaid ? <Text>{unsaidLine(counts)}</Text> : null}
      <Text color="color.text.subtle">{searchedLine({
        total: xray.total, checked: counts.checked, candidates: xray.candidates.length, more: xray.more, unread: xray.unread, seconds: xray.seconds,
      })}</Text>
    </Stack>
  );
}

/**
 * `startHere`: the page offers sample work items below. `hidden`: another part of the page has the stage. `canSave` is false
 * where there is no register to add a result to.
 * @param {{ data?: any, hidden?: boolean, startHere?: boolean, onReload: () => void, invoke?: (key: string, payload?: any) => Promise<any>, initial?: any, busyWaitMs?: number, canSave?: boolean }} props
 */
export function Xray({ hidden = false, startHere = false, onReload, invoke = bridgeInvoke, initial, busyWaitMs, canSave = true }) {
  const xray = useXray({ invoke, initial, busyWaitMs });
  const { phase, items, found, waiting, more, adding } = xray;
  const add = async (keys) => { if (await xray.save(keys)) onReload(); };
  // While results are being written the card stays, and then until the filter goes: the person has to see what was added.
  const writing = useRef(false);
  writing.current = hidden && (writing.current || Boolean(adding));
  if (hidden && !writing.current) return null;

  if (phase === 'closed') return <Box xcss={frame} testId="xray"><Closed onStart={xray.start} canSave={canSave} /></Box>;

  const live = phase === 'searching' || phase === 'checking';
  const counts = tally(items);
  const failure = phase === 'error' ? surfaceError(xray.error) : null;
  // Without a single check there is no result to show, only the error.
  const finished = !live && (!failure || counts.checked > 0);
  const next = finished ? nextRun({ waiting, failed: counts.failed, more, unread: xray.unread }) : null;
  const ready = found.filter(canAdd).map(({ key }) => key);
  return (
    <Box xcss={frame} testId="xray">
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center" space="space.100" shouldWrap>
          <Heading as="h2" size="medium">X-ray my backlog</Heading>
          {live ? <Button onClick={xray.stop}>Stop</Button> : null}
          {finished ? <Button appearance="subtle" isDisabled={Boolean(adding)} onClick={xray.start}>X-ray again</Button> : null}
        </Inline>

        {live ? <Progress xray={xray} /> : null}
        {failure && !finished ? <ErrorState title={failure.title} message={failure.message} kind={failure.kind} retryable={failure.retryable} onRetry={xray.start} /> : null}
        {failure && finished ? (
          <SectionMessage appearance="warning" title="The X-ray stopped before the end" actions={[<SectionMessageAction key="go" onClick={xray.resume}>Go on</SectionMessageAction>]}>
            <Text>{`${failure.message} What was checked so far is below.`}</Text>
          </SectionMessage>
        ) : null}
        {finished ? <Outcome xray={xray} counts={counts} complete={phase === 'done' && !next} /> : null}

        {xray.candidates.length && (live || finished) ? <XrayFilm candidates={xray.candidates} results={xray.results} active={xray.active} /> : null}
        {finished && found.length ? <XrayTiles counts={counts} /> : null}
        {finished && restLine(counts) ? <Text size="small">{restLine(counts)}</Text> : null}
        {finished && !found.length && startHere ? <Text>Want to see a verdict? “Start here” below on this page adds sample work items.</Text> : null}

        {finished && canSave ? <XrayAdd ready={ready} unanswered={found.filter((item) => !item.saved).length - ready.length} adding={adding} added={xray.added} onAdd={add} /> : null}
        {found.length ? <XrayList items={found} active={xray.active} adding={adding?.keys ?? []} live={live} onAnswer={xray.answer} onAdd={canSave ? (key) => add([key]) : null} /> : null}
        {finished ? <XrayOthers items={items.filter((item) => item.outcome === 'general' && !item.answered)} /> : null}
        {next ? (
          <Inline space="space.150" rowSpace="space.075" alignBlock="center" shouldWrap>
            <Button isDisabled={Boolean(adding)} onClick={xray.resume}>{next.button}</Button>
            {next.line ? <Text>{next.line}</Text> : null}
          </Inline>
        ) : null}
        {finished ? <Text size="small" color="color.text.subtle">{`The X-ray reads the title and description of each work item. Its linked work, which can change a verdict, is read when you open it${canSave ? ' or add it to the register' : ''}. AI that nobody wrote down stays invisible. Legal information, not legal advice.`}</Text> : null}
      </Stack>
    </Box>
  );
}
