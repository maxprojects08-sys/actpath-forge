import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, DatePicker, Em, Heading, Inline, Label, Link, LoadingButton, Lozenge, Select, Text, xcss } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { INCIDENT_TYPES, INCIDENT_DISCLAIMER, countdown, dueDate, incidentEligibility } from '../../legal/incident-clock.js';
import { INCIDENT_QUOTES } from '../../legal/article-73.js';
import { ActionCard, ActionError, IconRow, Lines, Outcome } from './ActionCard.jsx';
import { useAction } from './useAction.js';
import { formatDate, plural } from './model.js';

const options = INCIDENT_TYPES.map((type) => ({ label: type.label, value: type.id }));
const deployerQuote = INCIDENT_QUOTES['26(5)'].text.match(/Where deployers have identified a serious incident,.*?of that incident\./)?.[0];

const practiceStyle = xcss({ backgroundColor: 'color.background.discovery', borderRadius: 'radius.medium', padding: 'space.150' });
const deadlineStyle = xcss({
  borderWidth: 'border.width', borderStyle: 'solid', borderColor: 'color.border.warning', borderRadius: 'radius.large',
  backgroundColor: 'color.background.warning', padding: 'space.150',
});
const row = xcss({ borderTopWidth: 'border.width', borderTopStyle: 'solid', borderTopColor: 'color.border', paddingBlock: 'space.100' });

/** @param {{saved: any, invoke?: (key: string, payload?: any) => Promise<any>}} props */
export function IncidentClock({ saved, invoke = bridgeInvoke }) {
  const role = incidentEligibility(saved);
  if (role === 'none') return null;
  if (role === 'deployer') {
    return (
      <ActionCard title="If a serious incident happens" testId="actpath-incident-deployer"
        hint="Deployers inform the provider first.">
        <Text size="small">
          {deployerQuote ? <Em>{`“${deployerQuote}”`}</Em> : null}{' '}
          <Link href={INCIDENT_QUOTES['26(5)'].url} openNewTab>Article 26(5) on EUR-Lex</Link>
        </Text>
        <Text size="small" color="color.text.subtle">{INCIDENT_DISCLAIMER}</Text>
      </ActionCard>
    );
  }
  return <ProviderClock saved={saved} invoke={invoke} />;
}

/** One report on the way: the Jira item, its legal date, and how long is left. */
function ReportRow({ report, today }) {
  const status = countdown(report, today);
  return (
    <Box xcss={row}>
      <Inline space="space.100" rowSpace="space.050" alignBlock="center" spread="space-between" shouldWrap>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Link href={`/browse/${report.key}`}>{report.key}</Link>
          {report.practice ? <Lozenge appearance="new">Practice run</Lozenge> : null}
        </Inline>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          {report.dueDate ? <Text size="small" color="color.text.subtle">{formatDate(report.dueDate) ?? report.dueDate}</Text> : null}
          <Lozenge appearance={report.done ? 'success' : status.urgent ? 'removed' : 'default'}>{status.text}</Lozenge>
        </Inline>
      </Inline>
    </Box>
  );
}

/** The state next to the title: overdue first, then open reports, then that this is still practice. */
function ClockBadge({ reports, today, practice }) {
  const open = reports.filter((report) => !report.done);
  const overdue = open.filter((report) => countdown(report, today).text === 'Overdue').length;
  if (overdue) return <Lozenge appearance="removed">{`${overdue} overdue`}</Lozenge>;
  if (open.length) return <Lozenge appearance="moved">{plural(open.length, 'open report')}</Lozenge>;
  return practice ? <Lozenge appearance="new">Practice only for now</Lozenge> : null;
}

