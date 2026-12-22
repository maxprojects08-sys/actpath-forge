// AI Act register (Jira and Confluence global pages): every AI system the teams have checked, across Jira work items and
// Confluence design pages. The figures first, then the systems, then what changes and when.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Code, Heading, Icon, Inline, Label, Link, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, Textfield, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { AuditBinder } from './components/AuditBinder.jsx';
import { ConfluenceCoverage } from './components/ConfluenceCoverage.jsx';
import { JiraCoverage } from './components/JiraCoverage.jsx';
import { Line } from './components/Line.jsx';
import { MeasuredBox } from './components/MeasuredBox.jsx';
import { figureWidth, RegisterFigures } from './components/RegisterFigures.jsx';
import { RegisterPolicy } from './components/RegisterPolicy.jsx';
import { RegisterRiskChart } from './components/RegisterRiskChart.jsx';
import { RegisterTable } from './components/RegisterTable.jsx';
import { SetupCheckLink } from './components/SetupCheck.jsx';
import { RegisterFeatures } from './features/RegisterFeatures.jsx';
import {
  emptyRegister, filterRows, filterWords, levelName, levelOf, loadProblem, mergeRows, nextDuties, registerFigures, registerIsCut, registerRows, savedSearches, sourceNotes, storedLevel,
} from './components/registerModel.js';
import {
  bridgeErrorResponse, DATA_NOTICE, ErrorState, ExportEvidence, FactTile, LawTimeline, riskStyle, SampleData, Section,
} from './components/index.js';

const TODAY = new Date().toISOString().slice(0, 10);

const searchBox = xcss({ width: '320px', maxWidth: '100%' });
const panel = xcss({ width: '100%', paddingBlockStart: 'space.200' });
const rest = xcss({ width: '100%' });
// Puts a small icon in the middle of the first line of the text next to it.
const firstLine = xcss({ paddingBlockStart: 'space.050' });
const ghostTile = xcss({ backgroundColor: 'color.skeleton', borderRadius: 'radius.large', width: figureWidth(5), height: '96px', flexGrow: 1 });
const ghostRow = xcss({ backgroundColor: 'color.skeleton', borderRadius: 'radius.small', height: '32px' });

/** Loads the register, and one risk level again when a list was too long to hold all of it. */
export function Register() {
  const [data, setData] = useState(/** @type {any} */ (null));
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState(/** @type {any} */ (null));
  const [level, setLevel] = useState(/** @type {{ label: string, loading: boolean, data: any } | null} */ (null));
  const asked = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setProblem(null);
    const answer = /** @type {any} */ (await invoke('registerList', {}).catch(bridgeErrorResponse));
    // A reload that fails keeps what is already on screen.
    setData((before) => (answer?.ok || !before?.ok ? answer : before));
    setProblem(answer?.ok ? null : answer);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const choose = useCallback(async (label) => {
    const turn = asked.current += 1;
    if (!label || !registerIsCut(data)) { setLevel(null); return; }
    setLevel({ label, loading: true, data: null });
    const answer = /** @type {any} */ (await invoke('registerList', { riskLabel: storedLevel(label) }).catch(bridgeErrorResponse));
    if (turn === asked.current) setLevel({ label, loading: false, data: answer });
  }, [data]);

  return <RegisterView data={data} loading={loading} problem={problem} level={level} onChoose={choose} onRetry={load} />;
}

/** The first load: the page's own layout in grey, so nothing jumps when the register arrives. */
function RegisterLoading() {
  return (
    <Stack space="space.300" testId="actpath-loading">
      <Inline space="space.100" alignBlock="center">
        <Spinner size="medium" label="Loading the register" />
        <Line>Reading the saved checks in Jira and Confluence…</Line>
      </Inline>
      <Inline space="space.100" rowSpace="space.100" shouldWrap>
        {['a', 'b', 'c', 'd', 'e'].map((id) => <Box key={id} xcss={ghostTile} />)}
      </Inline>
      <Stack space="space.100">
        {['a', 'b', 'c', 'd', 'e', 'f'].map((id) => <Box key={id} xcss={ghostRow} />)}
      </Stack>
    </Stack>
  );
}

/**
 * One quiet line about something that is missing, with its way out.
 * @param {{ isWarning?: boolean, text: string, links?: { href: string, text: string }[], isExternal?: boolean, onRetry?: () => void, testId?: string }} props
 */
function Note({ isWarning = false, text, links = [], isExternal = false, onRetry, testId }) {
  return (
    <Inline space="space.100" alignBlock="start" testId={testId}>
      <Box xcss={firstLine}>
        <Icon glyph={isWarning ? 'status-warning' : 'status-information'} size="small" label={isWarning ? 'Warning' : 'Note'}
          color={isWarning ? 'color.icon.warning' : 'color.icon.information'} />
      </Box>
      <Box xcss={rest}>
        <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
          <Line>{text}</Line>
          {links.map((link) => <Line key={link.href}><Link href={link.href} openNewTab={isExternal}>{link.text}</Link></Line>)}
          {onRetry ? <Button appearance="subtle" spacing="compact" onClick={onRetry}>Try again</Button> : null}
        </Inline>
      </Box>
    </Inline>
  );
}

