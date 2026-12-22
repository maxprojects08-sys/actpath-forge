// ActPath settings: is the site ready, what the review gate asks for, and the optional features (Jira admin page), or the
// optional features of the Confluence pages (Confluence global settings). Forge storage is not shared between the two
// products, so each page shows only the settings that work in its own.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Icon, Inline, Label, List, ListItem, LoadingButton, Stack, Text, Toggle, xcss } from '@forge/react';
import { invoke } from '@forge/bridge';
import { policySnapshot } from '../gatePolicy.js';
import { SetupCheck } from './components/SetupCheck.jsx';
import { GatePolicyFields } from './components/GatePolicy.jsx';
import { Section } from './components/Section.jsx';
import { bridgeErrorResponse, surfaceError } from './components/model.js';
import { ErrorState, LoadingState } from './components/States.jsx';

// A form is easier to read when a switch stays close to its words.
const page = xcss({ width: '100%', maxWidth: '840px' });
// Without this, a line of text that wraps squeezes the switch beside it.
const switchSpace = xcss({ minWidth: '44px' });
const saveBar = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  paddingBlock: 'space.150',
  paddingInline: 'space.200',
});

/** Everything the page can change, as one value: two settings with the same value need no save. */
const valueOf = (settings) => JSON.stringify([policySnapshot(settings), Boolean(settings.auditBinderEnabled), Boolean(settings.registrationDraftEnabled)]);

/** A switch with its name and one line on what it does. */
/** @param {{ id: string, label: string, isChecked: boolean, isDisabled?: boolean, onChange: () => void, children: any }} props */
function Setting({ id, label, isChecked, isDisabled, onChange, children }) {
  return (
    <Inline space="space.100" alignBlock="start">
      <Box xcss={switchSpace}><Toggle id={id} isChecked={isChecked} isDisabled={isDisabled} onChange={onChange} label={label} /></Box>
      <Stack space="space.0">
        <Label labelFor={id}>{label}</Label>
        <Text size="small" color="color.text.subtle">{children}</Text>
      </Stack>
    </Inline>
  );
}

