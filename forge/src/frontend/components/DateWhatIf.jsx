import React, { useState } from 'react';
import { Button, DatePicker, Inline, Label, SectionMessage, Stack, Text } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { DutyList } from './DutyList.jsx';
import { RiskLozenge } from './RiskBadge.jsx';
import { formatDate, requestPayload, viewState } from './model.js';

/** @param {{answers: any, graphSnapshot?: string, invoke?: (key: string, payload: any) => Promise<any>, onCheckAgain?: () => any}} props */
export function DateWhatIf({ answers, graphSnapshot, invoke = bridgeInvoke, onCheckAgain }) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(/** @type {any} */ (null));

  async function check() {
    setBusy(true);
    setResult(null);
    try {
      const response = await invoke('classifyIssue', { ...requestPayload(answers, graphSnapshot), asOf: day });
      setResult(response);
    } catch {
      setResult({ ok: false, error: 'The date comparison did not finish. Try again.' });
    } finally { setBusy(false); }
  }

  if (!open) return <Button appearance="subtle" onClick={() => setOpen(true)}>Check on another date</Button>;

  const date = result?.result?.provenance?.as_of;
  const view = result ? viewState(result) : null;
  return (
    <SectionMessage title="What-if date check" testId="actpath-date-what-if" appearance="information">
      <Stack space="space.100">
        <Text>This comparison is separate from the result saved on the work item.</Text>
        <Label labelFor="actpath-what-if-date">Rules as of</Label>
        <DatePicker id="actpath-what-if-date" name="actpath-what-if-date" onChange={setDay} />
        <Inline space="space.100">
          <Button isDisabled={busy || !day} onClick={check}>{busy ? 'Checking…' : 'Compare date'}</Button>
          <Button appearance="subtle" isDisabled={busy} onClick={() => { setOpen(false); setResult(null); setDay(''); }}>Close</Button>
        </Inline>
        {date ? <Text>{`Rules as of ${formatDate(date) ?? date}`}</Text> : null}
        {view?.kind === 'result' ? (
          <Stack space="space.100">
            <Inline><RiskLozenge label={view.result.verdict.label} plainLabel={view.result.verdict.plain_label} /></Inline>
            <DutyList duties={view.result.duties ?? []} dutyCount={view.result.duty_count} />
          </Stack>
        ) : view ? <Text>{result.error ?? result.result?.question?.question ?? 'Finish the current check before comparing dates.'}</Text> : null}
        {/* The linked context lasts 10 minutes; after that only a fresh check can compare dates. */}
        {result?.code === 'context_expired' && onCheckAgain ? <Inline><Button onClick={onCheckAgain}>Check again</Button></Inline> : null}
      </Stack>
    </SectionMessage>
  );
}
