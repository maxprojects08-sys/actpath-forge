import React, { useEffect, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Button, Inline, Lozenge, SectionMessage, SectionMessageAction, Stack, Text } from '@forge/react';
import { formatDate, requestPayload } from './model.js';

const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/**
 * "Plan the duties": previews one Jira sub-task per duty (due on its legal start date, with the article and EUR-Lex
 * link), then creates the missing ones. A second run only adds what is missing. Under an epic, where Jira refuses
 * sub-tasks, the plan is made of child work items.
 * @param {{ answers: any, graphSnapshot?: string, invoke?: (key: string, payload: any) => Promise<any> }} props
 */
export function CompliancePlan({ answers, graphSnapshot, invoke = bridgeInvoke }) {
  const [dates, setDates] = useState(/** @type {{kind: string, value?: any}} */ ({ kind: 'idle' }));
  const [state, setState] = useState(/** @type {{ kind: string, plan?: any, message?: string, retryable?: boolean }} */ ({ kind: 'idle' }));

  useEffect(() => {
    let active = true;
    invoke('planPreview', { ...requestPayload(answers, graphSnapshot), onlyExisting: true }).then((response) => {
      const drift = response?.plan?.drift;
      if (active && response?.ok && (drift?.moved?.length || drift?.missing?.length || drift?.obsolete?.length)) {
        setState((current) => current.kind === 'idle' ? { kind: 'preview', plan: response.plan } : current);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [answers, graphSnapshot, invoke]);

  const call = async (key, busy, done) => {
    setState({ kind: busy });
    try {
      const response = await invoke(key, requestPayload(answers, graphSnapshot));
      if (response?.ok) setState({ kind: done, plan: response.plan });
      else setState({ kind: 'error', message: response?.error ?? 'ActPath could not plan the duties.', retryable: response?.retryable !== false });
    } catch {
      setState({ kind: 'error', message: 'Forge did not finish. Check the child work items of this work item before trying again.', retryable: true });
    }
  };
  const refreshDates = async () => {
    setDates({ kind: 'updating' });
    try {
      const response = await invoke('planUpdateDates', requestPayload(answers, graphSnapshot));
      setDates(response?.ok ? { kind: 'done', value: response.update } : { kind: 'error', value: response?.error });
      if (response?.ok) await call('planPreview', 'previewing', 'preview');
    } catch { setDates({ kind: 'error' }); }
  };

  const preview = () => call('planPreview', 'previewing', 'preview');
  const create = () => call('planCreate', 'creating', 'created');

  if (state.kind === 'idle' || state.kind === 'previewing') {
    return (
      <Button isDisabled={state.kind === 'previewing'} onClick={preview}>
        {state.kind === 'previewing' ? 'Preparing the plan…' : 'Plan the duties as sub-tasks'}
      </Button>
    );
  }
  if (state.kind === 'error') {
    const actions = state.retryable ? [<SectionMessageAction key="retry" onClick={preview}>Try again</SectionMessageAction>] : undefined;
    return (
      <SectionMessage appearance="error" title="No compliance plan" actions={actions} testId="actpath-plan-error">
        <Text>{state.message}</Text>
      </SectionMessage>
    );
  }
  const plan = state.plan ?? {};
  const noun = plan.underEpic ? 'work item' : 'sub-task';
  if (state.kind === 'created') {
    const created = plan.created ?? [];
    return (
      <SectionMessage appearance="success" title={created.length ? `${count(created.length, noun)} created` : 'The plan is already in place'} testId="actpath-plan-created">
        <Text>
          {created.length
            ? `${created.map((c) => c.key).join(', ')}. Each one is due on the date its duty starts and links to the article on EUR-Lex.`
            : `Every duty already has a ${noun} (${plan.alreadyPlanned}). Nothing new was created.`}
        </Text>
      </SectionMessage>
    );
  }
  const items = plan.items ?? [];
  const moved = plan.drift?.moved ?? [];
  const obsolete = plan.drift?.obsolete ?? [];
  const title = plan.toCreate ? `Add ${count(plan.toCreate, noun)} to this ${plan.underEpic ? 'epic' : 'work item'}?` : `Every duty already has a ${noun}`;
  return (
    <SectionMessage appearance="information" title={title} testId="actpath-plan-preview">
      <Stack space="space.100">
        {items.map((item) => (
          <Inline key={item.dutyId} space="space.075" alignBlock="center" shouldWrap>
            <Text>{item.summary}</Text>
            <Text size="small" color="color.text.subtle">
              {item.appliesFrom ? `${item.alreadyApplies ? 'applies since' : 'due'} ${formatDate(item.appliesFrom) ?? item.appliesFrom}` : 'no date'}
            </Text>
            {item.existingKey ? <Lozenge appearance="success">{`planned in ${item.existingKey}`}</Lozenge> : null}
          </Inline>
        ))}
        {plan.notListed ? (
          <Text size="small" color="color.text.subtle">{`This plan covers ${items.length} of ${plan.dutyCount} duties. Run it again after the next ActPath update to add the other ${plan.notListed}; nothing is duplicated.`}</Text>
        ) : null}
        {moved.length ? (
          <Stack space="space.075">
            <Text weight="medium">{moved.length === 1 ? `The law has moved the due date of one plan ${noun}.`
              : `The law has moved the due dates of ${moved.length} plan ${noun}s.`}</Text>
            {moved.map((item) => <Text key={item.key}>{`${item.key} · ${item.article} · ${formatDate(item.oldDue)} → ${formatDate(item.newDue)}`}</Text>)}
            <Button appearance="primary" isDisabled={dates.kind === 'updating'} onClick={refreshDates}>
              {dates.kind === 'updating' ? 'Updating dates…' : 'Update due dates'}
            </Button>
          </Stack>
        ) : null}
        {obsolete.length ? <Text>{`No current duty for: ${obsolete.map((item) => item.key).join(', ')}. These ${noun}s stay in Jira.`}</Text> : null}
        {dates.kind === 'done' ? <Text>{`Updated ${count(dates.value.updated.length, noun)}.${dates.value.failed.length
          ? ` Jira could not update ${dates.value.failed.join(', ')}.` : ''}`}</Text> : null}
        {dates.kind === 'error' ? <Text>{dates.value ?? 'The due dates could not be updated. Try again.'}</Text> : null}
        <Inline space="space.100">
          {plan.toCreate ? (
            <Button appearance="primary" isDisabled={state.kind === 'creating'} onClick={create}>
              {state.kind === 'creating' ? 'Creating…' : `Create ${count(plan.toCreate, noun)}`}
            </Button>
          ) : null}
          <Button appearance="subtle" isDisabled={state.kind === 'creating'} onClick={() => setState({ kind: 'idle' })}>Cancel</Button>
        </Inline>
      </Stack>
    </SectionMessage>
  );
}
