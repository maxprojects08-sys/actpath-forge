import React, { useCallback, useEffect, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Inline, SectionMessage, Stack, Text, User } from '@forge/react';
import { formatDate } from './model.js';

/**
 * Human review of the saved result (separation of duties). A HIGH-RISK or PROHIBITED result is a screening: a
 * person other than the reporter (and whoever saved it) confirms it against the cited articles, and the workflow
 * gate lets the work item move on only after that. The review goes stale when the description changes.
 * @param {{ refreshKey?: any, invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function ReviewBox({ refreshKey, invoke = bridgeInvoke }) {
  const [state, setState] = useState(/** @type {any} */ (null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));

  const load = useCallback(() => {
    invoke('reviewState').then((/** @type {any} */ reply) => setState(reply?.ok ? reply : null)).catch(() => setState(null));
  }, [invoke]);
  useEffect(load, [load, refreshKey]);

  if (!state || state.status?.state === 'none') return null;

  const review = async () => {
    setBusy(true);
    setError(null);
    try {
      const reply = await invoke('markReviewed', {});
      if (reply?.ok) load();
      else setError(reply?.error ?? 'The review was not saved.');
    } catch {
      setError('Forge did not finish saving the review. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const { status, review: record, problem, gated, progress } = state;
  const reviewed = status.state === 'reviewed';
  const gatePreview = state.gatePreview?.result === false ? (
    <Stack space="space.075">
      <Text weight="medium">Review gate preview: Done would be blocked</Text>
      <Text>{state.gatePreview.errorMessage}</Text>
      <Text size="small">This is the review rule's result, not a workflow transition. Blocking Done in Jira requires the ActPath validator on that transition.</Text>
    </Stack>
  ) : null;
  const button = (
    <Box>
      <Button appearance={gated ? 'primary' : 'default'} isDisabled={busy || Boolean(problem)} onClick={review}>
        {status.state === 'stale' ? 'Review again' : 'Mark reviewed'}
      </Button>
    </Box>
  );

  if (reviewed) {
    return (
      <SectionMessage appearance="success" title={progress ? 'Independent reviews complete' : 'Reviewed by a person'} testId="actpath-review">
        <Stack space="space.075">
          <Inline space="space.075" alignBlock="center" shouldWrap>
            {progress ? progress.reviewers.map((reviewer) => <User key={reviewer} accountId={reviewer} />) : <User accountId={record.reviewer} />}
            {progress ? null : <Text>{`on ${formatDate(record.reviewedAt) ?? record.reviewedAt}`}</Text>}
          </Inline>
          <Text size="small" color="color.text.subtle">
            {record.independent
              ? 'Independent review: the reviewer neither reported this work item nor saved the result.'
              : 'Self-review: allowed by this site’s ActPath settings, without separation of duties.'}
          </Text>
          {gatePreview}
        </Stack>
      </SectionMessage>
    );
  }

  const title = status.state === 'stale' ? 'Review out of date' : gated ? 'Human review needed' : 'Human review (optional)';
  return (
    <SectionMessage appearance={gated ? 'warning' : 'information'} title={title} testId="actpath-review">
      <Stack space="space.100">
        {status.state === 'stale' ? <Text>{status.reason}</Text> : null}
        <Text>
          {progress
            ? `${progress.reviewers.length} of ${progress.required} independent reviews recorded.`
            : gated
            ? 'This result is a screening. Someone who did not report this work item checks it against the cited articles; until then, a workflow with the ActPath gate keeps it from moving on.'
            : 'Record that a person checked this result against the cited articles.'}
        </Text>
        {gatePreview}
        {problem ? <Text color="color.text.subtle">{problem.message}</Text> : null}
        {error ? <Text color="color.text.danger">{error}</Text> : null}
        {button}
      </Stack>
    </SectionMessage>
  );
}
