import React, { useState } from 'react';
import { Box, Button, DatePicker, Inline, Label, Link, LoadingButton, Stack, Text, xcss } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { ActionCard, ActionError, Lines, QuietButton, Row } from './ActionCard.jsx';
import { FactRow, FactTile } from './FactTile.jsx';
import { RiskLozenge } from './RiskBadge.jsx';
import { compareDates, upcomingDates } from './dateCompare.js';
import { nextStep, useAction, useStateFor } from './useAction.js';
import { formatDate, plural, requestPayload, viewState } from './model.js';

const FIRST_DUTIES = 5;
const dateField = xcss({ width: '200px' });
const row = xcss({ borderTopWidth: 'border.width', borderTopStyle: 'solid', borderTopColor: 'color.border', paddingBlock: 'space.075' });

/** The classified answer in a reply, or what stands in the way of one. */
function readReply(reply) {
  const view = viewState(reply);
  return view.kind === 'result' || view.kind === 'language-unsure' ? { ok: true, result: view.result }
    : { ok: false, code: reply?.code, error: reply?.error ?? (view.kind === 'question' ? 'Answer the open question first, then compare dates.' : view.message) };
}

function DutyRows({ duties, total }) {
  const [all, setAll] = useState(false);
  const long = duties.length > FIRST_DUTIES + 1;
  const hidden = total - duties.length;
  return (
    <Lines space="space.075">
      <Box>
        {(long && !all ? duties.slice(0, FIRST_DUTIES) : duties).map((duty) => (
          <Box key={duty.id} xcss={row}>
            <Row space="space.150" spread="space-between">
              <Text>{duty.title}</Text>
              <Text size="small" color="color.text.subtle">{duty.eurlex_url ? <Link href={duty.eurlex_url} openNewTab>{duty.article}</Link> : duty.article}</Text>
            </Row>
          </Box>
        ))}
      </Box>
      {long ? <QuietButton icon={all ? 'chevron-up' : 'chevron-down'} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${duties.length}`}</QuietButton> : null}
      {hidden > 0 && (all || !long) ? <Text size="small" color="color.text.subtle">{`And ${plural(hidden, 'more duty', 'more duties')} that this short list leaves out.`}</Text> : null}
    </Lines>
  );
}

/** Before and after, as one sentence, two figures and the duties that make the difference. */
function Comparison({ before, after }) {
  const { day, was, will, added, removed, sameVerdict, difference, sentence, verdictLine } = compareDates(before, after);
  const today = before.provenance?.as_of;
  const count = ({ count: n, total, exact }) => `${exact ? '' : 'at least '}${n} of ${total}`;
  const words = ({ total }) => (total === 1 ? 'duty in force' : 'duties in force');
  const note = (facts, result) => (sameVerdict ? words(facts) : (
    <Stack space="space.075"><Text size="small" color="color.text.subtle">{words(facts)}</Text><Inline><RiskLozenge label={result.verdict?.label} plainLabel={result.verdict?.plain_label} /></Inline></Stack>
  ));
  const tile = (label, facts, result) => (sameVerdict
    ? <FactTile label={label} value={count(facts)} note={note(facts, result)} />
    : <FactTile label={label} value={count(facts)}>{note(facts, result)}</FactTile>);
  const list = added.length ? added : removed;
  return (
    <Lines space="space.150" testId="actpath-date-comparison">
      <Lines space="space.025">
        <Text weight="medium">{sentence}</Text>
        <Text>{verdictLine}</Text>
      </Lines>
      <FactRow>
        {tile(`Today${today ? `, ${formatDate(today) ?? today}` : ''}`, was, before)}
        {tile(formatDate(day) ?? day, will, after)}
      </FactRow>
      {list.length ? (
        <Stack space="space.075">
          <Text weight="medium">{added.length ? `In force by ${formatDate(day) ?? day}, not today` : `In force today, not on ${formatDate(day) ?? day}`}</Text>
          <DutyRows duties={list} total={Math.max(Math.abs(difference), list.length)} />
        </Stack>
      ) : null}
      <Text size="small" color="color.text.subtle">{`Rules as of ${formatDate(day) ?? day}.`}</Text>
    </Lines>
  );
}

/**
 * "What applies on another date?": the same check on a day the user picks, next to today's answer. It never saves.
 * `current` is the result already on screen; without it the card reads today's answer when it is opened, so the panel
 * itself makes no extra call. `onCheckAgain` starts a new check, offered when the linked context of this one has run out.
 * @param {{answers: any, graphSnapshot?: string, current?: any, invoke?: (key: string, payload: any) => Promise<any>, onCheckAgain?: () => any}} props
 */
export function DateWhatIf({ answers, graphSnapshot, current = null, invoke = bridgeInvoke, onCheckAgain }) {
  const subject = [answers, graphSnapshot];
  const [open, setOpen] = useStateFor(subject, false);
  const [day, setDay] = useStateFor(subject, '');
  const reading = useAction(subject);
  const comparing = useAction(subject);
  const before = current ?? reading.reply?.result ?? null;

  // The check on screen already decided that this text describes an AI system, so it is not asked again here.
  const ask = async (extra) => readReply(await invoke('classifyIssue', { ...requestPayload(answers, graphSnapshot), force: true, ...extra }));
  const texts = { failed: 'The dates could not be compared. Try again.', interrupted: 'The date comparison did not finish. Try again.' };
  const start = () => {
    setOpen(true);
    if (!before) reading.run(() => ask({}), texts);
  };
  const compare = async (date) => {
    setDay(date);
    await comparing.run(async () => {
      const [now, then] = await Promise.all([before ? { ok: true, result: before } : ask({}), ask({ asOf: date })]);
      return !now.ok ? now : !then.ok ? then : { ok: true, before: now.result, after: then.result };
    }, texts);
  };
  const close = () => { comparing.reset(); setDay(''); setOpen(false); };
  const picks = before ? upcomingDates(before) : [];
  const busy = comparing.kind === 'busy';

  return (
    <ActionCard title="What applies on another date?" hint="The AI Act starts in steps. Pick a day to see which duties are in force then. Nothing is saved." testId="actpath-date-what-if">
      {open || current ? null : <Inline><Button onClick={start}>Check on another date</Button></Inline>}
      {open || current ? (
        <Stack space="space.150">
          {picks.length ? (
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Text>{picks.length === 1 ? 'Duties start on' : 'Duties start on these days:'}</Text>
              {picks.map((date) => <Button key={date} spacing="compact" isDisabled={busy} isSelected={comparing.kind === 'done' && comparing.reply.after?.provenance?.as_of === date} onClick={() => compare(date)}>{formatDate(date) ?? date}</Button>)}
            </Inline>
          ) : null}
          <Inline space="space.100" rowSpace="space.100" alignBlock="end" shouldWrap>
            <Box xcss={dateField}>
              <Label labelFor="actpath-what-if-date">{picks.length ? 'Or another day' : 'Day'}</Label>
              <DatePicker id="actpath-what-if-date" name="actpath-what-if-date" placeholder="Pick a day" value={day} isDisabled={busy} onChange={(value) => setDay(value ?? '')} />
            </Box>
            <LoadingButton isLoading={busy} isDisabled={!day} onClick={() => compare(day)}>Compare with today</LoadingButton>
            {open ? <Button appearance="subtle" isDisabled={busy} onClick={close}>Close</Button> : null}
          </Inline>
        </Stack>
      ) : null}
      {comparing.kind === 'error' ? <ActionError title="Dates not compared" message={comparing.message} {...nextStep(comparing, () => compare(day), onCheckAgain)} /> : null}
      {comparing.kind === 'done' ? <Comparison before={comparing.reply.before} after={comparing.reply.after} /> : null}
    </ActionCard>
  );
}
