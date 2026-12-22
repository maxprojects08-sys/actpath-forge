// "X-ray my backlog": finds the AI systems in Jira that nobody has checked and runs the AI Act on them live.
import React, { useRef } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, ProgressBar, SectionMessage, SectionMessageAction, Stack, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { ErrorState } from '../components/States.jsx';
import { surfaceError } from '../components/model.js';
import { XrayAdd } from './XrayAdd.jsx';
import { BlankFilm, XrayFilm, XrayTiles } from './XrayFilm.jsx';
import { XrayList, XrayOthers } from './XrayList.jsx';
import { canAdd, headline, nextRun, progressLine, restLine, searchedLine, tally, unsaidLine } from './xrayModel.js';
import { useXray } from './xrayRun.js';

// The dark plate is the light box an X-ray film hangs on: the title, the answer in one sentence and the film. It is the one
// dark surface of the register, so it is what the eye finds first. What a person can act on stands below it, on white.
const card = xcss({
  backgroundColor: 'elevation.surface', borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'radius.large', overflow: 'hidden',
});
const plate = xcss({ backgroundColor: 'color.background.brand.boldest', padding: 'space.300' });
const below = xcss({ padding: 'space.250' });
const words = xcss({ flexGrow: 1, width: '0px', minWidth: '280px' });
// A default button has no surface of its own and would disappear on the dark plate.
const onPlate = xcss({ backgroundColor: 'elevation.surface', borderRadius: 'radius.small' });

/** The card before the first click. @param {{ onStart: () => void, canSave: boolean }} props */
const Closed = ({ onStart, canSave }) => (
  <Inline space="space.400" rowSpace="space.250" alignBlock="center" shouldWrap>
    <Box xcss={words}>
      <Stack space="space.200">
        <Stack space="space.100">
          <Heading as="h2" size="large" color="color.text.inverse">X-ray my backlog</Heading>
          <BoxedText color="color.text.inverse">One click searches every work item you can see, finds the AI systems nobody has checked, and runs the EU AI Act on each one.</BoxedText>
        </Stack>
        <Inline space="space.150" rowSpace="space.100" alignBlock="center" shouldWrap>
          <Button appearance="primary" onClick={onStart}>X-ray my backlog</Button>
          <BoxedText size="small" color="color.text.inverse">{`Takes seconds. Nothing is written${canSave ? ' until you add a result to the register' : ''}.`}</BoxedText>
        </Inline>
      </Stack>
    </Box>
    <BlankFilm />
  </Inline>
);

/** The live counter. Its words are also what a screen reader gets. @param {{ xray: any }} props */
function Progress({ xray: { phase, total, target, items, found } }) {
  const searching = phase === 'searching';
  return (
    <Stack space="space.150">
      <BoxedText size="large" color="color.text.inverse">{searching ? 'Searching every work item you can see for AI systems nobody has checked.'
        : progressLine({ total, toCheck: target, done: items.length, found: found.length })}</BoxedText>
      <ProgressBar appearance="inverse" value={target ? items.length / target : 0} ariaLabel="Work items checked" isIndeterminate={searching} />
    </Stack>
  );
}

/** A line may break before a number, never right after it. */
const withItsNumber = (sentence) => sentence.replace(/(\d) /g, '$1\u00a0');

/** What the X-ray found, in one sentence, and what it looked at. @param {{ xray: any, counts: any, complete: boolean }} props */
function Outcome({ xray, counts, complete }) {
  return (
    <Stack space="space.075">
      <Heading as="h3" size="large" color="color.text.inverse">{withItsNumber(headline(counts, complete))}</Heading>
      {counts.unsaid ? <BoxedText color="color.text.inverse">{unsaidLine(counts)}</BoxedText> : null}
      <BoxedText color="color.text.inverse">{searchedLine({
        total: xray.total, checked: counts.checked, candidates: xray.candidates.length, more: xray.more, unread: xray.unread, seconds: xray.seconds,
      })}</BoxedText>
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

  if (phase === 'closed') return <Box xcss={card} testId="xray"><Box xcss={plate}><Closed onStart={xray.start} canSave={canSave} /></Box></Box>;

  const live = phase === 'searching' || phase === 'checking';
  const counts = tally(items);
  const failure = phase === 'error' ? surfaceError(xray.error) : null;
  // Without a single check there is no result to show, only the error.
  const finished = !live && (!failure || counts.checked > 0);
  const next = finished ? nextRun({ waiting, failed: counts.failed, more, unread: xray.unread }) : null;
  const ready = found.filter(canAdd).map(({ key }) => key);
  const film = xray.candidates.length && (live || finished) ? <XrayFilm candidates={xray.candidates} results={xray.results} active={xray.active} /> : null;
  return (
    <Box xcss={card} testId="xray">
      <Box xcss={plate}>
        <Stack space="space.200">
          <Inline spread="space-between" alignBlock="center" space="space.100" shouldWrap>
            <Heading as="h2" size={finished ? 'small' : 'large'} color="color.text.inverse">X-ray my backlog</Heading>
            {live ? <Box xcss={onPlate}><Button onClick={xray.stop}>Stop</Button></Box> : null}
            {finished ? <Box xcss={onPlate}><Button isDisabled={Boolean(adding)} onClick={xray.start}>X-ray again</Button></Box> : null}
          </Inline>
          {live ? <Progress xray={xray} /> : null}
          {finished ? <Outcome xray={xray} counts={counts} complete={phase === 'done' && !next} /> : null}
          {film}
        </Stack>
      </Box>

      {live && !found.length ? null : (
        <Box xcss={below}>
          <Stack space="space.200">
            {failure && !finished ? <ErrorState title={failure.title} message={failure.message} kind={failure.kind} retryable={failure.retryable} onRetry={xray.start} /> : null}
            {failure && finished ? (
              <SectionMessage appearance="warning" title="The X-ray stopped before the end" actions={[<SectionMessageAction key="go" onClick={xray.resume}>Go on</SectionMessageAction>]}>
                <BoxedText>{`${failure.message} What was checked so far is below.`}</BoxedText>
              </SectionMessage>
            ) : null}

            {finished && found.length ? <XrayTiles counts={counts} /> : null}
            {finished && restLine(counts) ? <BoxedText size="small">{restLine(counts)}</BoxedText> : null}
            {finished && !found.length && startHere ? <BoxedText>Want to see a verdict? “Start here” below on this page adds sample work items.</BoxedText> : null}

            {finished && canSave ? <XrayAdd ready={ready} unanswered={found.filter((item) => !item.saved).length - ready.length} adding={adding} added={xray.added} onAdd={add} /> : null}
            {found.length ? <XrayList items={found} active={xray.active} adding={adding?.keys ?? []} live={live} onAnswer={xray.answer} onAdd={canSave ? (key) => add([key]) : null} /> : null}
            {finished ? <XrayOthers items={items.filter((item) => item.outcome === 'general' && !item.answered)} /> : null}
            {next ? (
              <Inline space="space.150" rowSpace="space.075" alignBlock="center" shouldWrap>
                <Button isDisabled={Boolean(adding)} onClick={xray.resume}>{next.button}</Button>
                {next.line ? <BoxedText>{next.line}</BoxedText> : null}
              </Inline>
            ) : null}
            {finished ? <BoxedText size="small" color="color.text.subtle">{`The X-ray reads the title and description of each work item. Its linked work, which can change a verdict, is read when you open it${canSave ? ' or add it to the register' : ''}. AI that nobody wrote down stays invisible. Legal information, not legal advice.`}</BoxedText> : null}
          </Stack>
        </Box>
      )}
    </Box>
  );
}
