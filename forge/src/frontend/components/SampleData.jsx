// "Start here" in the AI Act register: puts sample work items in a project the user picks, checks some of them while
// the user watches, and then points at one next step. Comes back as "your samples are here" on later visits.
import React, { useEffect, useRef, useState } from 'react';
import {
  Box, Button, DynamicTable, Heading, Inline, Label, Link, LinkButton, Lozenge, ProgressBar, SectionMessage, SectionMessageAction, Select, Spinner, Stack, Text, xcss,
} from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { bridgeErrorResponse, plural, surfaceError } from './model.js';
import { RiskLozenge } from './RiskBadge.jsx';
import { SAMPLE_COUNT, issueUrl, nextSample, sampleCounts, sampleRows } from './sampleGuide.js';

const surface = xcss({
  backgroundColor: 'color.background.information',
  borderColor: 'color.border.information',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.250',
});
const card = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.200',
});
const picker = xcss({ width: '320px' });

const HEAD = {
  cells: [
    { key: 'item', content: 'Work item', width: 34 },
    { key: 'result', content: 'Result', width: 20 },
    { key: 'shows', content: 'What it shows', width: 46 },
  ],
};

/** @param {{ row: any, working: boolean }} props */
function ResultCell({ row, working }) {
  if (row.verdict) return <RiskLozenge label={row.verdict} plainLabel={row.plainLabel} />;
  if (row.check && working && !row.problem) {
    return <Inline space="space.075" alignBlock="center"><Spinner size="small" label={`Checking ${row.title}`} /><Text size="small">Checking…</Text></Inline>;
  }
  if (row.question) return <Lozenge appearance="inprogress">Needs your answer</Lozenge>;
  if (row.check) return <Lozenge appearance="moved">Check did not finish</Lozenge>;
  return <Lozenge appearance={row.role === 'payrollExport' ? 'default' : 'inprogress'}>{row.waiting ?? 'Not checked yet'}</Lozenge>;
}

