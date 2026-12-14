import React from 'react';
import { SectionMessage, Text } from '@forge/react';
import { formatDate, riskStyle } from './model.js';

/**
 * Shown when the text was edited after the result was saved: the saved verdict (and any review of it) was for an
 * earlier version. The check below the notice reads the current text, so saving again brings the record up to date.
 * @param {{ freshness: any, saved: any, target: 'issue' | 'page' }} props
 */
export function StaleNotice({ freshness, saved, target }) {
  if (!freshness?.stale || !saved?.riskLabel) return null;
  const thing = target === 'issue' ? 'work item' : 'page';
  const savedOn = formatDate(saved.classifiedOn) ?? saved.classifiedOn;
  const recheck = freshness.recheck;
  const changed = recheck?.status === 'classified' && recheck.changed
    ? ` A re-check of the new text says ${riskStyle(recheck.riskLabel).short} instead.`
    : '';
  return (
    <SectionMessage appearance="warning" title={`This ${thing} changed after the result was saved`} testId="actpath-stale">
      <Text>{`The saved ${riskStyle(saved.riskLabel).short} result${savedOn ? ` from ${savedOn}` : ''} was for an earlier version of the text, so it no longer counts as evidence.${changed} The check below reads the text as it is now: save it again to update the record.`}</Text>
    </SectionMessage>
  );
}