/** @param {{ settings: any, product?: 'jira' | 'confluence', configured?: boolean, onSave: (s: any) => Promise<any>, checkSetup?: (key: string) => Promise<any> }} props */
export function SettingsView({ settings, product = 'jira', configured = true, onSave, checkSetup }) {
  const inJira = product !== 'confluence';
  const reach = inJira ? 'every project on this site' : 'ActPath in Confluence';
  const [saved, setSaved] = useState(settings);
  const [draft, setDraft] = useState(settings);
  const [status, setStatus] = useState(/** @type {'idle' | 'saving' | 'saved' | 'error'} */ ('idle'));
  const [saveError, setSaveError] = useState(/** @type {any} */ (null));
  const [saves, setSaves] = useState(0);
  useEffect(() => { setSaved(settings); setDraft(settings); }, [settings]);
  if (!draft) return <LoadingState label="Loading ActPath settings…" slowAfterMs={0} />;

  const saving = status === 'saving';
  const changed = valueOf(draft) !== valueOf(saved);
  const change = (values) => { setDraft({ ...draft, ...values }); setStatus('idle'); };
  const flip = (key) => () => change({ [key]: !draft[key] });
  const save = async () => {
    setSaveError(null);
    setStatus('saving');
    const reply = await onSave(draft).catch(bridgeErrorResponse);
    if (!reply?.ok) {
      setSaveError(surfaceError(reply, 'ActPath could not save the settings. Try again.'));
      setStatus('error');
      return;
    }
    setSaved(reply.settings ?? draft);
    setDraft(reply.settings ?? draft);
    setSaves((count) => count + 1);
    setStatus('saved');
  };

  return (
    <Box xcss={page}>
      <Stack space="space.400">
        <Stack space="space.200">
          {configured
            ? <Text color="color.text.subtle">These settings apply to {reach}.</Text>
            : <Box testId="actpath-settings-defaults"><Text color="color.text.subtle">Default settings are active. They apply to {reach} until you change them.</Text></Box>}
          {inJira ? <SetupCheck invoke={checkSetup} refreshKey={saves} />
            : <Text color="color.text.subtle">The review gate has its own settings in Jira settings &gt; Apps &gt; ActPath settings.</Text>}
        </Stack>
        {/* Above the switches, so that a change and its Save button are on screen together. */}
        <Stack space="space.150">
          <Box xcss={saveBar} testId="actpath-save-bar">
            <Inline spread="space-between" alignBlock="center" space="space.200" rowSpace="space.100" shouldWrap>
              <Box role="status">
                {changed ? (
                  <Inline space="space.075" alignBlock="center">
                    <Icon glyph="status-warning" color="color.icon.warning" label="" />
                    <Text weight="semibold">Unsaved changes</Text>
                  </Inline>
                ) : status === 'saved' ? (
                  <Inline space="space.075" alignBlock="center">
                    <Icon glyph="status-success" color="color.icon.success" label="" />
                    <Text>Saved. The settings are active now.</Text>
                  </Inline>
                ) : <Text color="color.text.subtle">No changes to save</Text>}
              </Box>
              <Inline space="space.100" alignBlock="center">
                {changed && !saving ? <Button appearance="subtle" onClick={() => { setDraft(saved); setStatus('idle'); }}>Discard</Button> : null}
                <LoadingButton appearance="primary" isLoading={saving} isDisabled={!changed && !saving} onClick={save}>Save settings</LoadingButton>
              </Inline>
            </Inline>
          </Box>
          {status === 'error' && saveError ? (
            <ErrorState {...saveError} title="The settings were not saved" onRetry={save} />
          ) : null}
        </Stack>
        {inJira ? <Section title="Review gate" level="h2" size="small"
          hint="At the workflow steps you choose, a work item with a saved AI Act result waits until these requirements are met.">
          <Stack space="space.200">
            <Stack space="space.150">
              <Setting id="actpath-gate" label="Workflow gate" isChecked={draft.gateEnabled} isDisabled={saving} onChange={flip('gateEnabled')}>
                Apply the table below at every workflow step that has the ActPath rule. When this is off, the rule lets everything through.
              </Setting>
              <Setting id="actpath-independent" label="Independent reviewer" isChecked={draft.requireIndependentReviewer} isDisabled={saving} onChange={flip('requireIndependentReviewer')}>
                The person who reported the work item or saved the result cannot review it. Trying ActPath alone? Turn this off.
              </Setting>
            </Stack>
            <GatePolicyFields settings={draft} isDisabled={saving} onChange={(policy) => change({ policy })} />
          </Stack>
        </Section> : null}
        <Section title="Optional features" level="h2" size="small">
          <Stack space="space.150">
            {inJira ? (
              <>
                <Setting id="actpath-audit-binder" label="Audit binder export" isChecked={draft.auditBinderEnabled ?? false} isDisabled={saving} onChange={flip('auditBinderEnabled')}>
                  People who use the AI Act register can download its evidence as a PDF, with the evidence CSV attached inside.
                </Setting>
                <Text size="small" color="color.text.subtle">EU database registration drafts are made on Confluence pages: a Confluence admin can switch them off in Confluence settings &gt; ActPath settings.</Text>
              </>
            ) : (
              <Setting id="actpath-registration-draft" label="EU database registration drafts" isChecked={draft.registrationDraftEnabled ?? false} isDisabled={saving} onChange={flip('registrationDraftEnabled')}>
                On a high-risk page that has to be registered, the panel can create a draft with the Annex VIII information.
              </Setting>
            )}
          </Stack>
        </Section>
        {inJira ? <Section title="Add the gate to a workflow" level="h2" size="small" hint="The gate does nothing until its rule is in a workflow. You do this once for each workflow.">
          <List type="ordered">
            <ListItem><Text>Open the workflow of the project: Project settings &gt; Workflows &gt; Edit.</Text></ListItem>
            <ListItem><Text>Select the transition to guard, for example the one into Done, and add a rule: Validate details &gt; EU AI Act review (ActPath).</Text></ListItem>
            <ListItem><Text>Publish the workflow. Work items ActPath has never saved a result on are not blocked.</Text></ListItem>
          </List>
        </Section> : null}
        <Text size="small" color="color.text.subtle">Legal information, not legal advice.{inJira ? ' The gate checks the human review and the plan requirements selected here, not the AI system itself.' : ''}</Text>
      </Stack>
    </Box>
  );
}

export function Settings() {
  const [reply, setReply] = useState(/** @type {any} */ (null));
  const load = useCallback(async () => {
    setReply(null);
    try { setReply(await invoke('getSettings')); } catch (error) { setReply(bridgeErrorResponse(error)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!reply) return <LoadingState label="Loading ActPath settings…" slowAfterMs={0} />;
  if (!reply.ok || !reply.settings) {
    const problem = surfaceError(reply, 'ActPath could not load the settings. Try again.');
    return <ErrorState {...problem} title={problem.title ?? 'ActPath could not load the settings'} onRetry={load} />;
  }
  return (
    <SettingsView settings={reply.settings} product={reply.product} configured={reply.configured} onSave={async (settings) => {
      const result = /** @type {any} */ (await invoke('saveSettings', { settings }));
      if (result?.ok) setReply({ ...reply, ...result, configured: true });
      return result;
    }} />
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Settings />
  </React.StrictMode>,
);
