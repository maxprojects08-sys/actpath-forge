// "Start here" creates example work items in a project the user chooses.
import React, { useState } from 'react';
import { Button, Inline, Link, List, ListItem, SectionMessage, Select, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { displayLabel, riskStyle } from './model.js';

/** @param {{ onCreated: () => void }} props */
export function SampleData({ onCreated }) {
  const [projects, setProjects] = useState(/** @type {any[] | null} */ (null));
  const [project, setProject] = useState(/** @type {string | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [done, setDone] = useState(/** @type {any} */ (null));
  const [confirm, setConfirm] = useState(false);
  const [resetResult, setResetResult] = useState(/** @type {any} */ (null));

  const start = async () => {
    setBusy(true); setError(null);
    const answer = /** @type {any} */ (await invoke('sampleProjects').catch(() => ({ ok: false, error: 'The project list did not load. Try again.' })));
    setBusy(false);
    if (!answer?.ok) { setError(answer?.error ?? 'The project list did not load. Try again.'); return; }
    if (!answer.projects.length) { setError('You cannot create work items in any project on this site.'); return; }
    setProjects(answer.projects);
    setProject(answer.projects[0].key);
  };

  const create = async () => {
    setBusy(true); setError(null); setConfirm(false); setResetResult(null);
    const answer = /** @type {any} */ (await invoke('createSampleData', { projectKey: project }).catch(() => ({ ok: false, error: 'Sample creation did not finish. Retry Start here to confirm any earlier work items.' })));
    setBusy(false);
    if (!answer?.ok) { setError(answer?.error ?? 'Sample creation did not finish. Retry Start here to confirm any earlier work items.'); return; }
    setDone(answer);
    onCreated();
  };

  const reset = async () => {
    setBusy(true); setError(null); setConfirm(false);
    const answer = /** @type {any} */ (await invoke('resetSampleData', { projectKey: project, confirmed: true }).catch(() => ({ ok: false, error: 'Reset did not finish. Check the project and try again.' })));
    setBusy(false);
    if (!answer?.ok) { setError(answer?.error ?? 'Reset did not finish.'); return; }
    setDone(null);
    setResetResult(answer);
    onCreated();
  };

  const story = done?.items.find((i) => i.role === 'story');
  const epic = done?.items.find((i) => i.role === 'epic');
  const question = done?.items.find((i) => i.role === 'task');
  const results = done ? (
      <SectionMessage appearance="success" title={`Sample work items ready in ${done.projectKey}`} testId="actpath-sample-done">
        <Stack space="space.100">
          <List type="unordered">
            {done.items.map((item) => (
              <ListItem key={item.key}>
                <Link href={`/browse/${item.key}`}>{`${item.key} ${item.summary}`}</Link>
                <Text>{item.verdict ? ` · saved as ${riskStyle(displayLabel(item.verdict, item.plainLabel)).short}`
                  : item.saveError ? ` · not saved: ${item.saveError}`
                    : item.question ? ` · needs an answer: ${item.question}` : ' · not checked yet'}</Text>
              </ListItem>
            ))}
          </List>
          {story ? (
            <Text>{`Start with ${epic?.key ?? story.key} for the cited decision and compliance plan. Then open ${story.key} and run "EU AI Act check" to try the linked context. If Teamwork Graph is unavailable, the hiring example still works on its own text.`}</Text>
          ) : null}
          {question ? <Text>{`For a follow-up question, open ${question.key} and answer whether you provide the chatbot or use a vendor's AI.`}</Text> : null}
          <Text size="small">Save the hiring decision, check the review gate, and create its compliance plan. In Confluence, make a design page with the same hiring description to create a system dossier; finish in the AI Act register with Export evidence (CSV).</Text>
        </Stack>
      </SectionMessage>
    ) : null;

  return (
    <Stack space="space.100" testId="actpath-sample">
      {projects ? (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text>Create them in</Text>
          <Select
            inputId="actpath-sample-project"
            options={projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))}
            value={projects.filter((p) => p.key === project).map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))[0]}
            onChange={(option) => { setProject(option?.value ?? null); setConfirm(false); setDone(null); setResetResult(null); }}
          />
          <Button appearance="primary" isDisabled={!project || busy} onClick={create}>
            {busy ? 'Working…' : 'Create sample work items'}
          </Button>
          <Button isDisabled={!project || busy} onClick={() => setConfirm(true)}>Reset sample data</Button>
        </Inline>
      ) : (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Button appearance="primary" onClick={start} isDisabled={busy}>{busy ? 'Loading projects…' : 'Start here'}</Button>
          <Text size="small" color="color.text.subtle">
            Creates a hiring example and work items covering several AI Act outcomes in a project you choose.
          </Text>
        </Inline>
      )}
      {confirm ? <SectionMessage appearance="warning" title={`Reset sample data in ${project}?`}>
        <Stack space="space.100">
          <Text>Only work items this app recorded creating, still carrying the sample label and title, will be removed. Other work items, earlier untracked samples and subtasks are left alone. This cannot be undone.</Text>
          <Inline space="space.100">
            <Button appearance="danger" isDisabled={busy} onClick={reset}>Confirm reset</Button>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
          </Inline>
        </Stack>
      </SectionMessage> : null}
      {results}
      {resetResult ? <SectionMessage appearance={resetResult.skipped.length ? 'warning' : 'success'} title={`Reset: ${resetResult.deleted.length} sample work items removed`}>
        <Stack space="space.075">
          <Text>{resetResult.skipped.length ? 'Some sample operations need attention. Review the reasons below.' : 'No other work items were removed.'}</Text>
          {resetResult.skipped.map((item, index) => <Text key={index}>{`${item.key ?? item.role}: ${item.reason}`}</Text>)}
        </Stack>
      </SectionMessage> : null}
      {error ? <SectionMessage appearance="warning"><Text>{error}</Text></SectionMessage> : null}
    </Stack>
  );
}
