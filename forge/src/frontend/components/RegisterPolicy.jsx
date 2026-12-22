import React from 'react';
import { DynamicTable, Inline, Lozenge, Text, User } from '@forge/react';
import { gatePolicyFor, POLICY_LEVELS } from '../../gatePolicy.js';
import { Line } from './Line.jsx';
import { formatDate, riskStyle } from './model.js';
import { Section } from './Section.jsx';

const HEAD = { cells: [
  { key: 'level', content: 'Risk level', width: 30 },
  { key: 'review', content: 'Human review', width: 40 },
  { key: 'plan', content: 'Compliance plan', width: 30 },
] };

/** Who has to review a work item of this risk level, in words. */
const reviewers = (rule) => (!rule.review ? 'Not required'
  : rule.reviewers === 2 ? 'Two people who did not write or save it'
    : rule.independent ? 'One person who did not write or save it' : 'One person');

/**
 * What the workflow gate asks for before a work item of each risk level moves on, from ActPath settings.
 * @param {{ settings: any }} props
 */
export function RegisterPolicy({ settings }) {
  if (!settings) return <Text>The review rules could not be read. Load the register again.</Text>;
  if (settings.gateEnabled === false) {
    return (
      <Section title="What a Jira work item needs before it moves on" level="h2" size="small">
        <Text>The review gate is off, so ActPath holds nothing back. A Jira admin can turn it on in ActPath settings.</Text>
      </Section>
    );
  }
  const rows = POLICY_LEVELS.map((level, index) => {
    const rule = gatePolicyFor(settings, level);
    const style = riskStyle(level);
    return { key: level, cells: [
      { key: `level ${index}`, content: <Inline><Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge></Inline> },
      { key: `review ${index}`, content: <Text color={rule.review ? undefined : 'color.text.subtle'}>{reviewers(rule)}</Text> },
      { key: `plan ${index}`, content: <Text color={rule.plan ? undefined : 'color.text.subtle'}>{rule.plan ? 'Required' : 'Not required'}</Text> },
    ] };
  });
  return (
    <Section title="What a Jira work item needs before it moves on" level="h2" size="small" testId="actpath-register-policy"
      hint="ActPath checks this at the workflow steps a Jira admin adds it to, for example the step to Done. Other risk levels need nothing.">
      <DynamicTable head={HEAD} rows={rows} label="Review rules by risk level" />
      {settings.policyUpdatedBy ? (
        <Inline alignBlock="center" space="space.075" shouldWrap>
          <Line size="small" color="color.text.subtle">Last changed by</Line>
          <User accountId={settings.policyUpdatedBy} />
          <Line size="small" color="color.text.subtle">{formatDate(settings.policyUpdatedAt) ?? settings.policyUpdatedAt}</Line>
        </Inline>
      ) : null}
    </Section>
  );
}
