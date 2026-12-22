import React from 'react';
import { Inline, Text } from '@forge/react';
import { RiskLozenge } from './RiskBadge.jsx';
import { formatDate } from './model.js';

/**
 * What is saved, on one line, for the moments without a verdict on screen (loading, a question, an error). With a
 * verdict its header says it.
 * @param {{ saved: any, thing?: string }} props
 */
export function SavedLine({ saved, thing = 'work item' }) {
  if (!saved?.riskLabel) return null;
  const on = formatDate(saved.classifiedOn) ?? saved.classifiedOn;
  return (
    <Inline space="space.075" alignBlock="center" shouldWrap testId="actpath-saved-line">
      <Text as="span" size="small" color="color.text.subtle">{`Saved on this ${thing}:`}</Text>
      <RiskLozenge label={saved.riskLabel} plainLabel={saved.plainLabel} />
      {on ? <Text as="span" size="small" color="color.text.subtle">{`on ${on}`}</Text> : null}
    </Inline>
  );
}
