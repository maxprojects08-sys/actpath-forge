// "What the Teamwork Graph changed": the verdict of the work item alone next to the verdict with its linked context.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, Spinner, Stack, Text, xcss } from '@forge/react';
import { bridgeErrorResponse, requestPayload } from '../components/model.js';
import { GraphPicture } from './GraphPicture.jsx';
import { consequence, factsOf, headline } from './graphStory.js';
import { verdictLine } from './lines.js';

/** The panel's own first calls go first: the comparison starts this long after the verdict is on screen. */
export const START_AFTER_MS = 300;

/**
 * Shown under a verdict that used linked context, once the text it was read from is kept on the server (`graphSnapshot`).
 * @param {{ state: any, result: any, evidence?: any, answers: any, graphSnapshot?: string, invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function GraphImpact({ state, result, answers, graphSnapshot, invoke = bridgeInvoke }) {
  const used = Number(state?.response?.graph?.used) > 0;
  if (!used || !graphSnapshot || !verdictLine(result)) return null;
  return <Comparison result={result} answers={answers} graphSnapshot={graphSnapshot} invoke={invoke} />;
}

function Comparison({ result, answers, graphSnapshot, invoke }) {
  const [impact, setImpact] = useState(/** @type {any} */ (null));
  const latest = useRef(0);
  const run = useCallback(async () => {
    const ticket = ++latest.current;
    setImpact(null);
    let reply;
    try { reply = await invoke('graphImpact', requestPayload(answers, graphSnapshot)); } catch (error) { reply = bridgeErrorResponse(error); }
    if (ticket === latest.current) setImpact(reply ?? { ok: false });
  }, [invoke, answers, graphSnapshot]);
  useEffect(() => {
    const timer = setTimeout(run, START_AFTER_MS);
    return () => { clearTimeout(timer); latest.current += 1; };
    // Once per verdict: IssueFeatures mounts a new comparison for new answers or new linked context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Stack space="space.150" testId="actpath-graph-impact">
      <Heading as="h3" size="small">What the Teamwork Graph changed</Heading>
      {impact?.ok ? <Impact impact={impact} /> : null}
      {impact && !impact.ok ? (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text color="color.text.subtle">The comparison did not finish. The verdict above is not affected.</Text>
          <Button appearance="subtle" spacing="compact" onClick={run}>Try again</Button>
        </Inline>
      ) : null}
      {impact ? null : <Sides alone={null} all={result} />}
    </Stack>
  );
}

function Impact({ impact }) {
  if (!impact.change) return <Text>{headline(impact)}</Text>;
  const line = verdictLine(impact.all);
  const more = consequence(impact);
  return (
    <Stack space="space.200">
      <Text size="large" weight="medium">{headline(impact)}</Text>
      <Sides alone={impact.alone} all={impact.all} />
      {more ? <Text>{more}</Text> : null}
      <GraphPicture issueKey={impact.issueKey} items={impact.items} rest={impact.rest} colors={line.colors} />
      <Text size="small" color="color.text.subtle">{`Measured, not guessed: the same rules ran ${impact.checks} times on this work item, with and without each linked item.`}</Text>
    </Stack>
  );
}

const GREY = { soft: 'color.background.neutral', border: 'color.border', text: 'color.text' };

function Sides({ alone, all }) {
  return (
    <Inline space="space.150" rowSpace="space.150" alignBlock="stretch" shouldWrap>
      <Side title="This work item alone" result={alone} />
      <Side title="With its linked work" result={all} />
    </Inline>
  );
}

function Side({ title, result }) {
  const line = verdictLine(result);
  const { soft, border, text } = line?.colors ?? GREY;
  const card = xcss({
    flexGrow: 1, width: '220px', padding: 'space.200', borderRadius: 'radius.large', backgroundColor: soft,
    borderWidth: 'border.width', borderStyle: 'solid', borderColor: border,
  });
  return (
    <Box xcss={card}>
      <Stack space="space.075">
        <Text size="small" weight="medium">{title}</Text>
        {result ? null : <Inline space="space.100" alignBlock="center"><Spinner size="small" label="Checking" /><Text>Checking it without its linked work…</Text></Inline>}
        {result ? <Text size="large" weight="bold" color={line ? text : undefined}>{line ? line.short : 'Not enough to decide'}</Text> : null}
        {line ? <Text>{factsOf(result)}</Text> : null}
        {result?.question ? <Text>{`It has to ask: ${result.question.question}`}</Text> : null}
      </Stack>
    </Box>
  );
}