/** What the register could not read. */
function SourceNotes({ data, onRetry }) {
  return sourceNotes(data).map((note) => (
    <Note key={note.id} isWarning={note.kind === 'failed'} text={note.text} links={note.links} isExternal={note.kind === 'cut'}
      onRetry={note.retry ? onRetry : undefined} testId={`actpath-register-note-${note.id}`} />
  ));
}

const STEPS = {
  jira: [
    ['Open a work item', 'One that describes an AI feature: what it does and on whom.'],
    ['Run "EU AI Act check"', 'ActPath reads the text and asks when a fact is missing.'],
    ['Choose "Save to work item"', 'The system then appears in this register.'],
  ],
  confluence: [
    ['Open a design page', 'One that describes an AI feature: what it does and on whom.'],
    ['Use "EU AI Act check"', 'It is in the line under the page title.'],
    ['Choose "Save to page"', 'The system then appears in this register.'],
  ],
};

/** A register nobody has saved a result to: what will be here and how to get there. */
function EmptyRegister({ which, isConfluence }) {
  const what = { both: 'AI systems', jira: 'work items', confluence: 'pages' }[which];
  return (
    <Section title={`No ${what} checked yet`} level="h2" size="small" testId="actpath-register-empty"
      hint="Each AI system your team checks appears here with its risk level, your role, the next date and the review it still needs.">
      <Inline space="space.100" rowSpace="space.100" alignBlock="stretch" shouldWrap>
        {STEPS[isConfluence ? 'confluence' : 'jira'].map(([title, detail], index) => <FactTile key={title} label={`Step ${index + 1}`} value={title} note={detail} />)}
      </Inline>
      {isConfluence ? null : <SetupCheckLink />}
    </Section>
  );
}

/** The searches that find the saved results in Jira and Confluence themselves, in one quiet place. */
function SavedSearches({ data, filter }) {
  const searches = savedSearches(data, filter);
  if (!searches.length) return null;
  return (
    <Stack space="space.050" testId="actpath-register-searches">
      {searches.map((search) => (
        <Inline key={search.id} space="space.075" rowSpace="space.025" shouldWrap>
          <Line size="small" color="color.text.subtle">{`${search.label}: `}<Code>{search.query}</Code></Line>
          <Line size="small"><Link href={search.href} openNewTab>{search.text}</Link></Line>
        </Inline>
      ))}
    </Stack>
  );
}

/**
 * The register's page for a given load state, without data fetching (used by the page and by the design preview).
 * `level` holds the answer for one risk level when the whole list was too long; `openOn` is the filter the page opens with.
 * @param {{ data: any, loading: boolean, openOn?: string, problem?: any, level?: any, onChoose?: (label: string | null) => void, onRetry?: () => void }} props
 */
