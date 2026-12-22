// "Start here" in the AI Act register: puts sample work items in a project the user picks, checks some of them while
// the user watches, and then points at one next step. Comes back as "your samples are here" on later visits.
import React, { useEffect, useRef, useState } from 'react';
import {
  Box, Button, DynamicTable, Heading, Icon, Inline, Label, Link, LinkButton, LoadingButton, ProgressBar, Select, Spinner, Stack, Text, xcss,
} from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { bridgeErrorResponse, plural, surfaceError } from './model.js';
import { RiskLozenge } from './RiskBadge.jsx';
import { SLOW_NOTE, StateCard, useSlow } from './States.jsx';
import { SAMPLE_GUIDE, SAMPLE_PLAN, isYourTurn, issueUrl, nextSample, sampleCounts, sampleRows } from './sampleGuide.js';

const surface = xcss({
  backgroundColor: 'elevation.surface.sunken',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.250',
});
const cardStyle = {
  backgroundColor: /** @type {const} */ ('elevation.surface'),
  borderColor: /** @type {const} */ ('color.border'),
  borderWidth: /** @type {const} */ ('border.width'),
  borderStyle: /** @type {const} */ ('solid'),
  borderRadius: /** @type {const} */ ('radius.large'),
  padding: /** @type {const} */ ('space.200'),
};
const card = xcss(cardStyle);
// The table brings its own space below.
const tableCard = xcss({ ...cardStyle, paddingBlock: 'space.100', paddingBlockEnd: 'space.0' });
const picker = xcss({ width: '320px' });

const HEAD = {
  cells: [
    { key: 'item', content: 'Work item', width: 36 },
    { key: 'result', content: 'Result', width: 20 },
    { key: 'shows', content: 'What it shows', width: 44 },
  ],
};

/** @param {{ text: string, glyph?: any, color?: any, isQuiet?: boolean }} props */
function Status({ text, glyph, color, isQuiet = false }) {
  return (
    <Inline space="space.050" alignBlock="center">
      {glyph ? <Icon glyph={glyph} size="small" color={color} label="" /> : null}
      <Text size="small" weight={isQuiet ? undefined : 'medium'} color={isQuiet ? 'color.text.subtle' : undefined}>{text}</Text>
    </Inline>
  );
}

/** A coloured badge is always a risk level. Everything else about a sample is plain words, so the two never mix. */
/** @param {{ row: any, working: boolean }} props */
function ResultCell({ row, working }) {
  if (row.verdict) return <Inline><RiskLozenge label={row.verdict} plainLabel={row.plainLabel} /></Inline>;
  if (working && !row.problem && (!row.key || row.check)) {
    const doing = row.key ? 'Checking…' : 'Creating…';
    return <Inline space="space.075" alignBlock="center"><Spinner size="small" label={`${doing} ${row.title}`} /><Text size="small" color="color.text.subtle">{doing}</Text></Inline>;
  }
  if (row.check) return <Status text="Check did not finish" glyph="status-warning" color="color.icon.warning" />;
  if (row.question) return <Status text="Needs your answer" glyph="person" color="color.icon" />;
  return isYourTurn(row) ? <Status text={row.waiting} glyph="person" color="color.icon" /> : <Status text={row.waiting ?? 'Not checked yet'} isQuiet />;
}

/** @param {{ rows: any[], working?: boolean }} props */
function SampleTable({ rows, working = false }) {
  return (
    <Box xcss={tableCard}>
      <DynamicTable
        label="Sample work items"
        head={HEAD}
        rows={rows.map((row) => ({
          key: row.role,
          cells: [
            { key: 'item', content: row.key ? <Link href={issueUrl(row.key) ?? ''}>{`${row.key} ${row.title}`}</Link> : <Text color="color.text.subtle">{row.title}</Text> },
            { key: 'result', content: <ResultCell row={row} working={working} /> },
            { key: 'shows', content: <Text size="small" color="color.text.subtle">{row.shows}</Text> },
          ],
        }))}
      />
    </Box>
  );
}

/**
 * Creating (one call, so no invented percentage) and then checking (one call per sample, so the count is real).
 * @param {{ work: 'creating' | 'checking', rows: any[], progress: { done: number, total: number }, where: string }} props
 */
