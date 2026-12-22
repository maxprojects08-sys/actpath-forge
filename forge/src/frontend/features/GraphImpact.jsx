// "What the Teamwork Graph changed": the verdict of the work item alone next to the verdict with its linked context.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, Spinner, Stack, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { bridgeErrorResponse, requestPayload } from '../components/model.js';
import { GraphPicture, Marked } from './GraphPicture.jsx';
import { consequence, headline, outcomeName, reasonOf, shortName, together } from './graphStory.js';
import { verdictLine } from './lines.js';

/** The panel's own first calls go first: the comparison starts this long after the verdict is on screen. */
export const START_AFTER_MS = 300;

/**
 * Shown under a verdict that used linked context, once the text it was read from is kept on the server (`graphSnapshot`).
 * `fromJira`: some of that context was read from Jira because the graph did not have it yet.
 * @param {{ state: any, result: any, evidence?: any, answers: any, graphSnapshot?: string, fromJira?: boolean, invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function GraphImpact({ state, result, answers, graphSnapshot, fromJira = false, invoke = bridgeInvoke }) {
  const used = Number(state?.response?.graph?.used) > 0;
  if (!used || !graphSnapshot || !verdictLine(result)) return null;
  return <Comparison result={result} answers={answers} graphSnapshot={graphSnapshot} fromJira={fromJira} invoke={invoke} />;
}

const isSameVerdict = (one, other) => one.verdict?.label === other.verdict?.label && one.duty_count === other.duty_count;

function Comparison({ result, answers, graphSnapshot, fromJira, invoke }) {
  const [impact, setImpact] = useState(/** @type {any} */ (null));
  const latest = useRef(0);
  const run = useCallback(async () => {
    const ticket = ++latest.current;
    setImpact(null);
    let reply;
    try { reply = await invoke('graphImpact', requestPayload(answers, graphSnapshot)); } catch (error) { reply = bridgeErrorResponse(error); }
    if (ticket !== latest.current) return;
    // Anything but a complete comparison is a failure of this block only.
    if (!reply?.ok || !reply.story) setImpact({ ok: false, code: reply?.code });
    // It explains the verdict on screen, so it must have reached that same verdict.
    else setImpact(isSameVerdict(reply.all, result) ? reply : { ok: false, code: 'context_expired' });
  }, [invoke, answers, graphSnapshot, result]);
  useEffect(() => {
    const timer = setTimeout(run, START_AFTER_MS);
    return () => { clearTimeout(timer); latest.current += 1; };
    // Once per verdict: IssueFeatures mounts a new comparison for new answers or new linked context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Stack space="space.150" testId="actpath-graph-impact">
      <Heading as="h3" size="small">{`What ${fromJira ? 'its linked work' : 'the Teamwork Graph'} changed`}</Heading>
      {impact?.ok ? <Impact impact={{ ...impact, fromJira }} /> : null}
      {impact && !impact.ok ? <Failed code={impact.code} onRetry={run} /> : null}
      {impact ? null : (
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" label="Comparing" />
          <BoxedText color="color.text.subtle">Checking this work item without its linked work…</BoxedText>
        </Inline>
      )}
    </Stack>
  );
}

/** One quiet line: the verdict above does not depend on this block. */
function Failed({ code, onRetry }) {
  // The kept text is gone or the work item was edited: only a new check of the panel can bring it back.
  if (code === 'context_expired') return <BoxedText color="color.text.subtle">This comparison needs a new check. Choose “Check again” below.</BoxedText>;
  return (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <BoxedText color="color.text.subtle">The comparison did not finish. The verdict still stands.</BoxedText>
      <Button spacing="compact" onClick={onRetry}>Try again</Button>
    </Inline>
  );
}

function Impact({ impact }) {
  // The reader can leave out one linked item that mattered: the verdict without it was measured, so it shows at once.
  const [leftOut, setLeftOut] = useState(/** @type {string | null} */ (null));
  if (!impact.change) return <BoxedText>{headline(impact)}</BoxedText>;
  const out = impact.items.find(({ id }) => id === leftOut);
  const more = consequence(impact);
  return (
    <Stack space="space.200">
      <BoxedText size="large" weight="medium">{together(headline(impact))}</BoxedText>
      <Sides alone={impact.alone} all={out ? out.without : impact.all} title={out ? `Without ${shortName(out)}` : undefined} />
      {more ? <BoxedText><Marked parts={more} /></BoxedText> : null}
      <GraphPicture impact={impact} colors={verdictLine(impact.all).colors} leftOut={leftOut} onLeaveOut={setLeftOut} />
      <BoxedText size="small" color="color.text.subtle">
        {together(`How we know: the same check ran ${impact.checks === 2 ? 'twice' : `${impact.checks} times`}, with and without ${impact.linked === 1 ? 'this linked item' : 'these linked items'}.`)}
      </BoxedText>
    </Stack>
  );
}

const GREY = { soft: 'color.background.neutral', border: 'color.border', text: 'color.text' };

/** @param {{ alone: any, all: any, title?: string }} props */
function Sides({ alone, all, title = 'With its linked work' }) {
  return (
    <Inline space="space.150" rowSpace="space.150" alignBlock="stretch" shouldWrap>
      <Side title="This work item alone" result={alone} />
      <Side title={title} result={all} />
    </Inline>
  );
}

function Side({ title, result }) {
  const line = verdictLine(result);
  const { soft, border, text } = line?.colors ?? GREY;
  const card = xcss({
    flexGrow: 1, width: '180px', padding: 'space.200', borderRadius: 'radius.large', backgroundColor: soft,
    borderWidth: 'border.width', borderStyle: 'solid', borderColor: border,
  });
  return (
    <Box xcss={card}>
      <Stack space="space.075">
        <BoxedText size="small" weight="medium">{title}</BoxedText>
        <BoxedText size="large" weight="bold" color={line ? text : undefined}>{outcomeName(result)}</BoxedText>
        {line ? <BoxedText>{together(line.ship)}</BoxedText> : null}
        {line && reasonOf(result) ? <BoxedText>{reasonOf(result)}</BoxedText> : null}
        {result.question ? <BoxedText>{`It has to ask: ${result.question.question}`}</BoxedText> : null}
        {result.status === 'no_ai' ? <BoxedText>The check would stop here</BoxedText> : null}
      </Stack>
    </Box>
  );
}
