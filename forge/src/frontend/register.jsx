// AI Act register (Jira and Confluence global pages): every AI system the teams have checked, across Jira work items and
// Confluence design pages, most serious first, with the query to find them again.
import React, { useCallback, useEffect, useState } from 'react';
import { MeasuredBox } from './components/MeasuredBox.jsx';
import { RegisterRiskChart } from './components/RegisterRiskChart.jsx';
import ForgeReconciler, {
  Box, Button, Code, DynamicTable, EmptyState, Heading, Inline, Label, Link, Lozenge, SectionMessage, Stack, Text, Textfield, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { ConfluenceCoverage } from './components/ConfluenceCoverage.jsx';
import { SetupCheckLink } from './components/SetupCheck.jsx';
import { JiraCoverage } from './components/JiraCoverage.jsx';
import { AuditBinder } from './components/AuditBinder.jsx';
import { GatePolicySummary } from './components/GatePolicy.jsx';
import { RegisterFeatures } from './features/RegisterFeatures.jsx';
import { gatePolicyFor } from '../gatePolicy.js';
import { bridgeErrorResponse, surfaceError } from './components/model.js';
import {
  DATA_NOTICE, ErrorState, ExportEvidence, LoadingState, displayLabel, filterRegisterRows, formatDate, plural, productSearchUrl, registerSummary, registerDeadlines, daysAway, riskRank, riskStyle, roleText, sortRegisterRows, SampleData, LawTimeline,
} from './components/index.js';

const tile = xcss({
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  borderRadius: 'radius.medium',
  padding: 'space.150',
  minWidth: '140px',
});

const HEAD = (first) => ({
  cells: [
    { key: 'item', content: first, isSortable: true },
    { key: 'risk', content: 'Risk', isSortable: true },
    { key: 'role', content: 'Role', isSortable: true },
    { key: 'asOf', content: 'Rules as of', isSortable: true },
    { key: 'next', content: 'Next duties start', isSortable: true },
    { key: 'checked', content: 'Checked', isSortable: true },
  ],
});

const REVIEW_TAG = {
  reviewed: { text: 'Reviewed', appearance: 'success' },
  stale: { text: 'Review out of date', appearance: 'moved' },
  unreviewed: { text: 'Needs review', appearance: 'removed' },
};

function riskCell(label, plainLabel, stale, review, gateSettings) {
  const style = riskStyle(displayLabel(label, plainLabel));
  const badge = <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>;
  const gated = gateSettings?.gateEnabled !== false && gatePolicyFor(gateSettings, label).review;
  const tag = review && (gated || review.state === 'reviewed' || review.state === 'stale') ? REVIEW_TAG[review.state] : null;
  if (!stale && !tag) return badge;
  return (
    <Inline space="space.050" shouldWrap>
      {badge}
      {/* Edited after the result was saved: the verdict may be out of date until someone saves it again. */}
      {stale ? <Lozenge appearance="moved">Edited since</Lozenge> : null}
      {tag ? <Lozenge appearance={tag.appearance}>{tag.text}</Lozenge> : null}
    </Inline>
  );
}

// In DynamicTable a cell's key is its sort value, so each key is what that column sorts by. It is also the React key
// of the cell, so the three dates carry a prefix: a system checked under today's rules has the same date in two columns.
const TODAY = new Date().toISOString().slice(0, 10);
const pad = (n) => String(n).padStart(2, '0');
function rowsFor(items, kind, gateSettings) {
  return sortRegisterRows(items).map((item) => {
    const name = kind === 'issue' ? `${item.key} ${item.summary ?? ''}` : (item.title || `Page ${item.id}`);
    return {
      key: kind === 'issue' ? item.key : item.id,
      cells: [
        {
          key: name.toLowerCase(),
          content: kind === 'issue'
            ? <Link href={`/browse/${item.key}`}>{name}</Link>
            : (item.url ? <Link href={item.url}>{name}</Link> : <Text>{name}</Text>),
        },
        { key: `${pad(riskRank(item.riskLabel))} ${item.nextDeadline ?? '9999'}`, content: riskCell(item.riskLabel, item.plainLabel, item.stale, item.review, gateSettings) },
        { key: item.role ?? 'zz', content: <Text>{item.role ? roleText(item.role) : 'Not confirmed'}</Text> },
        { key: `rules ${item.evaluatedAsOf ?? '0000-00-00'}`, content: <Text>{formatDate(item.evaluatedAsOf) ?? 'Unknown'}</Text> },
        { key: `next ${item.nextDeadline ?? '9999-12-31'}`, content: <Text>{item.nextDeadline
          ? `${formatDate(item.nextDeadline)}${item.nextDeadline < TODAY ? ' (passed, check again)' : ''}`
          : 'None upcoming'}</Text> },
        { key: `checked ${item.classifiedOn ?? '0000-00-00'}`, content: <Text>{formatDate(item.classifiedOn) ?? 'Unknown'}</Text> },
      ],
    };
  });
}

/** @param {{ title: string, source: any, kind: 'issue' | 'page', query: string | null, howTo: string, search?: string, gateSettings?: any, onRetry?: () => void }} props */
function SourceSection({ title, source, kind, query, howTo, search = '', gateSettings, onRetry }) {
  if (!source) return null;
  if (!source.ok && source.code === 'other_product') {
    return (
      <SectionMessage appearance="information" title={title} testId={`actpath-register-other-${kind}`}>
        <Stack space="space.100">
          <Text>{`${title} are listed in the ${kind === 'issue' ? 'Jira' : 'Confluence'} version of this register.`}</Text>
          {source.link ? <Link href={source.link}>{kind === 'issue' ? 'Open the register in Jira' : 'Open the register in Confluence'}</Link> : null}
        </Stack>
      </SectionMessage>
    );
  }
  if (!source.ok) {
    const problem = surfaceError(source, 'ActPath could not load these results. Try again.');
    return <ErrorState {...problem} title={`${title} could not be loaded`} onRetry={onRetry} />;
  }
  const all = kind === 'issue' ? source.issues : source.pages;
  const items = filterRegisterRows(all, search);
  const searchUrl = productSearchUrl(kind, query);
  const noun = kind === 'issue' ? 'work items' : 'pages';
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Heading as="h2" size="small">{title}</Heading>
        <Lozenge>{search.trim() ? `${items.length} of ${all?.length ?? 0}` : plural(items?.length ?? 0, kind === 'issue' ? 'work item' : 'page')}</Lozenge>
      </Inline>
      {items?.length ? (
        <DynamicTable head={HEAD(kind === 'issue' ? 'Work item' : 'Page')} rows={rowsFor(items, kind, gateSettings)} rowsPerPage={10} />
      ) : all?.length ? (
        <Text color="color.text.subtle">{`No ${noun} match “${search.trim()}”.`}</Text>
      ) : (
        <Stack space="space.100">
          <EmptyState header={`No ${noun} checked yet`} description={howTo} width="wide" />
          {kind === 'issue' ? <SetupCheckLink /> : null}
        </Stack>
      )}
      {query ? (
        <Inline space="space.100" shouldWrap alignBlock="center">
          <Text size="small" color="color.text.subtle">{'Find them again with '}<Code>{query}</Code></Text>
          {searchUrl && all?.length ? (
            <Link href={searchUrl} openNewTab>{kind === 'issue' ? 'Open in Jira search' : 'Open in Confluence search'}</Link>
          ) : null}
        </Inline>
      ) : null}
    </Stack>
  );
}

