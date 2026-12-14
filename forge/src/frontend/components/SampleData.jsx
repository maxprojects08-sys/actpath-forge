// "Try with sample data" on the AI Act register: the user picks a Jira project and ActPath creates three example work
// items there (an AI hiring epic, a story under it and a support chatbot), saving results on two of them.
import React, { useState } from 'react';
import { Button, Inline, Link, List, ListItem, SectionMessage, Select, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { riskStyle } from './model.js';

/** @param {{ onCreated: () => void }} props */
export function SampleData({ onCreated }) {
  const [projects, setProjects] = useState(/** @type {any[] | null} */ (null));
  const [project, setProject] = useState(/** @type {string | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [done, setDone] = useState(/** @type {any} */ (null));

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
    setBusy(true); setError(null);
    const answer = /** @type {any} */ (await invoke('createSampleData', { projectKey: project }).catch(() => ({ ok: false, error: 'The sample work items were not created. Try again.' })));
    setBusy(false);
    if (!answer?.ok) { setError(answer?.error ?? 'The sample work items were not created. Try again.'); return; }
    setDone(answer);
    onCreated();
  };

  if (done) {
    const story = done.items.find((i) => i.role === 'story');
    return (
      <SectionMessage appearance="success" title={`Sample work items ready in ${done.projectKey}`} testId="actpath-sample-done">
        <Stack space="space.100">
          <List type="unordered">
            {done.items.map((item) => (
              <ListItem key={item.key}>
                <Link href={`/browse/${item.key}`}>{`${item.key} ${item.summary}`}</Link>
                <Text>{item.verdict ? ` · saved as ${riskStyle(item.verdict).short}` : item.saveError ? ` · not saved: ${item.saveError}` : ' · not checked yet'}</Text>
              </ListItem>
            ))}
          </List>
          {story ? (
            <Text>{`Next: open ${story.key} and run "EU AI Act check". Its own text says nothing about hiring; ActPath reads the epic through Teamwork Graph and finds it high-risk.`}</Text>
          ) : null}
        </Stack>
      </SectionMessage>
    );
  }

  return (
    <Stack space="space.100" testId="actpath-sample">
      {projects ? (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text>Create them in</Text>
          <Select
            inputId="actpath-sample-project"
            options={projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))}
            value={projects.filter((p) => p.key === project).map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))[0]}
            onChange={(option) => setProject(option?.value ?? null)}
          />
          <Button appearance="primary" isDisabled={!project || busy} onClick={create}>
            {busy ? 'Creating…' : 'Create 3 sample work items'}
          </Button>
        </Inline>
      ) : (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Button onClick={start} isDisabled={busy}>{busy ? 'Loading projects…' : 'Try with sample data'}</Button>
          <Text size="small" color="color.text.subtle">
            Creates an AI hiring epic, a story under it and a support chatbot in a project you choose, labelled actpath-sample.
          </Text>
        </Inline>
      )}
      {error ? <SectionMessage appearance="warning"><Text>{error}</Text></SectionMessage> : null}
    </Stack>
  );
}
