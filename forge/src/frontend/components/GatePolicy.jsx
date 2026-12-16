import React from 'react';
import { Heading, Inline, Label, SectionMessage, Select, Stack, Text, Toggle, User } from '@forge/react';
import { gatePolicyFor, normaliseGatePolicy, POLICY_LEVELS } from '../../gatePolicy.js';
import { formatDate } from './model.js';

const LABELS = {
  PROHIBITED: 'Prohibited',
  'HIGH-RISK': 'High-risk',
  TRANSPARENCY: 'Transparency',
  MINIMAL: 'Minimal',
};
const OPTIONS = [{ label: '1 reviewer', value: '1' }, { label: '2 reviewers', value: '2' }];

/** @param {{settings: any, onChange: (policy: any) => void}} props */
export function GatePolicyFields({ settings, onChange }) {
  const policy = normaliseGatePolicy(settings.policy, settings);
  const update = (level, values) => onChange({ ...policy, [level]: { ...policy[level], ...values } });
  return (
    <Stack space="space.200">
      <Heading as="h2" size="small">Requirements by risk level</Heading>
      {POLICY_LEVELS.map((level) => {
        const label = LABELS[level];
        const id = `gate-policy-${level.toLowerCase()}`;
        const rule = policy[level];
        return (
          <Stack key={level} space="space.075">
            <Heading as="h3" size="small">{label}</Heading>
            <Inline space="space.100" alignBlock="center">
              <Toggle id={`${id}-review`} label={`Require human review for ${label}`} isChecked={rule.review}
                onChange={() => update(level, { review: !rule.review })} />
              <Text>Require human review</Text>
            </Inline>
            {rule.review ? (
              <Stack space="space.050">
                <Label labelFor={`${id}-count`}>{`Reviewers for ${label}`}</Label>
                <Select inputId={`${id}-count`} options={OPTIONS} value={OPTIONS[rule.reviewers - 1]}
                  onChange={(option) => update(level, { reviewers: option?.value === '2' ? 2 : 1 })} />
              </Stack>
            ) : null}
            <Inline space="space.100" alignBlock="center">
              <Toggle id={`${id}-plan`} label={`Require a compliance plan for ${label}`} isChecked={rule.plan}
                onChange={() => update(level, { plan: !rule.plan })} />
              <Text>Require the compliance plan before Done</Text>
            </Inline>
          </Stack>
        );
      })}
      <Text>Two-reviewer policies require two independent people. For plan duties due by the as-of date plus 90 days, close the duty or add the actpath-waived label and a comment starting with “Waiver reason:”.</Text>
    </Stack>
  );
}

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
