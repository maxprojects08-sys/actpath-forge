import React from 'react';
import { DynamicTable, Inline, Lozenge, SectionMessage, Stack, Text, Toggle, User } from '@forge/react';
import { gatePolicyFor, normaliseGatePolicy, POLICY_LEVELS } from '../../gatePolicy.js';
import { formatDate, riskStyle } from './model.js';

const HEAD = { cells: [
  { key: 'level', content: 'Risk level', width: 28 },
  { key: 'review', content: 'Human review', width: 24 },
  { key: 'second', content: 'Second reviewer', width: 24 },
  { key: 'plan', content: 'Compliance plan', width: 24 },
] };

/**
 * What the gate asks for at each risk level, as one table of switches: a row per level, a column per requirement.
 * @param {{settings: any, isDisabled?: boolean, onChange: (policy: any) => void}} props
 */
export function GatePolicyFields({ settings, isDisabled = false, onChange }) {
  const policy = normaliseGatePolicy(settings.policy, settings);
  const update = (level, values) => onChange({ ...policy, [level]: { ...policy[level], ...values } });
  const rows = POLICY_LEVELS.map((level) => {
    const rule = policy[level];
    const { appearance, short } = riskStyle(level);
    const id = `gate-policy-${level.toLowerCase()}`;
    return { key: level, cells: [
      { key: `${level}-name`, content: <Inline><Lozenge appearance={appearance}>{short}</Lozenge></Inline> },
      { key: `${level}-review`, content: (
        <Toggle id={`${id}-review`} label={`Require human review for ${short}`} isChecked={rule.review} isDisabled={isDisabled}
          onChange={() => update(level, rule.review ? { review: false, reviewers: 1 } : { review: true })} />
      ) },
      { key: `${level}-second`, content: (
        <Toggle id={`${id}-second`} label={`Require a second reviewer for ${short}`} isChecked={rule.review && rule.reviewers === 2} isDisabled={isDisabled || !rule.review}
          onChange={() => update(level, { reviewers: rule.reviewers === 2 ? 1 : 2 })} />
      ) },
      { key: `${level}-plan`, content: (
        <Toggle id={`${id}-plan`} label={`Require a compliance plan for ${short}`} isChecked={rule.plan} isDisabled={isDisabled}
          onChange={() => update(level, { plan: !rule.plan })} />
      ) },
    ] };
  });
  return (
    <Stack space="space.100">
      <DynamicTable head={HEAD} rows={rows} label="What the gate asks for at each risk level" />
      <Text size="small" color="color.text.subtle">Second reviewer: both people must be independent, also when Independent reviewer is off.</Text>
      <Text size="small" color="color.text.subtle">Compliance plan: the work item needs its plan of sub-tasks, and every duty that is overdue or due in the next 90 days must be closed. To waive one, give it the label actpath-waived and a comment that starts with “Waiver reason:”.</Text>
    </Stack>
  );
}

const LABELS = { PROHIBITED: 'Prohibited', 'HIGH-RISK': 'High-risk', TRANSPARENCY: 'Transparency', MINIMAL: 'Minimal' };

/** @param {{settings: any}} props */
export function GatePolicySummary({ settings }) {
  if (!settings) return null;

  return (
    <SectionMessage title="Active Jira gate policy">
      <Stack space="space.075">
        {settings.gateEnabled ? POLICY_LEVELS.map((level) => {
          const rule = gatePolicyFor(settings, level);
          const requirements = [
            rule.review && (rule.reviewers === 2 ? 'two independent reviewers' : rule.independent ? 'one independent reviewer' : 'one reviewer'),
            rule.plan && 'compliance plan',
          ].filter(Boolean);
          return <Text key={level}>{`${LABELS[level]} · ${requirements.join(' and ') || 'no requirements'}`}</Text>;
        }) : <Text>The workflow gate is off.</Text>}
        {settings.policyUpdatedBy ? (
          <Inline alignBlock="center" space="space.075">
            <Text>Last changed by</Text>
            <User accountId={settings.policyUpdatedBy} />
            <Text>{formatDate(settings.policyUpdatedAt) ?? settings.policyUpdatedAt}</Text>
          </Inline>
        ) : null}
      </Stack>
    </SectionMessage>
  );
}