/** @param {{ items: any[], working?: boolean }} props */
function SampleTable({ items, working = false }) {
  return (
    <DynamicTable
      head={HEAD}
      rows={sampleRows(items).map((row) => ({
        key: row.role,
        cells: [
          { key: 'item', content: <Link href={issueUrl(row.key) ?? ''}>{`${row.key} ${row.title}`}</Link> },
          { key: 'result', content: <ResultCell row={row} working={working} /> },
          { key: 'shows', content: <Text size="small">{row.shows}</Text> },
        ],
      }))}
    />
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
      setProblem({ message: 'The project list did not load. Try again.', ...reply, title: reply.title ?? 'ActPath could not list your projects', retry: 'load' });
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
        ...reply, title: reply.title ?? 'The sample work items were not created', retry: 'create',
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
    if (!reply.ok) { setProblem({ ...reply, title: reply.title ?? 'The sample work items were not removed', retry: 'remove' }); return; }
    setRemoved(reply); setSamples(null); setScreen('samples');
    onCreated();
  });

  const nameOf = (key) => { const found = (projects ?? []).find((p) => p.key === key); return found ? `${found.name} (${key})` : key; };
  const retry = { load, create, remove }[problem?.retry ?? ''];
  const alert = problem ? (
    <SectionMessage appearance="warning" title={problem.title}
      actions={problem.retryable !== false && retry ? [<SectionMessageAction key="retry" onClick={retry}>Try again</SectionMessageAction>] : undefined}>
      <Text>{problem.message}</Text>
    </SectionMessage>
  ) : null;

  const busy = work !== null;
  const option = (p) => ({ label: `${p.name} (${p.key})`, value: p.key });
  const chosen = (projects ?? []).find((p) => p.key === project);
  const counts = samples ? sampleCounts(samples.items) : null;
  const next = samples ? nextSample(samples.items) : null;

  let content;
  if (work === 'creating' || work === 'checking') {
    const { done, total } = progress;
    content = (
      <Stack space="space.200" testId="actpath-sample-working">
        <Heading as="h2" size="small">{work === 'creating' ? 'Creating your sample work items' : 'Checking the samples against the EU AI Act'}</Heading>
        <Stack space="space.075">
          <Text>{work === 'creating'
            ? `ActPath is adding ${SAMPLE_COUNT} work items to ${nameOf(project)}. This takes a few seconds.`
            : `${plural(samples.items.length, 'work item')} ready in ${nameOf(samples.projectKey)}. ${done} of ${total} checks done.`}</Text>
          <ProgressBar isIndeterminate={work === 'creating'} value={work === 'creating' ? 0 : done / total}
            ariaLabel={work === 'creating' ? 'Creating the sample work items' : `${done} of ${total} checks done`} />
        </Stack>
        {work === 'checking' ? <Box xcss={card}><SampleTable items={samples.items} working /></Box> : null}
      </Stack>
    );
  } else if (screen === 'confirm' && samples) {
    content = (
      <Stack space="space.200" testId="actpath-sample-confirm">
        <Heading as="h2" size="small">{`Remove the sample work items from ${nameOf(samples.projectKey)}?`}</Heading>
        <Stack space="space.075">
          <Text>ActPath deletes only the work items it created here, and only if they still have their sample label and title. Your other work items are not touched. A sample with sub-tasks stays.</Text>
          <Text>This cannot be undone.</Text>
        </Stack>
        <Inline space="space.100">
          <Button appearance="danger" isDisabled={busy} onClick={remove}>{work === 'removing' ? 'Removing…' : 'Remove the samples'}</Button>
          <Button appearance="subtle" isDisabled={busy} onClick={() => setScreen('samples')}>Keep them</Button>
        </Inline>
      </Stack>
    );
  } else if (samples && screen !== 'pick') {
    const unfinished = samples.items.filter((item) => item.check);
    content = (
      <Stack space="space.200" testId="actpath-sample-done">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Heading as="h2" size="small">{`Your sample work items are in ${nameOf(samples.projectKey)}`}</Heading>
          {counts.checked ? <Lozenge appearance="success">{`${counts.checked} checked`}</Lozenge> : null}
          {counts.waiting ? <Lozenge appearance="inprogress">{`${counts.waiting} waiting for you`}</Lozenge> : null}
        </Inline>
        <Box xcss={card}>
          {next ? (
            <Inline space="space.200" rowSpace="space.150" spread="space-between" alignBlock="center" shouldWrap>
              <Stack space="space.050">
                <Text weight="medium">{`Next: ${next.title}`}</Text>
                <Text>{next.shows}</Text>
                <Text size="small" color="color.text.subtle">On the work item, choose Apps next to the title, then EU AI Act check. A short tour takes it from there.</Text>
              </Stack>
              <LinkButton appearance="primary" href={issueUrl(next.key) ?? ''}>{`Open ${next.key}`}</LinkButton>
            </Inline>
          ) : (
            <Stack space="space.050">
              <Text weight="medium">You have checked every sample that waited for you</Text>
              <Text>The systems are in the register below, most serious first. Choose Export evidence (CSV) for a file an auditor can check.</Text>
            </Stack>
          )}
        </Box>
        {samples.failed?.length ? (
          <SectionMessage appearance="warning" title={`${plural(samples.failed.length, 'sample')} not created`}
            actions={[<SectionMessageAction key="retry" onClick={create}>Try again</SectionMessageAction>]}>
            <Stack space="space.050">{samples.failed.map((item) => <Text key={item.role}>{`${item.summary}: ${item.reason}`}</Text>)}</Stack>
          </SectionMessage>
        ) : null}
        {unfinished.length ? (
          <SectionMessage appearance="warning" title={`${plural(unfinished.length, 'check')} did not finish`}
            actions={[<SectionMessageAction key="retry" onClick={finish}>Check again</SectionMessageAction>]}>
            <Text>{unfinished.find((item) => item.problem)?.problem ?? 'The work items are there, but ActPath has not saved a verdict on them yet.'}</Text>
          </SectionMessage>
        ) : null}
        {showAll ? <Box xcss={card}><SampleTable items={samples.items} /></Box> : null}
        <Inline space="space.050" shouldWrap>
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
          <Text>{`ActPath adds ${SAMPLE_COUNT} work items to a project you choose, from a hiring tool to a spam filter. It checks four of them against the EU AI Act while you watch. Two wait for you: one that nobody has checked, and one that needs your answer.`}</Text>
        </Stack>
        {projects?.length === 0 ? (
          <SectionMessage appearance="information" title="You need a project first">
            <Stack space="space.075">
              <Text>There is no project on this site where you can create work items. Create one, or ask an admin for access, then come back here.</Text>
              <Link href="/jira/projects">Open your projects</Link>
            </Stack>
          </SectionMessage>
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
        {content}
        {alert}
        {removed ? (
          <SectionMessage appearance={removed.skipped.length ? 'warning' : 'success'} title={`${plural(removed.deleted.length, 'sample work item')} removed`}>
            {removed.skipped.length
              ? <Stack space="space.050">{removed.skipped.map((item) => <Text key={item.role}>{`${item.key ? `${item.key} ` : ''}${item.summary}: ${item.reason}`}</Text>)}</Stack>
              : <Text>Nothing else was changed.</Text>}
          </SectionMessage>
        ) : null}
      </Stack>
    </Box>
  );
}