function Working({ work, rows, progress: { done, total }, where }) {
  const slow = useSlow(8000);
  const creating = work === 'creating';
  const said = creating ? `Adding ${plural(rows.length, 'work item')} to ${where}. This takes a few seconds.` : `${plural(rows.length, 'work item')} ready in ${where}. ${done} of ${total} checks done.`;
  return (
    <Stack space="space.200" testId="actpath-sample-working">
      <Heading as="h2" size="small">{creating ? 'Creating your sample work items' : 'Checking the samples against the EU AI Act'}</Heading>
      <Stack space="space.075">
        <Text>{said}</Text>
        <ProgressBar isIndeterminate={creating} value={creating ? 0 : done / total}
          ariaLabel={creating ? 'Creating the sample work items' : `${done} of ${total} checks done`} />
        {slow ? <Text size="small" color="color.text.subtle">{creating ? 'Still working. Jira is taking longer than usual.' : SLOW_NOTE}</Text> : null}
      </Stack>
      <SampleTable rows={rows} working />
    </Stack>
  );
}

/** The one thing to do now. */
/** @param {{ next: any, isFirst: boolean }} props */
function NextStep({ next, isFirst }) {
  return (
    <Box xcss={card} testId="actpath-sample-next">
      {next ? (
        <Inline space="space.200" rowSpace="space.150" spread="space-between" alignBlock="center" shouldWrap>
          <Stack space="space.050">
            <Heading as="h3" size="xsmall">{`Next: ${next.title}`}</Heading>
            <Text>{next.shows}</Text>
            <Text size="small" color="color.text.subtle">
              {`On the work item, scroll down to EU AI Act check. It is already open.${isFirst ? ' A short guided tour starts there.' : ''}`}
            </Text>
            <Text size="small" color="color.text.subtle">If you do not see it, choose the apps icon under the title.</Text>
          </Stack>
          <LinkButton appearance="primary" href={issueUrl(next.key) ?? ''}>{`Open ${next.key}`}</LinkButton>
        </Inline>
      ) : (
        <Stack space="space.050">
          <Heading as="h3" size="xsmall">You have checked every sample that waited for you</Heading>
          <Text>Now try it on a work item of your own: describe what the AI does, who uses it and on whom. Then choose the apps icon under the title and EU AI Act check.</Text>
        </Stack>
      )}
    </Box>
  );
}