export function Register() {
  const [risk, setRisk] = useState(/** @type {string | null} */ (null));
  const [data, setData] = useState(/** @type {any} */ (null));
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (riskLabel) => {
    setLoading(true);
    try {
      setData(await invoke('registerList', riskLabel ? { riskLabel } : {}));
    } catch (error) {
      setData(bridgeErrorResponse(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(null); }, [load]);

  return (
    <RegisterView
      risk={risk}
      data={data}
      loading={loading}
      onChoose={(label) => { setRisk(label); load(label); }}
      onRetry={() => load(risk)}
    />
  );
}

/**
 * The register's page for a given load state, without data fetching (used by the panel and by the design preview).
 * @param {{ risk: string | null, data: any, loading: boolean, onChoose: (label: string | null) => void, onRetry: () => void }} props
 */
export function RegisterView({ risk, data, loading, onChoose, onRetry }) {
  const choose = onChoose;
  const [search, setSearch] = useState('');
  const summary = data?.ok ? registerSummary(data.jira, data.confluence) : { total: 0, levels: [] };
  const deadlines = data?.ok ? registerDeadlines(data.jira, data.confluence) : { next: null, passed: { count: 0, names: [] }, dated: 0 };
  const confluenceSection = data?.ok ? (
    <SourceSection
      title="Confluence pages"
      kind="page"
      source={data.confluence}
      query={risk ? `actpathRisk = "${risk}"` : (data.confluence?.cql ?? null)}
      howTo='Open a design page, use "EU AI Act check" in the byline and choose "Save to page".'
      search={search}
      onRetry={onRetry}
    />
  ) : null;

  return (
    <Stack space="space.300">
      <Stack space="space.075">
        {/* Jira already shows the page title above a global page; Confluence does not. */}
        {data?.home === 'confluence' ? <Heading as="h1" size="large">AI Act register</Heading> : null}
        <Text>Every AI system your teams have checked with ActPath, across Jira work items and Confluence design pages. Most serious first.</Text>
      </Stack>

      {data?.ok ? <RegisterFeatures data={data} risk={risk} onReload={onRetry} /> : null}

      {data?.ok && data.home !== 'confluence' && !risk ? <SampleData onCreated={onRetry} /> : null}

      {data?.ok && !risk && summary.total > 0 ? (
        <Inline space="space.150" shouldWrap>
          {summary.levels.map((level) => (
            <Box key={level.label} xcss={tile}>
              <Stack space="space.075">
                {/* In a Stack a Lozenge stretches to the tile's width; an Inline keeps it at its natural size. */}
                <Inline><Lozenge appearance={level.appearance} isBold>{level.short}</Lozenge></Inline>
                <Text size="large" weight="bold">{String(level.count)}</Text>
                <Text size="small" color="color.text.subtle">{level.meaning}</Text>
              </Stack>
            </Box>
          ))}
        </Inline>
      ) : null}

      {data?.ok && !risk && deadlines.dated > 0 ? (
        <Inline space="space.150" shouldWrap testId="actpath-register-deadlines">
          {deadlines.next ? (
            <Box xcss={tile}>
              <Stack space="space.075">
                <Text weight="medium">Next duties start</Text>
                <Text size="large" weight="bold">{daysAway(deadlines.next.days)}</Text>
                <Text size="small" color="color.text.subtle">
                  {`${formatDate(deadlines.next.date)} · ${plural(deadlines.next.count, 'system')}: ${deadlines.next.names.slice(0, 3).join(', ')}${deadlines.next.count > 3 ? '…' : ''}`}
                </Text>
              </Stack>
            </Box>
          ) : null}
          {deadlines.passed.count > 0 ? (
            <Box xcss={tile}>
              <Stack space="space.075">
                <Text weight="medium">Check again</Text>
                <Text size="large" weight="bold">{String(deadlines.passed.count)}</Text>
                <Text size="small" color="color.text.subtle">
                  {`Saved next date has passed, so those duties apply now: ${deadlines.passed.names.slice(0, 3).join(', ')}${deadlines.passed.count > 3 ? '…' : ''}`}
                </Text>
              </Stack>
            </Box>
          ) : null}
        </Inline>
      ) : null}

      {data?.ok && data.home !== 'confluence' && !loading && !risk ? <RegisterRiskChart rows={data.jira?.issues ?? []} /> : null}

      {data?.ok && !risk && !loading ? <LawTimeline jira={data.jira} confluence={data.confluence} today={TODAY} /> : null}

      <Inline space="space.075" shouldWrap alignBlock="center">
        <Text weight="medium">Show:</Text>
        <Button isSelected={!risk} onClick={() => choose(null)}>All</Button>
        {['PROHIBITED', 'HIGH-RISK', 'TRANSPARENCY', 'GPAI', 'NOT HIGH-RISK', 'MINIMAL', 'OUT OF SCOPE'].map((label) => (
          <Button key={label} isSelected={risk === label} onClick={() => choose(label)}>{riskStyle(label).short}</Button>
        ))}
        {/* The selected button is shown by colour only; say it in words too, for screen readers and low vision. */}
        <Text size="small" color="color.text.subtle" testId="actpath-register-filter">
          {risk ? `Showing ${riskStyle(risk).short} only` : 'Showing all levels'}
        </Text>
      </Inline>

      {data?.ok && summary.total > 0 ? <ExportEvidence key={risk ?? 'all'} riskLabel={risk} /> : null}
      {data?.ok && summary.total > 0 && !loading && data.gateSettings?.auditBinderEnabled === true ? (
        <AuditBinder key={risk ?? 'portfolio'} jira={data.jira} confluence={data.confluence} risk={risk} />
      ) : null}

      <Stack space="space.050">
        <Label labelFor="actpath-register-search">Search by name</Label>
        <Textfield
          id="actpath-register-search"
          name="search"
          placeholder="Work item key, summary or page title"
          value={search}
          onChange={(event) => setSearch(event?.target?.value ?? '')}
          width="large"
        />
      </Stack>

      {data?.ok && data.home === 'confluence' && !risk ? <ConfluenceCoverage /> : null}

      {loading ? <LoadingState label="Loading the register…" slowAfterMs={0} /> : null}
      {!loading && data && !data.ok ? (
        <ErrorState {...surfaceError(data, 'ActPath could not load the register. Try again.')}
          title="ActPath could not load the register" onRetry={onRetry} />
      ) : null}
      {!loading && data?.ok ? (
        <Stack space="space.400">
          {data.home === 'confluence' ? confluenceSection : null}
          <SourceSection
            title="Jira work items"
            kind="issue"
            source={data.jira}
            query={data.jira?.jql ?? null}
            howTo='Open a work item that describes an AI system, run "EU AI Act check" and choose "Save to work item".'
            search={search}
            gateSettings={data.gateSettings}
            onRetry={onRetry}
          />
          {data.home === 'jira' && !risk ? <JiraCoverage /> : null}
          {data.home === 'confluence' ? null : confluenceSection}
        </Stack>
      ) : null}

      {/* Reference for admins: the systems, their dates and their tables come first. */}
      {data?.ok && !loading && !risk ? <GatePolicySummary settings={data.gateSettings} /> : null}
      <MeasuredBox />
      <Stack space="space.050">
        <Text size="small" color="color.text.subtle">Legal information, not legal advice. Each result links to the exact articles on EUR-Lex.</Text>
        <Text size="small" color="color.text.subtle">{DATA_NOTICE}</Text>
      </Stack>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Register />
  </React.StrictMode>,
);
