import React from 'react';
import { Box, Button, Heading, Icon, Inline, Lozenge, Stack, Text, xcss } from '@forge/react';
import { FactRow, FactTile } from './FactTile.jsx';
import { RiskBadge } from './RiskBadge.jsx';
import { displayLabel, isProhibited, leadTrigger, riskStyle, savedSummary, verdictFacts } from './model.js';

const surface = ({ background, border }) => xcss({
  backgroundColor: background,
  borderColor: border,
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  overflow: 'hidden',
});
const body = xcss({ padding: 'space.200' });
const stopBar = xcss({ backgroundColor: 'color.background.danger.bold', paddingInline: 'space.200', paddingBlock: 'space.100' });

/** What an Article 5 result means and what to do now. When the verdict itself is hedged ("potentially"), so is this. */
function prohibitionNotice(label, meaning) {
  return label === 'POSSIBLY PROHIBITED'
    ? 'This use may be banned in the EU under Article 5, with narrow exceptions. Do not use the system until a lawyer has checked whether an exception applies.'
    : `${meaning} Stop or redesign the system before anyone uses it, and get legal advice.`;
}

/** @type {Record<string, { text: string, appearance: 'moved' | 'success' }>} */
const REVIEW = {
  needed: { text: 'Needs human review', appearance: 'moved' },
  stale: { text: 'Review out of date', appearance: 'moved' },
  current: { text: 'Reviewed by a person', appearance: 'success' },
};

/**
 * The answer, readable in five seconds: the risk level in big words on a surface in its colour, what it means in one
 * sentence, why, and the key facts as tiles. `saved` is the result stored on the work item or page, `review` the state
 * of its human review ('needed', 'stale' or 'current'), and `onReview` opens the place to do it while it is waiting.
 * `evidence` is the text that was read, so that a verdict that comes from linked work says so.
 * @param {{ result: any, evidence?: any, saved?: any, review?: string | null, onReview?: (() => void) | null, thing?: string, today?: string, children?: any }} props
 */
export function VerdictHeader({ result, evidence, saved, review, onReview, thing = 'work item', today, children }) {
  const { verdict } = result;
  const label = displayLabel(verdict?.label, verdict?.plain_label);
  const style = riskStyle(label);
  const stop = isProhibited(verdict?.label);
  const trigger = leadTrigger(verdict);
  // Only when the words are in the linked work and nowhere in the item itself.
  const linked = trigger && evidence?.linkedText?.includes(trigger.quote) && !evidence.text?.includes(trigger.quote);
  const facts = verdictFacts(result, today);
  const stored = savedSummary(saved, result, thing);
  const reviewed = stored ? REVIEW[review ?? ''] : null;
  return (
    <Box xcss={surface(style)} testId="actpath-verdict">
      {stop ? (
        <Box xcss={stopBar} testId="actpath-prohibited">
          <Heading as="span" size="small" color="color.text.inverse">Stop before anyone uses this in the EU</Heading>
        </Box>
      ) : null}
      <Box xcss={body}>
        <Stack space="space.150">
          <RiskBadge verdict={verdict} />
          <Stack space="space.050">
            <Text as="span">{stop ? prohibitionNotice(label, style.meaning) : style.meaning}</Text>
            {trigger
              ? <Text as="span" size="small" color="color.text.subtle" testId="actpath-because">{`Because ${linked ? 'linked work' : 'the text'} says “…${trigger.quote}…” (${trigger.provision.replace(/\s+\([a-z][^)]*\)$/, '')})`}</Text>
              : verdict?.why ? <Text as="span" size="small" color="color.text.subtle" testId="actpath-because">{verdict.why}</Text> : null}
          </Stack>
          {facts.length ? <FactRow>{facts.map(({ id, ...fact }) => <FactTile key={id} testId={`actpath-fact-${id}`} {...fact} />)}</FactRow> : null}
          {stored ? (
            <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap testId="actpath-saved-line">
              <Inline space="space.050" alignBlock="center">
                <Icon glyph={stored.differs ? 'status-warning' : 'check-circle'} size="small" label="" color={stored.differs ? 'color.icon.warning' : 'color.icon.subtle'} />
                <Text as="span" size="small" color="color.text.subtle">{stored.text}</Text>
              </Inline>
              {reviewed ? <Lozenge appearance={reviewed.appearance}>{reviewed.text}</Lozenge> : null}
              {reviewed && review !== 'current' && !stored.differs && onReview ? <Button spacing="compact" onClick={onReview}>Open review</Button> : null}
            </Inline>
          ) : null}
          {children}
        </Stack>
      </Box>
    </Box>
  );
}