export function RegisterView({ data, loading, openOn = 'all', problem = null, level = null, onChoose, onRetry }) {
  const [filter, setFilter] = useState(openOn);
  const [search, setSearch] = useState('');
  const started = useRef(false);

  const ready = Boolean(data?.ok);
  const isConfluence = data?.home === 'confluence';
  const rows = ready ? registerRows(data, TODAY) : [];
  const empty = ready ? emptyRegister(data) : null;
  const cut = registerIsCut(data);
  const next = nextDuties(rows, TODAY)?.date ?? null;
  const riskLevel = levelOf(filter);
  const choose = (value) => { setFilter(value); onChoose?.(levelOf(value)); };

  // The rows of one risk level that were asked for on top of the ones already read, without repeating any.
  const more = level?.label === filter && level.data?.ok ? registerRows({ gateSettings: data?.gateSettings, ...level.data }, TODAY) : [];
  const all = more.length ? mergeRows(rows, more) : rows;
  const shown = filterRows(all, { filter, search, next });

  // The examples stay in reach once they were started here, so their result does not vanish when the register fills up.
  const noWorkItems = ready && !isConfluence && data.jira?.ok && !(data.jira.issues ?? []).length;
  if (noWorkItems) started.current = true;
  const startHere = ready && !isConfluence && started.current;
  const nothingRead = ready && !data.jira?.ok && !data.confluence?.ok;
  // The search for work nobody checked, one place for both products. "X-ray my backlog" replaces JiraCoverage: only this line changes.
  const coverage = isConfluence ? <ConfluenceCoverage /> : <JiraCoverage />;
  const tabs = !rows.length ? [] : [
    { title: 'What changes and when', content: <LawTimeline rows={rows} today={TODAY} /> },
    { title: 'Not checked yet', content: coverage },
    { title: 'Review rules', content: <RegisterPolicy settings={data.gateSettings} /> },
    { title: 'How accurate is it?', content: <MeasuredBox isOpen /> },
    ...(isConfluence || startHere ? [] : [{ title: 'Sample data', content: <SampleData onCreated={onRetry} /> }]),
  ];

  return (
    <Stack space="space.300">
      <Stack space="space.075">
        {/* Jira already shows the page title above a global page; Confluence does not. */}
        {isConfluence ? <Heading as="h1" size="large">AI Act register</Heading> : null}
        <Text>Every AI system your teams have checked with ActPath, across Jira work items and Confluence design pages.</Text>
      </Stack>

      {ready ? <RegisterFeatures data={data} risk={riskLevel} onReload={onRetry} /> : null}
      {startHere ? <SampleData onCreated={onRetry} /> : null}

      {!ready && loading ? <RegisterLoading /> : null}
      {!loading && data && !ready ? (
        <ErrorState {...loadProblem(data)} title="ActPath could not load the register" onRetry={onRetry} />
      ) : null}
      {ready && problem && !loading ? (
        <Note isWarning text={['The register could not be loaded again, so this is how it was before.', loadProblem(problem).retryable ? null : loadProblem(problem).message].filter(Boolean).join(' ')}
          onRetry={onRetry} testId="actpath-register-not-refreshed" />
      ) : null}

      {rows.length ? (
        <>
          <RegisterFigures figures={registerFigures(data, rows, TODAY)} filter={filter} onFilter={choose} />
          <Section title="AI systems" level="h2" size="small" testId="actpath-register-systems"
            aside={loading || level?.loading ? <Inline space="space.050" alignBlock="center"><Spinner size="small" label="Updating the register" /><Line size="small" color="color.text.subtle">Updating…</Line></Inline> : null}>
            <Stack space="space.200">
              <RegisterRiskChart rows={rows} filter={filter} onFilter={choose} isCut={cut} />
              <ExportEvidence riskLabel={storedLevel(riskLevel)}
                scope={riskLevel ? `only systems marked ${levelName(riskLevel)}` : cut ? `only the ${rows.length} systems read here` : rows.length === 1 ? 'the one system here' : `all ${rows.length} systems`}
                binder={data.gateSettings?.auditBinderEnabled === true
                  ? <AuditBinder key={riskLevel ?? 'portfolio'} jira={data.jira} confluence={data.confluence} risk={storedLevel(riskLevel)} /> : null}>
                <Box xcss={searchBox}>
                  <Stack space="space.050">
                    <Label labelFor="actpath-register-search">Search by name</Label>
                    <Textfield id="actpath-register-search" name="search" placeholder="Work item key, summary or page title" value={search}
                      onChange={(event) => setSearch(event?.target?.value ?? '')} />
                  </Stack>
                </Box>
              </ExportEvidence>
              <SourceNotes data={data} onRetry={onRetry} />
              {level?.label === filter && level.data && !level.data.ok ? (
                <Note isWarning text={`The full ${riskStyle(filter).short} list could not be loaded, so this shows the systems read before.`} onRetry={() => choose(filter)} />
              ) : null}
              <Stack space="space.100">
                <Inline space="space.100" alignBlock="center" shouldWrap>
                  <Text weight="medium" testId="actpath-register-filter">{filterWords({ filter, search, shown: shown.length, total: all.length, next, cut })}</Text>
                  {filter !== 'all' || search.trim() ? <Button appearance="subtle" spacing="compact" onClick={() => { choose('all'); setSearch(''); }}>Show all</Button> : null}
                </Inline>
                {shown.length ? <RegisterTable key={`${filter} ${search}`} rows={shown} /> : null}
              </Stack>
              <SavedSearches data={data} filter={filter} />
            </Stack>
          </Section>
          <Box>
            <Tabs id="actpath-register-tabs">
              <TabList>{tabs.map(({ title }) => <Tab key={title}>{title}</Tab>)}</TabList>
              {tabs.map(({ title, content }) => <TabPanel key={title}><Box xcss={panel}>{content}</Box></TabPanel>)}
            </Tabs>
          </Box>
        </>
      ) : null}

      {empty ? (
        <>
          <EmptyRegister which={empty} isConfluence={isConfluence} />
          <SourceNotes data={data} onRetry={onRetry} />
          {coverage}
          <MeasuredBox />
        </>
      ) : null}
      {nothingRead ? <SourceNotes data={data} onRetry={onRetry} /> : null}

      <Stack space="space.050">
        <Line size="small" color="color.text.subtle">Legal information, not legal advice. Each result links to the exact articles on EUR-Lex.</Line>
        <Line size="small" color="color.text.subtle">{DATA_NOTICE}</Line>
      </Stack>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Register />
  </React.StrictMode>,
);
