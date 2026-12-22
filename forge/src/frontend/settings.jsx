// ActPath settings (Jira admin page): the switches behind the EU AI Act workflow gate and the human review.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Inline, List, ListItem, SectionMessage, Stack, Text, Toggle } from '@forge/react';
import { invoke } from '@forge/bridge';
import { SetupCheck } from './components/SetupCheck.jsx';
import { GatePolicyFields } from './components/GatePolicy.jsx';
import { bridgeErrorResponse, surfaceError } from './components/model.js';
import { ErrorState, LoadingState } from './components/States.jsx';

/** @param {{ settings: any, configured?: boolean, onSave: (s: any) => Promise<any>, checkSetup?: (key: string) => Promise<any> }} props */
export function SettingsView({ settings, configured = true, onSave, checkSetup }) {
  const [draft, setDraft] = useState(settings);
  const [status, setStatus] = useState(/** @type {string | null} */ (null));
  const [saveError, setSaveError] = useState(/** @type {any} */ (null));
  useEffect(() => setDraft(settings), [settings]);
  if (!draft) return <LoadingState label="Loading ActPath settings…" slowAfterMs={0} />;

  const flip = (key) => () => { setDraft({ ...draft, [key]: !draft[key] }); setStatus(null); };
  const save = async () => {
    setSaveError(null);
    setStatus('saving');
    const reply = await onSave(draft).catch(bridgeErrorResponse);
    if (!reply?.ok) setSaveError(surfaceError(reply, 'ActPath could not save the settings. Try again.'));
    setStatus(reply?.ok ? 'saved' : 'error');
  };

  return (
    <Stack space="space.300">
      <Text>These settings apply to every project on this site.</Text>
      {!configured ? (
        <SectionMessage title="Default settings are active" testId="actpath-settings-defaults">
          <Text>Review the defaults below. Choose Save settings to apply your changes.</Text>
        </SectionMessage>
      ) : null}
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
        <Inline space="space.100" alignBlock="center">
          <Toggle id="actpath-audit-binder" isChecked={draft.auditBinderEnabled ?? false}
            onChange={flip('auditBinderEnabled')} label="Audit binder export" />
          <Text>Allow register users to download audit evidence as a PDF</Text>
        </Inline>
      </Stack>
      <GatePolicyFields settings={draft} onChange={(policy) => { setDraft({ ...draft, policy }); setStatus(null); }} />
      <Inline space="space.100" alignBlock="center">
        <Toggle id="actpath-registration-draft" isChecked={draft.registrationDraftEnabled ?? false}
          onChange={flip('registrationDraftEnabled')} label="EU database registration drafts" />
        <Text>Allow eligible Confluence checks to create an EU database registration draft</Text>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="actpath-financial-sector" isChecked={draft.financialSectorEnabled ?? false}
          onChange={flip('financialSectorEnabled')} label="Financial-sector rules" />
        <Text>In Jira, for banks, insurers and investment firms: ask once and show how duties are met under financial services law (Articles 17(4), 26(5), 74(6))</Text>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="actpath-product-route" isChecked={draft.productRouteEnabled ?? false}
          onChange={flip('productRouteEnabled')} label="Annex I product route" />
        <Text>In Jira, for AI in regulated products: name the Annex I product law and its conformity route (Articles 43(3), 11(2), 2(2))</Text>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" isDisabled={status === 'saving'} onClick={save}>Save settings</Button>
        {status === 'saved' ? <Text color="color.text.success">Saved.</Text> : null}
      </Inline>
      {status === 'error' && saveError ? (
        <ErrorState {...saveError} title={saveError.title ?? 'ActPath could not save the settings'} onRetry={save} />
      ) : null}
      <Stack space="space.100">
        <Heading as="h2" size="small">Turn the gate on in a workflow</Heading>
        <List type="ordered">
          <ListItem><Text>Open the project&apos;s workflow (Project settings &gt; Workflows &gt; Edit).</Text></ListItem>
          <ListItem><Text>Select the transition to guard, for example the one into Done, and add a rule: Validate details &gt; EU AI Act review (ActPath).</Text></ListItem>
          <ListItem><Text>Publish the workflow. Work items ActPath has never saved a result on are not blocked.</Text></ListItem>
        </List>
      </Stack>
      <SectionMessage appearance="information">
        <Text>Legal information, not legal advice. The gate checks the human review and the plan requirements selected here.</Text>
      </SectionMessage>
    </Stack>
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
    <SettingsView settings={reply.settings} configured={reply.configured} onSave={async (settings) => {
      const result = /** @type {any} */ (await invoke('saveSettings', { settings }));
      if (result?.ok) setReply({ ...result, configured: true });
      return result;
    }} />
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Settings />
  </React.StrictMode>,
);
