import React, { useEffect, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Heading, Inline, Link, LoadingButton, Lozenge, Stack, Text, xcss } from '@forge/react';
import { ActionCard, ActionError, IconRow, Lines, Outcome, QuietButton, Row } from './ActionCard.jsx';
import { firstRows, planGroups, planNoun } from './planView.js';
import { nextStep, useAction, useStateFor } from './useAction.js';
import { formatDate, plural, requestPayload } from './model.js';

const FIRST_ROWS = 5;
const TITLE = 'Compliance plan';
const hintFor = (plan) => `One Jira ${planNoun(plan)} per duty, due on the day the duty starts, with a link to its article.`;

const row = xcss({ borderTopWidth: 'border.width', borderTopStyle: 'solid', borderTopColor: 'color.border', paddingBlock: 'space.100' });
const notice = xcss({ backgroundColor: 'color.background.warning', borderRadius: 'radius.medium', padding: 'space.150' });

const hasDrift = (plan) => Boolean(plan?.drift?.moved?.length || plan?.drift?.missing?.length || plan?.drift?.obsolete?.length);

/** One duty of the plan: what to do, its article, and the sub-task that covers it once there is one. */
function PlanRow({ item }) {
  return (
    <Box xcss={row}>
      <IconRow glyph={item.key ? 'status-success' : 'checkbox-unchecked'} color={item.key ? 'color.icon.success' : 'color.icon.subtle'} label={item.key ? 'Planned' : 'Not planned yet'}>
        <Inline space="space.150" rowSpace="space.025" spread="space-between" alignBlock="baseline" shouldWrap>
          <Text>{item.title ?? item.summary}</Text>
          <Row space="space.150">
            {item.article ? <Text size="small" color="color.text.subtle">{item.url ? <Link href={item.url} openNewTab>{item.article}</Link> : item.article}</Text> : null}
            {item.wrongDue ? <Lozenge appearance="moved">{`due ${formatDate(item.wrongDue) ?? item.wrongDue}`}</Lozenge> : null}
            {item.key ? <Text size="small"><Link href={`/browse/${item.key}`}>{`${item.isNew ? 'created' : 'planned in'} ${item.key}`}</Link></Text> : null}
          </Row>
        </Inline>
      </IconRow>
    </Box>
  );
}

/** The plan as a list, one group per date. Long plans open with the first rows. */
function PlanList({ items, noun }) {
  const [all, setAll] = useState(false);
  const groups = planGroups(items, undefined, noun);
  // Never hide a single row behind a button: that saves no space.
  const short = !all && items.length > FIRST_ROWS + 1;
  return (
    <Stack space="space.150">
      {(short ? firstRows(groups, FIRST_ROWS) : groups).map((group) => (
        <Stack key={group.id} space="space.075">
          <Row>
            <Heading as="h4" size="xxsmall">{group.title}</Heading>
            {group.note ? <Text size="small" color="color.text.subtle">{group.note}</Text> : null}
          </Row>
          <Box>{group.items.map((item) => <PlanRow key={item.dutyId} item={item} />)}</Box>
        </Stack>
      ))}
      {items.length > FIRST_ROWS + 1 ? (
        <QuietButton icon={all ? 'chevron-up' : 'chevron-down'} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</QuietButton>
      ) : null}
    </Stack>
  );
}

/**
 * "Plan the duties": previews one Jira sub-task per duty (due on its legal start date, with the article and EUR-Lex
 * link), then creates the missing ones. An epic gets child work items instead. A second run only adds what is missing.
 * `variant="button"` (the default) is a button until the plan is opened, for a row of actions; `variant="card"` always
 * shows the titled card, for a tab. `onCheckAgain` starts a new check, offered when the linked context has run out.
 * @param {{ answers: any, graphSnapshot?: string, variant?: 'button' | 'card', invoke?: (key: string, payload: any) => Promise<any>, onCheckAgain?: () => any }} props
 */