function ProviderClock({ saved, invoke }) {
  const [data, setData] = useState(/** @type {any} */ (null));
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [type, setType] = useState('standard');
  const [requestId, setRequestId] = useState('');
  // Once a report was sent, the same form keeps its answers: a retry must repeat the same request, never a new one.
  const [locked, setLocked] = useState(false);
  const [created, setCreated] = useState(/** @type {any} */ (null));
  const submitting = useAction(requestId);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    let next;
    try {
      const reply = await invoke('incidentState');
      next = reply?.ok ? reply : { error: reply?.error ?? 'Could not read the incident reports.' };
    } catch { next = { error: 'Could not read the incident reports. Try again.' }; }
    if (ticket === latest.current) setData(next);
  }, [invoke]);
  useEffect(() => { load(); return () => { latest.current += 1; }; }, [load, saved]);

  const start = () => {
    setOpen(true);
    if (locked) return;
    setDay(data?.today ?? ''); setType('standard');
    setRequestId(globalThis.crypto.randomUUID()); setCreated(null);
  };
  const submit = async () => {
    setLocked(true);
    const reply = await submitting.run(async () => {
      const response = await invoke('incidentSubmit', { awarenessDate: day, type, requestId });
      return response?.ok && !response.report ? { ok: false } : response;
    }, {
      failed: 'Could not create the incident report. Retry this same form.',
      interrupted: 'Could not confirm creation. Retry this same form rather than opening a new one.',
    });
    if (!reply) return;
    setCreated(reply.report); setOpen(false); setLocked(false);
    // Jira's search may not index the link immediately. Keep the just-created report visible.
    await load();
  };

  const today = data?.today;
  const busy = submitting.kind === 'busy';
  const reports = [...(data?.reports ?? [])];
  if (created && !reports.some((item) => item.key === created.key)) reports.push(created);
  const applies = data?.appliesFrom ?? null;
  const chosen = INCIDENT_TYPES.find((item) => item.id === type);
  const due = dueDate(day, type);
  const practice = Boolean(applies && (applies > today || applies > day));

  return (
    <ActionCard title="Serious incident clock" testId="actpath-incident-clock"
      hint="Providers must report a serious incident to the market surveillance authority by a legal deadline (Article 73). ActPath works out the last day and tracks the report in Jira."
      aside={data && !data.error ? <ClockBadge reports={reports} today={today} practice={Boolean(applies && applies > today)} /> : null}>
      {data?.error ? <ActionError title="Incident reports unavailable" message={data.error} onRetry={load} /> : null}
      {reports.length ? (
        <Lines space="space.075">
          <Box>{reports.map((report) => <ReportRow key={report.key} report={report} today={today} />)}</Box>
          <Text size="small" color="color.text.subtle">Reported means the Jira report is Done; it does not verify delivery to the authority.</Text>
        </Lines>
      ) : null}
      {created ? (
        <Outcome title={`Report ${created.key} created`} testId="actpath-incident-created">
          <Text size="small">Send the report to the appropriate authority separately: ActPath does not notify anyone.</Text>
        </Outcome>
      ) : null}
      {open ? (
        <Lines space="space.150" testId="actpath-incident-form">
          {practice ? (
            <Box xcss={practiceStyle}>
              <IconRow glyph="flask" color="color.icon.discovery" label="Practice">
                <Lines space="space.025">
                  <Text weight="semibold">{`Practice run, the duty applies from ${formatDate(applies) ?? applies}.`}</Text>
                  <Text size="small">The report is marked as practice, so the team can rehearse the steps before the duty starts.</Text>
                </Lines>
              </IconRow>
            </Box>
          ) : null}
          {!applies ? <Text weight="medium">Check and save the system again first: the saved result has no dated Article 73 duty.</Text> : null}
          <Box>
            <Label labelFor="actpath-incident-date">When did you become aware?</Label>
            <DatePicker id="actpath-incident-date" name="actpath-incident-date" placeholder="Pick a day" value={day} maxDate={today} isDisabled={busy || locked} onChange={setDay} />
          </Box>
          <Box>
            <Label labelFor="actpath-incident-type">What happened?</Label>
            <Select inputId="actpath-incident-type" value={options.find((o) => o.value === type)} options={options} isDisabled={busy || locked} onChange={(option) => setType(option?.value ?? 'standard')} />
          </Box>
          {due ? (
            <Box xcss={deadlineStyle} testId="actpath-incident-deadline">
              <Lines>
                <Text size="small" weight="medium">Legal maximum date</Text>
                <Heading as="span" size="large">{formatDate(due) ?? due}</Heading>
                <Text size="small">
                  {`${chosen.days} days after you became aware. `}
                  <Link href={chosen.url} openNewTab>{`Article 73(${chosen.paragraph}) on EUR-Lex`}</Link>
                </Text>
                <Text size="small">Report promptly; the due date is the outer legal maximum, not a waiting period.</Text>
              </Lines>
            </Box>
          ) : null}
          <Text size="small" color="color.text.subtle">
            This creates a linked Jira report. It does not notify any authority. Check sector-specific rules before reporting:{' '}
            <Link href={INCIDENT_QUOTES['1'].url} openNewTab>Article 73(9)–(10)</Link>
          </Text>
          {submitting.kind === 'error' ? <ActionError title="Report not created" message={submitting.message} /> : null}
          <Inline space="space.100" shouldWrap>
            <LoadingButton appearance="primary" isLoading={busy} isDisabled={!due || day > today || !applies} onClick={submit}>{locked && !busy ? 'Retry same report' : 'Create linked report'}</LoadingButton>
            <Button appearance="subtle" isDisabled={busy} onClick={() => setOpen(false)}>{locked && !busy ? 'Close (keep this submission)' : 'Cancel'}</Button>
          </Inline>
        </Lines>
      ) : (
        <Inline><Button isDisabled={!data || Boolean(data.error)} onClick={start}>Report a serious incident</Button></Inline>
      )}
      <Text size="small" color="color.text.subtle">{INCIDENT_DISCLAIMER}</Text>
    </ActionCard>
  );
}