/** @param {{ onCreated: () => void, invoke?: (key: string, payload?: any) => Promise<any> }} props */
export function SampleData({ onCreated, invoke = bridgeInvoke }) {
  const [projects, setProjects] = useState(/** @type {any[] | null} */ (null));
  const [project, setProject] = useState(/** @type {string | null} */ (null));
  const [samples, setSamples] = useState(/** @type {any} */ (null));
  const [work, setWork] = useState(/** @type {'loading' | 'creating' | 'checking' | 'removing' | null} */ ('loading'));
  const [screen, setScreen] = useState(/** @type {'samples' | 'pick' | 'confirm'} */ ('samples'));
  const [showAll, setShowAll] = useState(false);
  const [problem, setProblem] = useState(/** @type {any} */ (null));
  const [removed, setRemoved] = useState(/** @type {any} */ (null));
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  // State updates arrive too late to stop a second click in the same moment, so this guards every write.
  const running = useRef(false);

  const call = async (key, payload, fallback) => {
    let reply;
    try { reply = await invoke(key, payload); } catch (error) { reply = bridgeErrorResponse(error); }
    return reply?.ok ? reply : { ...surfaceError(reply, fallback), ok: false, code: reply?.code };
  };
  const once = (run) => async () => {
    if (running.current) return;
    running.current = true;
    setProblem(null); setRemoved(null);
    try { await run(); } finally { running.current = false; setWork(null); }
  };

  const load = once(async () => {
    setWork('loading');
    const reply = await call('sampleProjects', {}, 'The project list did not load. Try again.');
    if (!reply.ok || !Array.isArray(reply.projects)) {
      setProblem({ message: 'The project list did not load. Try again.', ...reply, title: 'ActPath could not list your projects', retry: 'load' });
      return;
    }
    setProjects(reply.projects);
    setSamples(reply.samples ?? null);
    setProject(reply.samples?.projectKey ?? reply.projects[0]?.key ?? null);
  });
  useEffect(() => { load(); }, []);

  /** Check each sample in its own call, so every badge appears when its verdict is really there. */
  const check = async (made) => {
    const open = made.items.filter((item) => item.check);
    if (!open.length) return;
    setWork('checking');
    setProgress({ done: 0, total: open.length });
    const patch = (role, values) => setSamples((current) => ({
      ...current, items: current.items.map((item) => (item.role === role ? { ...item, ...values } : item)),
    }));
    await Promise.all(open.map(async ({ role }) => {
      const reply = await call('createSampleData', { projectKey: made.projectKey, role }, 'This check did not finish. Try again.');
      patch(role, reply.ok ? { check: false, verdict: reply.verdict, plainLabel: reply.plainLabel, question: reply.question, problem: null } : { problem: reply.message });
      setProgress((current) => ({ ...current, done: current.done + 1 }));
    }));
  };
  const create = once(async () => {
    setWork('creating');
    const reply = await call('createSampleData', { projectKey: project }, 'The samples were not created. Try again.');
    if (!reply.ok) {
      setProblem({
        ...reply, title: 'The sample work items were not created', retry: 'create',
        ...(reply.code === 'forge_timeout' ? { message: 'Jira took too long to answer. Some work items may be there already. Try again: ActPath finds them first and does not create them twice.' } : {}),
      });
      return;
    }
    setSamples(reply); setScreen('samples'); setShowAll(true);
    await check(reply);
    onCreated();
  });
  const finish = once(async () => {
    setSamples((current) => ({ ...current, items: current.items.map((item) => ({ ...item, problem: null })) }));
    await check(samples);
    onCreated();
  });
  const remove = once(async () => {
    setWork('removing');
    const reply = await call('resetSampleData', { projectKey: samples.projectKey, confirmed: true }, 'The samples were not removed. Try again.');
    if (!reply.ok) { setProblem({ ...reply, title: 'The sample work items were not removed', retry: 'remove' }); return; }
    setRemoved(reply); setSamples(null); setScreen('samples');
    onCreated();
  });

  const nameOf = (key) => { const found = (projects ?? []).find((p) => p.key === key); return found ? `${found.name} (${key})` : key; };
  const retry = { load, create, remove }[problem?.retry ?? ''];
  const busy = work !== null;
  const option = (p) => ({ label: `${p.name} (${p.key})`, value: p.key });
  const chosen = (projects ?? []).find((p) => p.key === project);

  let content;
  if (work === 'creating' || work === 'checking') {
    content = (
      <Working key={work} work={work} progress={progress} rows={work === 'creating' ? SAMPLE_GUIDE : sampleRows(samples.items)}
        where={nameOf(work === 'creating' ? project : samples.projectKey)} />
    );
  } else if (screen === 'confirm' && samples) {
    content = (
      <Stack space="space.200" testId="actpath-sample-confirm">
        <Stack space="space.075">
          <Heading as="h2" size="small">{`Remove the sample work items from ${nameOf(samples.projectKey)}?`}</Heading>
          <Text>ActPath deletes only the work items it created here, and only while they still have their sample label and title. A sample with sub-tasks stays, and your other work items are not touched. This cannot be undone.</Text>
        </Stack>
        <Inline space="space.100">
          <LoadingButton appearance="danger" isLoading={work === 'removing'} onClick={remove}>Remove the samples</LoadingButton>
          <Button appearance="subtle" isDisabled={busy} onClick={() => setScreen('samples')}>Keep them</Button>
        </Inline>
      </Stack>
    );
  } else if (samples && screen !== 'pick') {
    const counts = sampleCounts(samples.items);
    const unfinished = samples.items.filter((item) => item.check);
    const next = nextSample(samples.items);
    const missing = (samples.failed ?? []).filter(({ role }) => !samples.items.some((item) => item.role === role));
    content = (
      <Stack space="space.200" testId="actpath-sample-done">
        <Stack space="space.025">
          <Heading as="h2" size="small">{`Your sample work items are in ${nameOf(samples.projectKey)}`}</Heading>
          <Text size="small" color="color.text.subtle">{[`${counts.checked} checked`, ...(counts.waiting ? [`${counts.waiting} waiting for you`] : [])].join(', ')}</Text>
        </Stack>
        <NextStep next={next} isFirst={next?.role === SAMPLE_GUIDE[0].role} />
        {samples.failed?.length ? (
          <StateCard isInset tone="warning" title={`${plural(samples.failed.length, 'sample')} not ${missing.length === samples.failed.length ? 'created' : 'ready'}`}
            actions={missing.length ? <Button onClick={create}>Create what is missing</Button> : null}>
            {samples.failed.map((item) => <Text key={item.role}>{`${item.summary}: ${item.reason}`}</Text>)}
          </StateCard>
        ) : null}
        {unfinished.length ? (
          <StateCard isInset tone="warning" title={`${plural(unfinished.length, 'check')} did not finish`} actions={<Button onClick={finish}>Check again</Button>}>
            <Text>{unfinished.find((item) => item.problem)?.problem ?? 'The work items are there, but ActPath has not saved a verdict on them yet.'}</Text>
          </StateCard>
        ) : null}
        {showAll ? <SampleTable rows={sampleRows(samples.items)} /> : null}
        <Inline space="space.050" rowSpace="space.050" shouldWrap>
          <Button appearance="subtle" spacing="compact" iconBefore={showAll ? 'chevron-down' : 'chevron-right'} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Hide the samples' : `Show all ${counts.total} samples`}
          </Button>
          <Button appearance="subtle" spacing="compact" onClick={() => setScreen('pick')}>Use another project</Button>
          <Button appearance="subtle" spacing="compact" onClick={() => setScreen('confirm')}>Remove the samples</Button>
        </Inline>
      </Stack>
    );
  } else {
    content = (
      <Stack space="space.200">
        <Stack space="space.075">
          <Heading as="h2" size="small">Start here: see ActPath on sample work items</Heading>
          <Text>{`ActPath adds ${SAMPLE_PLAN.total} work items to a project you choose, from a hiring tool to a spam filter. ${SAMPLE_PLAN.checked} get a verdict while you watch, ${SAMPLE_PLAN.waiting} wait for you to check them, and one uses no AI.`}</Text>
        </Stack>
        {projects?.length === 0 ? (
          <StateCard isInset title="You need a project first" actions={<LinkButton href="/jira/projects">Open your projects</LinkButton>}>
            <Text>There is no project on this site where you can create work items. Create one, or ask an admin for access, then come back here.</Text>
          </StateCard>
        ) : (
          <Inline space="space.150" rowSpace="space.100" alignBlock="end" shouldWrap>
            <Stack space="space.050">
              <Label labelFor="actpath-sample-project">Project</Label>
              <Box xcss={picker}>
                <Select inputId="actpath-sample-project" options={(projects ?? []).map(option)} value={chosen ? option(chosen) : undefined}
                  placeholder={work === 'loading' ? 'Loading your projects…' : 'Choose a project'} isDisabled={busy || !projects}
                  onChange={(picked) => { setProject(picked?.value ?? null); setProblem(null); }} />
              </Box>
            </Stack>
            <Button appearance="primary" isDisabled={busy || !project} onClick={create}>Create sample work items</Button>
            {samples ? <Button appearance="subtle" onClick={() => setScreen('samples')}>Cancel</Button> : null}
          </Inline>
        )}
        <Text size="small" color="color.text.subtle">Each one carries the label actpath-sample. You can remove them here at any time, and your other work items are not touched.</Text>
      </Stack>
    );
  }

  return (
    <Box xcss={surface} testId="actpath-sample">
      <Stack space="space.200">
        {removed ? (
          <StateCard isInset tone={removed.skipped.length ? 'warning' : 'success'} title={`${plural(removed.deleted.length, 'sample work item')} removed`}>
            {removed.skipped.map((item) => (
              <Text key={item.role}>{item.key ? <Link href={issueUrl(item.key) ?? ''}>{item.key}</Link> : null}{`${item.key ? ' ' : ''}${item.summary}: ${item.reason}`}</Text>
            ))}
          </StateCard>
        ) : null}
        {content}
        {problem ? (
          <StateCard isInset tone="warning" title={problem.title}
            actions={problem.retryable !== false && retry ? <Button onClick={retry}>Try again</Button> : null}>
            <Text>{problem.message}</Text>
          </StateCard>
        ) : null}
      </Stack>
    </Box>
  );
}
