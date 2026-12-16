import React, { useCallback, useEffect, useState } from 'react';
import { Button, DatePicker, Inline, Label, Link, LinkButton, Lozenge, SectionMessage, Select, Stack, Text } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { INCIDENT_TYPES, INCIDENT_DISCLAIMER, countdown, dueDate, incidentEligibility } from '../../legal/incident-clock.js';
import { INCIDENT_QUOTES } from '../../legal/article-73.js';
import { formatDate } from './model.js';

const options = INCIDENT_TYPES.map((type) => ({ label: type.label, value: type.id }));
const deployerQuote = INCIDENT_QUOTES['26(5)'].text.match(/Where deployers have identified a serious incident,.*?of that incident\./)?.[0];

/** @param {{saved: any, invoke?: (key: string, payload?: any) => Promise<any>}} props */
export function IncidentClock({ saved, invoke = bridgeInvoke }) {
  const role = incidentEligibility(saved);
  const [data, setData] = useState(/** @type {any} */ (null));
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [type, setType] = useState('standard');
  const [requestId, setRequestId] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(/** @type {any} */ (null));
  const load = useCallback(async () => {
    try {
      const reply = await invoke('incidentState');
      setData(reply?.ok ? reply : { error: reply?.error ?? 'Could not read the incident reports.' });
    } catch { setData({ error: 'Could not read the incident reports. Try again.' }); }
  }, [invoke]);
  useEffect(() => {
    if (role === 'provider') load();
    else setData(null);
  }, [load, role, saved]);
  if (role === 'none') return null;
  if (role === 'deployer') return (
    <Text size="small">
      Deployers inform the provider first ({<Link href={INCIDENT_QUOTES['26(5)'].url} openNewTab>Article 26(5)</Link>}).
      {deployerQuote ? ` “${deployerQuote}”` : ''} {INCIDENT_DISCLAIMER}
    </Text>
  );

  const start = () => {
    setOpen(true);
    if (locked) return;
    setDay(data?.today ?? ''); setType('standard');
    setRequestId(globalThis.crypto.randomUUID()); setLocked(false); setError(''); setCreated(null);
  };
  const submit = async () => {
    setBusy(true); setLocked(true); setError('');
    try {
      const response = await invoke('incidentSubmit', { awarenessDate: day, type, requestId });
      if (response?.ok && response.report) {
        setCreated(response.report); setOpen(false); setLocked(false);
        // Jira's search may not index the link immediately. Keep the just-created report visible.
        await load();
      } else setError(response?.error ?? 'Could not create the incident report. Retry this same form.');
    } catch { setError('Could not confirm creation. Retry this same form rather than opening a new one.'); }
    finally { setBusy(false); }
  };
  const reports = [...(data?.reports ?? [])];
  if (created && !reports.some((item) => item.key === created.key)) reports.push(created);
  const due = dueDate(day, type);
  const practice = Boolean(data?.appliesFrom && (data.appliesFrom > data.today || data.appliesFrom > day));
  return (
    <Stack space="space.100" testId="actpath-incident-clock">
      {data?.error ? <SectionMessage title="Incident reports unavailable" appearance="warning"><Text>{data.error}</Text><Button onClick={load}>Try again</Button></SectionMessage> : null}
      {!open ? <Button appearance="subtle" isDisabled={!data || Boolean(data.error)} onClick={start}>Report a serious incident</Button> : (
        <SectionMessage title="Report a serious incident" appearance="information">
          <Stack space="space.100">
            {practice ? <Text weight="medium">{`Practice run, the duty applies from ${formatDate(data.appliesFrom) ?? data.appliesFrom}.`}</Text> : null}
            {!data?.appliesFrom ? <Text>Check and save the system again first: the saved result has no dated Article 73 duty.</Text> : null}
            <Text>This creates a linked Jira report. It does not notify any authority. Report promptly; the due date is the outer legal maximum, not a waiting period. Check sector-specific rules before reporting.</Text>
            <Inline><LinkButton href={INCIDENT_QUOTES['1'].url} target="_blank">Article 73(9)–(10)</LinkButton></Inline>
            <Label labelFor="actpath-incident-date">When did you become aware?</Label>
            <DatePicker id="actpath-incident-date" name="actpath-incident-date" value={day} maxDate={data?.today} isDisabled={busy || locked} onChange={setDay} />
            <Label labelFor="actpath-incident-type">Incident type</Label>
            <Select inputId="actpath-incident-type" value={options.find((o) => o.value === type)} options={options} isDisabled={busy || locked} onChange={(option) => setType(option?.value ?? 'standard')} />
            {due ? <Stack space="space.075">
              <Text>{`Legal maximum date: ${formatDate(due) ?? due}.`}</Text>
              <Inline><LinkButton href={INCIDENT_TYPES.find((item) => item.id === type)?.url ?? INCIDENT_QUOTES['1'].url} target="_blank">Article 73 on EUR-Lex</LinkButton></Inline>
            </Stack> : null}
            {error ? <Text color="color.text.danger">{error}</Text> : null}
            <Inline space="space.100">
              <Button appearance="primary" isDisabled={busy || !due || day > data?.today || !data?.appliesFrom} onClick={submit}>{busy ? 'Creating…' : locked ? 'Retry same report' : 'Create linked report'}</Button>
              <Button appearance="subtle" isDisabled={busy} onClick={() => setOpen(false)}>{locked ? 'Close (keep this submission)' : 'Cancel'}</Button>
            </Inline>
          </Stack>
        </SectionMessage>
      )}
      {created ? <Text>{`Created ${created.key}. Send the report to the appropriate authority separately.`}</Text> : null}
      {reports.length ? <Stack space="space.075">
        <Text weight="medium">Serious incident reports</Text>
        {reports.map((report) => {
          const status = countdown(report, data?.today);
          return <Inline key={report.key} space="space.100" alignBlock="center" shouldWrap>
            <LinkButton href={`/browse/${report.key}`}>{report.key}</LinkButton>
            {report.practice ? <Lozenge>Practice run</Lozenge> : null}
            <Lozenge appearance={report.done ? 'success' : status.urgent ? 'removed' : 'default'}>{status.text}</Lozenge>
            {report.dueDate ? <Text size="small">{formatDate(report.dueDate) ?? report.dueDate}</Text> : null}
          </Inline>;
        })}
        <Text size="small">Reported means the Jira report is Done; it does not verify delivery to the authority.</Text>
      </Stack> : null}
      <Text size="small" color="color.text.subtle">{INCIDENT_DISCLAIMER}</Text>
    </Stack>
  );
}
