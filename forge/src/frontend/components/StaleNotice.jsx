import React from 'react';
import { SectionMessage, Text } from '@forge/react';
import { Lines } from './ActionCard.jsx';
import { displayLabel, formatDate, riskStyle } from './model.js';

const shortLabel = (label, plainLabel) => riskStyle(displayLabel(label, plainLabel)).short;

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
  // What the automatic re-check of the new text said: a different verdict, or the same one (then saving again only
  // records that the edit did not change the outcome).
  const now = recheck?.status === 'classified' ? shortLabel(recheck.riskLabel, recheck.plainLabel) : null;
  return (
    <SectionMessage appearance="warning" title={`This ${thing} changed after the result was saved`} testId="actpath-stale">
      <Lines space="space.075">
        <Text>{`The saved ${shortLabel(saved.riskLabel, saved.plainLabel)} result${savedOn ? ` from ${savedOn}` : ''} was for an earlier version of the text, so it no longer counts as evidence.`}</Text>
        {now ? <Text>{recheck.changed ? `A re-check of the new text says ${now} instead.` : `A re-check of the new text gives the same verdict (${now}).`}</Text> : null}
        <Text weight="medium">Next: read the check below, then save it again.</Text>
      </Lines>
    </SectionMessage>
  );
}
