import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Em, Inline, LoadingButton, Lozenge, Stack, Text, User, xcss } from '@forge/react';
import { ActionCard, ActionError, IconRow } from './ActionCard.jsx';
import { recordChanged } from './recordChanges.js';
import { useAction } from './useAction.js';
import { formatDate, plural } from './model.js';

const gateStyle = xcss({ backgroundColor: 'elevation.surface.sunken', borderRadius: 'radius.medium', padding: 'space.150' });

const BADGE = {
  reviewed: { text: 'Reviewed', appearance: /** @type {const} */ ('success') },
  stale: { text: 'Review out of date', appearance: /** @type {const} */ ('moved') },
  needed: { text: 'Needs review', appearance: /** @type {const} */ ('moved') },
  optional: { text: 'Optional', appearance: /** @type {const} */ ('default') },
};

/** What the workflow gate does with this result now, for someone who has never heard of it. */
function Gate({ preview }) {
  const blocked = preview.result === false;
  return (
    <Box xcss={gateStyle} testId="actpath-review-gate">
      <IconRow glyph={blocked ? 'lock-locked' : 'lock-unlocked'} color={blocked ? 'color.icon.warning' : 'color.icon.success'} label={blocked ? 'Blocked' : 'Open'}>
        <Stack space="space.050">
          <Text weight="medium">{blocked ? 'With the ActPath gate, Done stays blocked until this review is in place' : 'With the ActPath gate, this review no longer blocks Done'}</Text>
          {blocked && preview.errorMessage ? <Text size="small">{'Jira would say: '}<Em>{`“${preview.errorMessage}”`}</Em></Text> : null}
          {blocked ? <Text size="small" color="color.text.subtle">A preview of the rule, not a workflow transition: it blocks Done only where a Jira admin added the gate to the workflow.</Text> : null}
        </Stack>
      </IconRow>
    </Box>
  );
}

/**
 * Human review of the saved result (separation of duties). A HIGH-RISK or PROHIBITED result is a screening: a
 * person other than the reporter (and whoever saved it) confirms it against the cited articles, and the workflow
 * gate lets the work item move on only after that. The review goes stale when the description changes.
 * @param {{ refreshKey?: any, invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function ReviewBox({ refreshKey, invoke = bridgeInvoke }) {
  const [state, setState] = useState(/** @type {any} */ (null));
  const reviewing = useAction(refreshKey);
  // Only the newest read counts: a save can start a second one while the first is still on its way.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    let next;
    try {
      const reply = await invoke('reviewState');
      next = reply?.ok ? reply : { unread: reply?.retryable !== false };
    } catch { next = { unread: true }; }
    if (ticket === latest.current) setState(next);
  }, [invoke]);
  useEffect(() => { load(); return () => { latest.current += 1; }; }, [load, refreshKey]);

  if (state?.unread) {
    return (
      <ActionCard title="Human review" testId="actpath-review">
        <ActionError title="The review state could not be read" message="The saved result is not affected. Try again in a moment." onRetry={load} />
      </ActionCard>
    );
  }
  if (!state?.status || state.status.state === 'none') return null;

  const review = async () => {
    const reply = await reviewing.run(() => invoke('markReviewed', {}), {
      failed: 'The review was not saved. Try again.',
      interrupted: 'Forge did not confirm the review. Reload this work item to see if it was recorded before trying again.',
    });
    if (!reply) return;
    await load();
    recordChanged();
  };

  const { status, review: record, problem, gated, progress, gatePreview } = state;
  const reviewed = status.state === 'reviewed';
  const stale = status.state === 'stale';
  const badge = BADGE[reviewed ? 'reviewed' : stale ? 'stale' : gated ? 'needed' : 'optional'];
  const showGate = gated && gatePreview && (gatePreview.result === false || reviewed);

  return (
    <ActionCard title="Human review" testId="actpath-review"
      hint="ActPath screens the text. A person checks the result against the cited articles before the work moves on."
      aside={<Lozenge appearance={badge.appearance}>{badge.text}</Lozenge>}>
      {reviewed ? <ReviewedBy record={record} progress={progress} /> : (
        <NextStep stale={stale ? status.reason : null} problem={problem} gated={gated} progress={progress} />
      )}
      {showGate ? <Gate preview={gatePreview} /> : null}
      {reviewing.kind === 'error' ? <ActionError title="Review not saved" message={reviewing.message} /> : null}
      {reviewed ? null : (
        <Inline>
          <LoadingButton appearance={gated && !problem ? 'primary' : 'default'} isLoading={reviewing.kind === 'busy'} isDisabled={Boolean(problem)} onClick={review}>
            {stale ? 'Review again' : 'Mark reviewed'}
          </LoadingButton>
        </Inline>
      )}
    </ActionCard>
  );
}

/** Who must do what next, in one line, then why. */
function NextStep({ stale, problem, gated, progress }) {
  const next = problem
    ? (problem.code === 'already_reviewed' ? 'Next: another person opens this work item and marks it reviewed.' : 'Next: ask a colleague to open this work item and press Mark reviewed.')
    : gated ? 'Next: compare the verdict with the cited articles, then mark it reviewed.'
      : 'You can record that a person checked this result against the cited articles.';
  return (
    <Stack space="space.050">
      {stale ? <Text>{stale}</Text> : null}
      <Text weight="medium">{next}</Text>
      {progress ? <Text>{`${progress.reviewers.length} of ${plural(progress.required, 'independent review')} recorded.`}</Text> : null}
      {progress?.reviewers.length ? <Inline space="space.100" shouldWrap>{progress.reviewers.map((reviewer) => <User key={reviewer} accountId={reviewer} />)}</Inline> : null}
      {problem ? <Text size="small" color="color.text.subtle">{problem.message}</Text> : null}
    </Stack>
  );
}

function ReviewedBy({ record, progress }) {
  const reviewers = progress ? progress.reviewers : [record.reviewer];
  const independent = progress ? true : record.independent;
  return (
    <Stack space="space.075">
      <Inline space="space.075" alignBlock="center" shouldWrap>
        {reviewers.map((reviewer) => <User key={reviewer} accountId={reviewer} />)}
        <Text>{record?.reviewedAt ? `reviewed this result on ${formatDate(record.reviewedAt) ?? record.reviewedAt}.` : 'reviewed this result.'}</Text>
      </Inline>
      <Text size="small" color="color.text.subtle">
        {independent
          ? 'Independent review: the reviewer neither reported this work item nor saved the result.'
          : 'Self-review: allowed by this site’s ActPath settings, without separation of duties.'}
      </Text>
    </Stack>
  );
}
