import React, { useEffect, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Code, Inline, LoadingButton, Lozenge, Stack, Text, xcss } from '@forge/react';
import { ActionCard, ActionError, LineIcon, Outcome, QuietButton } from './ActionCard.jsx';
import { useRecordChanges } from './recordChanges.js';
import { useAction } from './useAction.js';
import { displayLabel, formatDate, riskStyle } from './model.js';

const FIRST_ENTRIES = 5;

const ACTION_TEXT = {
  saved: 'Result saved',
  edited: 'Text edited after the save',
  'edit-reverted': 'Edit undone: text matches the save again',
  reviewed: 'Reviewed',
  'review-withdrawn': 'Review withdrawn',
  dossier: 'System dossier generated',
};
const ACTION_ICON = /** @type {const} */ ({
  saved: 'check-mark', edited: 'edit', 'edit-reverted': 'undo', reviewed: 'person-added', 'review-withdrawn': 'person-remove', dossier: 'page',
});
/** @type {Record<string, { title: string, badge: string, appearance: any, tone: any }>} */
const STATUS = {
  intact: { title: 'Decision log verified', badge: 'Verified', appearance: 'success', tone: 'verified' },
  mismatch: { title: 'The saved result does not match the decision log', badge: 'Does not match', appearance: 'moved', tone: 'warning' },
  broken: { title: 'The decision log has been altered', badge: 'Altered', appearance: 'removed', tone: 'error' },
  empty: { title: 'No decisions recorded yet', badge: 'Empty', appearance: 'default', tone: 'information' },
};

const line = xcss({ flexGrow: 1, width: '1px', backgroundColor: 'color.border', minHeight: '12px' });
const fill = xcss({ flexGrow: 1, minWidth: '0px', paddingBlockEnd: 'space.150' });

/** "21 Dec 2026, 14:02 UTC". The log keeps UTC, so the day never depends on who looks. */
export function formatMoment(at) {
  const day = formatDate(at);
  const time = /T(\d{2}:\d{2})/.exec(String(at ?? ''))?.[1];
  return day ? `${day}${time ? `, ${time} UTC` : ''}` : String(at ?? '');
}

const verdictOf = (entry) => (entry.riskLabel ? riskStyle(displayLabel(entry.riskLabel, entry.plainLabel)) : null);

/** One line per entry: "3. 14 Dec 2026 · Result saved · High-risk · 1a2b3c4d5e6f". */
export function entryLine(entry) {
  const parts = [
    `${entry.seq}. ${formatDate(String(entry.at ?? '').slice(0, 10)) ?? entry.at}`,
    ACTION_TEXT[entry.action] ?? entry.action,
    verdictOf(entry)?.short ?? null,
  ].filter(Boolean);
  return parts.join(' · ');
}

/** The entries a finding names first ("Entry 3 was changed after it was written."), so the timeline can mark them. */
export function flaggedEntries(findings) {
  return new Set((findings ?? []).map((text) => Number(/^Entry (\d+)\b/.exec(text)?.[1])).filter(Boolean));
}

/** One decision: what happened, the verdict, when, and the start of its hash. */
function Entry({ entry, flagged, last }) {
  const verdict = verdictOf(entry);
  return (
    <Inline space="space.100" alignBlock="stretch">
      <Stack alignInline="center" space="space.050">
        <LineIcon glyph={flagged ? 'status-error' : ACTION_ICON[entry.action] ?? 'clock'} color={flagged ? 'color.icon.danger' : 'color.icon.subtle'} />
        {last ? null : <Box xcss={line} />}
      </Stack>
      <Box xcss={fill}>
        <Stack space="space.025">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Text weight="medium">{ACTION_TEXT[entry.action] ?? entry.action}</Text>
            {verdict ? <Lozenge appearance={verdict.appearance}>{verdict.short}</Lozenge> : null}
            {flagged ? <Lozenge appearance="removed">Altered</Lozenge> : null}
          </Inline>
          <Inline space="space.075" alignBlock="center" shouldWrap>
            <Text size="small" color="color.text.subtle">{`Entry ${entry.seq} · ${formatMoment(entry.at)}`}</Text>
            {entry.hash ? <Text size="small" color="color.text.subtle">{'Hash '}<Code>{entry.hash}</Code></Text> : null}
          </Inline>
        </Stack>
      </Box>
    </Inline>
  );
}

/** Newest first, joined by a line. A long log opens with its last entries. */
function Timeline({ entries, flagged }) {
  const [all, setAll] = useState(false);
  const newest = [...entries].reverse();
  const long = newest.length > FIRST_ENTRIES + 1;
  const shown = long && !all ? newest.slice(0, FIRST_ENTRIES) : newest;
  return (
    <Stack space="space.0" testId="actpath-log-entries">
      {shown.map((entry, i) => <Entry key={entry.seq} entry={entry} flagged={flagged.has(entry.seq)} last={i === shown.length - 1} />)}
      {long ? (
        <QuietButton icon={all ? 'chevron-up' : 'chevron-down'} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${newest.length} entries`}</QuietButton>
      ) : null}
    </Stack>
  );
}

/**
 * "Verify decision log": checks the hash chain of every save, edit and review of this item, and that what is
 * saved on it now is the last recorded decision. `autoLoad` verifies as soon as the card is shown: use it in a tab
 * that is closed when the panel opens, so opening the panel makes no extra call.
 * @param {{ autoLoad?: boolean, invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function DecisionLog({ autoLoad = false, invoke = bridgeInvoke }) {
  const checking = useAction();
  const [data, setData] = useState(/** @type {any} */ (null));
  const verify = async () => {
    const reply = await checking.run(() => invoke('verifyDecisions'), {
      failed: 'The decision log could not be read. Try again.',
      interrupted: 'Forge did not answer. Try again in a moment.',
    });
    if (reply) setData(reply);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoLoad) verify(); }, [autoLoad]);
  // A save or a review elsewhere in the panel adds an entry: an open log must not keep showing the old one.
  useRecordChanges(() => { if (data) verify(); });

  const status = STATUS[data?.status] ?? null;
  const entries = data?.entries ?? [];
  const intact = data?.status === 'intact';
  // For an intact log our own sentence says that no entry changed, so the finding that says the same is left out.
  const findings = (data?.findings ?? []).filter((text) => !(intact && /^All \d+ entries are unchanged/.test(text)));
  return (
    <ActionCard title="Decision log" testId="actpath-log-card"
      hint="Every save, edit and review is chained to the one before it, so nobody can quietly change the record."
      aside={status ? <Lozenge appearance={status.appearance}>{status.badge}</Lozenge> : null}>
      {status ? (
        <Outcome tone={status.tone} title={status.title} testId="actpath-log">
          {intact && entries.length ? <Text>{`Every hash was recomputed just now. ${entries.length === 1 ? 'The one entry is' : `All ${entries.length} entries are`} unchanged and in order.`}</Text> : null}
          {findings.map((text) => <Text key={text} size="small" color="color.text.subtle">{text}</Text>)}
        </Outcome>
      ) : null}
      {entries.length ? <Timeline entries={entries} flagged={flaggedEntries(findings)} /> : null}
      {checking.kind === 'error' ? <ActionError title="Not verified" message={checking.message} testId="actpath-log-error" /> : null}
      <Inline>
        <LoadingButton isLoading={checking.kind === 'busy'} onClick={verify}>{data ? 'Verify again' : 'Verify decision log'}</LoadingButton>
      </Inline>
    </ActionCard>
  );
}
