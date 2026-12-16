// ActPath settings (Jira admin page): the switches behind the EU AI Act workflow gate and the human review.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Inline, List, ListItem, SectionMessage, Stack, Text, Toggle } from '@forge/react';
import { invoke } from '@forge/bridge';
import { SetupCheck } from './components/SetupCheck.jsx';
import { GatePolicyFields } from './components/GatePolicy.jsx';

/** @param {{ settings: any, onSave: (s: any) => Promise<any>, checkSetup?: (key: string) => Promise<any> }} props */
export function SettingsView({ settings, onSave, checkSetup }) {
  const [draft, setDraft] = useState(settings);
  const [status, setStatus] = useState(/** @type {string | null} */ (null));
  useEffect(() => setDraft(settings), [settings]);
  if (!draft) return <Text>Loading the settings…</Text>;

  const flip = (key) => () => { setDraft({ ...draft, [key]: !draft[key] }); setStatus(null); };
  const save = async () => {
    setStatus('saving');
    const reply = await onSave(draft).catch(() => null);
    setStatus(reply?.ok ? 'saved' : 'error');
  };

  return (
    <Stack space="space.300">
      <Text>These settings apply to every project on this site.</Text>
      <SetupCheck invoke={checkSetup} />
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center">
          <Toggle id="actpath-gate" isChecked={draft.gateEnabled} onChange={flip('gateEnabled')} label="Workflow gate" />
          <Text>Apply the requirements below to transitions with the ActPath validator</Text>
        </Inline>
        <Inline space="space.100" alignBlock="center">
          <Toggle id="actpath-independent" isChecked={draft.requireIndependentReviewer} onChange={flip('requireIndependentReviewer')} label="Independent reviewer" />
          <Text>For one-reviewer policies, require someone who neither reported the work item nor saved the result</Text>
        </Inline>
      </Stack>
      <GatePolicyFields settings={draft} onChange={(policy) => { setDraft({ ...draft, policy }); setStatus(null); }} />
      <Inline space="space.100" alignBlock="center">
        <Toggle id="actpath-registration-draft" isChecked={draft.registrationDraftEnabled ?? false}
          onChange={flip('registrationDraftEnabled')} label="EU database registration drafts" />
        <Text>Allow eligible Confluence checks to create an EU database registration draft</Text>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" isDisabled={status === 'saving'} onClick={save}>Save settings</Button>
        {status === 'saved' ? <Text color="color.text.success">Saved.</Text> : null}
        {status === 'error' ? <Text color="color.text.danger">Not saved. Try again.</Text> : null}
      </Inline>
      <Stack space="space.100">
        <Heading as="h2" size="small">Turn the gate on in a workflow</Heading>
        <List type="ordered">
          <ListItem><Text>Open the project&apos;s workflow (Project settings &gt; Workflows &gt; Edit).</Text></ListItem>
          <ListItem><Text>Select the transition to guard, for example the one into Done, and add a rule: Validate details &gt; EU AI Act review (ActPath).</Text></ListItem>
          <ListItem><Text>Publish the workflow. Work items without a saved ActPath result are never blocked.</Text></ListItem>
        </List>
      </Stack>
      <SectionMessage appearance="information">
        <Text>Legal information, not legal advice. The gate checks the human review and the plan requirements selected here.</Text>
      </SectionMessage>
    </Stack>
  );
}

function Settings() {
  const [settings, setSettings] = useState(/** @type {any} */ (null));
  useEffect(() => { invoke('getSettings').then((/** @type {any} */ r) => setSettings(r?.settings ?? null)).catch(() => {}); }, []);
  return <SettingsView settings={settings} onSave={async (s) => { const r = /** @type {any} */ (await invoke('saveSettings', { settings: s })); if (r?.ok) setSettings(r.settings); return r; }} />;
}

ForgeReconciler.render(
  <React.StrictMode>
    <Settings />
  </React.StrictMode>,
);