export function CompliancePlan({ answers, graphSnapshot, variant = 'button', invoke = bridgeInvoke, onCheckAgain }) {
  const subject = [answers, graphSnapshot];
  const payload = requestPayload(answers, graphSnapshot);
  const [plan, setPlan] = useStateFor(subject, /** @type {any} */ (null));
  const [found, setFound] = useStateFor(subject, /** @type {any} */ (null));
  const reading = useAction(subject);
  const creating = useAction(subject);
  const dating = useAction(subject);

  // Sub-tasks from an earlier plan: read once when the panel opens. A plan that no longer matches opens by itself.
  useEffect(() => {
    invoke('planPreview', { ...payload, onlyExisting: true })
      .then((reply) => { if (reply?.ok && reply.plan) setFound(reply.plan); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(subject), invoke]);

  const shown = plan ?? (variant === 'card' || hasDrift(found) ? found : null);
  const noun = planNoun(shown ?? found);

  const preview = async () => {
    const reply = await reading.run(() => invoke('planPreview', payload), {
      failed: 'ActPath could not plan the duties.',
      interrupted: 'Forge did not finish reading the plan. Nothing was created. Try again.',
    });
    if (reply) { creating.reset(); setPlan(reply.plan ?? null); }
  };
  const create = async () => {
    const reply = await creating.run(() => invoke('planCreate', payload), {
      failed: `Jira did not create the ${noun}s.`,
      interrupted: `Forge did not confirm the ${noun}s. Some may exist already: check the plan again, it only adds what is missing.`,
    });
    if (reply) setPlan(reply.plan ?? null);
  };
  const updateDates = async () => {
    if (await dating.run(() => invoke('planUpdateDates', payload), {
      failed: 'The due dates were not updated. Try again.',
      interrupted: 'Forge did not confirm the new due dates. Try again: dates that are already right stay as they are.',
    })) await preview();
  };

  if (!shown) {
    const problem = reading.kind === 'error'
      ? <ActionError title="No compliance plan" message={reading.message} {...nextStep(reading, preview, onCheckAgain)} testId="actpath-plan-error" /> : null;
    const button = (
      <LoadingButton isLoading={reading.kind === 'busy'} onClick={preview}>
        {found && !found.toCreate ? `Open the plan (${plural(found.alreadyPlanned, noun)})` : 'Plan the duties as sub-tasks'}
      </LoadingButton>
    );
    if (variant !== 'card') return problem ?? button;
    return <ActionCard title={TITLE} hint={hintFor(found)} testId="actpath-plan">{problem ?? <Inline>{button}</Inline>}</ActionCard>;
  }

  const created = shown.created ?? null;
  const failed = Number(shown.failed) || 0;
  // When Jira refused part of the batch, its answer no longer says which key belongs to which duty: list the keys instead.
  const keys = new Map(created && !failed ? created.map((c) => [c.dutyId, c.key]) : []);
  const moved = shown.drift?.moved ?? [];
  // A sub-task with another date than its duty says so in its row: it is listed under the date in the law.
  const wrongDue = new Map(moved.map((item) => [item.key, item.oldDue]));
  const items = (shown.items ?? []).map((item) => {
    const key = item.existingKey ?? keys.get(item.dutyId) ?? null;
    return { ...item, key, isNew: keys.has(item.dutyId), wrongDue: wrongDue.get(key) ?? null };
  });
  const planned = items.filter((item) => item.key).length;
  const missing = items.length - planned;
  const obsolete = shown.drift?.obsolete ?? [];
  const busy = creating.kind === 'busy' || dating.kind === 'busy' || reading.kind === 'busy';
  const canClose = plan && !(variant === 'card' && found) && !hasDrift(found);

  return (
    <ActionCard title={TITLE} hint={hintFor(shown)} testId={created ? 'actpath-plan-created' : 'actpath-plan-preview'}
      aside={<Lozenge appearance={missing ? 'default' : 'success'}>{planned ? `${planned} of ${items.length} planned` : `${items.length} to create`}</Lozenge>}>
      {moved.length ? (
        <Box xcss={notice} testId="actpath-plan-moved">
          <Lines space="space.100">
            <Text weight="medium">{moved.length === 1 ? 'One due date no longer matches the law.' : `${moved.length} due dates no longer match the law.`}</Text>
            {moved.map((item) => (
              <Text key={item.key} size="small">
                <Link href={`/browse/${item.key}`}>{item.key}</Link>
                {` is due ${formatDate(item.oldDue) ?? item.oldDue}. ${item.article} applies from ${formatDate(item.newDue) ?? item.newDue}.`}
              </Text>
            ))}
            <Inline><LoadingButton isLoading={dating.kind === 'busy'} isDisabled={busy && dating.kind !== 'busy'} onClick={updateDates}>Update due dates</LoadingButton></Inline>
          </Lines>
        </Box>
      ) : null}
      {dating.kind === 'done' ? <UpdatedDates update={dating.reply.update} /> : null}
      {dating.kind === 'error' ? <ActionError title="Due dates not updated" message={dating.message} /> : null}
      <PlanList items={items} noun={noun} />
      {shown.notListed ? (
        <Text size="small" color="color.text.subtle">{`This plan covers ${items.length} of ${shown.dutyCount} duties. Run it again after the next ActPath update to add the other ${shown.notListed}; nothing is duplicated.`}</Text>
      ) : null}
      {obsolete.length ? (
        <Text size="small" color="color.text.subtle">{`No current duty for ${obsolete.map((item) => item.key).join(', ')}. ActPath leaves ${obsolete.length === 1 ? `this ${noun}` : `these ${noun}s`} in Jira: close ${obsolete.length === 1 ? 'it' : 'them'} if the work is no longer needed.`}</Text>
      ) : null}
      {created?.length || !missing ? <PlanOutcome created={created} failed={failed} noun={noun} /> : null}
      {creating.kind === 'error' ? <ActionError title={noun === 'sub-task' ? 'Sub-tasks not created' : 'Child work items not created'} message={creating.message} {...nextStep(creating, preview, onCheckAgain, 'Check the plan again')} testId="actpath-plan-error" /> : null}
      {reading.kind === 'error' ? <ActionError title="Plan not read" message={reading.message} {...nextStep(reading, preview, onCheckAgain)} testId="actpath-plan-error" /> : null}
      {missing && !created ? (
        <Stack space="space.100">
          <Text weight="medium">{`Add ${plural(missing, noun)} to this work item?`}</Text>
          <Inline space="space.100" alignBlock="center">
            <LoadingButton appearance="primary" isLoading={creating.kind === 'busy'} isDisabled={busy && creating.kind !== 'busy'} onClick={create}>{`Create ${plural(missing, noun)}`}</LoadingButton>
            {canClose ? <Button appearance="subtle" isDisabled={busy} onClick={() => setPlan(null)}>Cancel</Button> : null}
          </Inline>
        </Stack>
      ) : null}
      {failed ? <Inline><LoadingButton isLoading={reading.kind === 'busy'} onClick={preview}>Check the plan again</LoadingButton></Inline> : null}
      {!missing && canClose && !created ? <QuietButton onClick={() => setPlan(null)}>Close</QuietButton> : null}
    </ActionCard>
  );
}

/** What creating did, where the button was. */
function PlanOutcome({ created, failed, noun }) {
  if (created?.length) {
    return (
      <Outcome tone={failed ? 'warning' : 'success'} title={`${plural(created.length, noun)} created${failed ? `, ${failed} refused by Jira` : ''}`}>
        {failed ? (
          <Text size="small">
            {created.map((item, i) => <React.Fragment key={item.key}>{i ? ', ' : ''}<Link href={`/browse/${item.key}`}>{item.key}</Link></React.Fragment>)}
            {'. Check the plan again to see what is missing and add it.'}
          </Text>
        ) : <Text size="small" color="color.text.subtle">Each one links to its article on EUR-Lex. If this project uses due dates, it is due on the day its duty starts.</Text>}
      </Outcome>
    );
  }
  return <Outcome title={`Every duty has a ${noun}`}>{created ? <Text size="small" color="color.text.subtle">Nothing new was created.</Text> : null}</Outcome>;
}

function UpdatedDates({ update }) {
  const updated = update?.updated ?? [];
  const failed = update?.failed ?? [];
  return (
    <Outcome tone={failed.length ? 'warning' : 'success'} title={`${plural(updated.length, 'due date')} updated`} testId="actpath-plan-dates">
      {failed.length ? <Text size="small">{`Jira could not update ${failed.join(', ')}. Check that you can edit ${failed.length === 1 ? 'it' : 'them'}, then try again.`}</Text> : null}
    </Outcome>
  );
}
