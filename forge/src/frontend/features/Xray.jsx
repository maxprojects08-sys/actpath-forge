// "X-ray my backlog": finds the AI systems in Jira that nobody has checked and runs the AI Act on them live.
import React, { useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, ProgressBar, SectionMessage, SectionMessageAction, Stack, Text, xcss } from '@forge/react';
import { ErrorState } from '../components/States.jsx';
import { plural, surfaceError } from '../components/model.js';
import { XrayFilm, XrayTiles } from './XrayFilm.jsx';
import { XrayList, XrayOthers } from './XrayList.jsx';
import { canAdd, formatCount, headline, nextRunSize, progressLine, savedSummary, searchedLine, tally, unsaidLine } from './xrayModel.js';
import { useXray } from './xrayRun.js';

const frame = xcss({
  backgroundColor: 'elevation.surface.sunken', borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid',
  borderRadius: 'radius.large', padding: 'space.250',
});

/** What was added to the register, and why the rest was not. @param {{ summary: any }} props */
function Added({ summary }) {
  return (
    <SectionMessage appearance={summary.problems.length ? 'warning' : 'success'} title={summary.title}>
      {[...summary.problems, ...summary.notes].map((line) => <Text key={line}>{line}</Text>)}
      {summary.added ? <Text>The work items now carry the verdict, a label and a comment with the articles.</Text> : null}
    </SectionMessage>
  );
}

/**
 * @param {{ data?: any, onReload: () => void, invoke?: (key: string, payload?: any) => Promise<any>, initial?: any, busyWaitMs?: number }} props
 */
export function Xray({ onReload, invoke = bridgeInvoke, initial, busyWaitMs }) {
  const xray = useXray({ invoke, initial, busyWaitMs });
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState(/** @type {string[]} */ ([]));
  const [added, setAdded] = useState(/** @type {any} */ (null));
  const saving = useRef(false);
  const { phase, total, items, found, waiting } = xray;
  const counts = tally(items);
  const live = phase === 'searching' || phase === 'checking';
  const ready = found.filter(canAdd);

  const add = async (keys) => {
    // A second click must not write a second comment, also before the disabled button is drawn.
    if (saving.current || !keys.length) return;
    saving.current = true;
    setConfirming(false);
    setAdded(null);
    setAdding(keys);
    const summary = savedSummary(await xray.save(keys));
    saving.current = false;
    setAdding([]);
    setAdded(summary);
    if (summary.added) onReload();
  };
  const start = () => { setAdded(null); setConfirming(false); xray.start(); };

  const title = <Heading as="h2" size="medium">X-ray my backlog</Heading>;
  if (phase === 'closed') {
    return (
      <Box xcss={frame} testId="xray">
        <Stack space="space.150">
          {title}
          <Text>One click reads every work item you can see, finds the AI systems nobody has checked, and runs the EU AI Act on each one.</Text>
          <Inline space="space.150" rowSpace="space.100" alignBlock="center" shouldWrap>
            <Button appearance="primary" onClick={start}>X-ray my backlog</Button>
            <Text size="small" color="color.text.subtle">Takes seconds. Nothing is written until you add a result to the register.</Text>
          </Inline>
        </Stack>
      </Box>
    );
  }

  const failure = phase === 'error' ? surfaceError(xray.error) : null;
  const next = nextRunSize(waiting);
  const others = items.filter((item) => item.outcome === 'general' && !item.answered);
  return (
    <Box xcss={frame} testId="xray">
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center" space="space.100" shouldWrap>
          {title}
          {live ? <Button onClick={xray.stop}>Stop</Button> : <Button appearance="subtle" onClick={start}>X-ray again</Button>}
        </Inline>

        {live ? (
          <Stack space="space.150">
            <Text>{phase === 'searching' ? 'Searching every work item you can see for AI systems nobody has checked.'
              : progressLine({ total, toCheck: xray.target, done: items.length, found: found.length })}</Text>
            <ProgressBar value={xray.target ? items.length / xray.target : 0} ariaLabel="Work items checked" isIndeterminate={phase === 'searching'} />
          </Stack>
        ) : null}

        {failure && !items.length ? <ErrorState title={failure.title} message={failure.message} kind={failure.kind} retryable={failure.retryable} onRetry={start} /> : null}
        {!live && items.length ? (
          <Stack space="space.075">
            <Heading as="h3" size="large">{found.length ? headline(counts)
              : `No unchecked AI system found${Number.isInteger(total) ? ` in ${formatCount(total)} work items` : ''}.`}</Heading>
            {counts.unsaid ? <Text>{unsaidLine(counts)}</Text> : null}
            <Text color="color.text.subtle">{searchedLine({ total, checkedCount: items.length, seconds: xray.seconds })}</Text>
          </Stack>
        ) : null}

        {xray.candidates.length ? <XrayFilm candidates={xray.candidates} results={xray.results} active={xray.active} /> : null}
        {!live && found.length ? <XrayTiles counts={counts} /> : null}

        {confirming ? (
          <SectionMessage title={`Add ${plural(ready.length, 'work item')} to the register?`} actions={[
            <SectionMessageAction key="add" onClick={() => add(ready.map(({ key }) => key))}>{`Add ${ready.length} now`}</SectionMessageAction>,
            <SectionMessageAction key="cancel" onClick={() => setConfirming(false)}>Cancel</SectionMessageAction>,
          ]}>
            <Text>ActPath checks each one again and then writes to it as you: the result, a label such as aiact-high-risk, and a comment with the duties and articles.</Text>
          </SectionMessage>
        ) : null}
        {added ? <Added summary={added} /> : null}
        {!live && ready.length > 1 && !confirming ? (
          <Inline><Button appearance="primary" isDisabled={adding.length > 0} onClick={() => setConfirming(true)}>
            {adding.length > 1 ? `Adding ${adding.length} to the register…` : `Add all ${ready.length} to the register`}
          </Button></Inline>
        ) : null}

        <XrayList items={found} active={xray.active} adding={adding} live={live} onAnswer={xray.answer} onAdd={(key) => add([key])} />
        {!live ? <XrayOthers items={others} /> : null}
        {!live && waiting ? <Inline><Button onClick={xray.resume}>{`Check the next ${next}`}</Button></Inline> : null}
      </Stack>
    </Box>
  );
}
