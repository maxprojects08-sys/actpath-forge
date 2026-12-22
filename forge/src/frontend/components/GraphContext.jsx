import React, { useEffect, useState } from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Box, Button, Inline, Link, LoadingButton, Lozenge, Spinner, Stack, Text, xcss } from '@forge/react';
import { ActionCard, ActionError, IconRow, Lines, Outcome, Row } from './ActionCard.jsx';
import { useAction, useStateFor } from './useAction.js';
import { RiskLozenge } from './RiskBadge.jsx';
import { plural } from './model.js';

const row = xcss({ borderTopWidth: 'border.width', borderTopStyle: 'solid', borderTopColor: 'color.border', paddingBlock: 'space.100' });

const SOURCE_ICON = {
  relatedWorkItems: 'work-item', comments: 'comment', goals: 'goal', pullRequests: 'pull-request', linkedConfluencePages: 'page',
};
const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const MAX_REFS = 3;

const PUBLISH_REASONS = {
  not_connected: 'An admin has not connected the ActPath findings connector yet (Atlassian Administration > your organization > Connectors > Add connector > ActPath EU AI Act findings).',
};

const names = (list) => list.map((s) => s.label).join(', ');

/** What a source held: work item keys as links, titles as text. */
function Refs({ refs }) {
  const shown = refs.slice(0, MAX_REFS);
  return (
    <Text size="small" color="color.text.subtle">
      {shown.map((ref, i) => (
        <React.Fragment key={ref}>{i ? ', ' : ''}{ISSUE_KEY.test(ref) ? <Link href={`/browse/${ref}`}>{ref}</Link> : ref}</React.Fragment>
      ))}
      {refs.length > MAX_REFS ? ` and ${refs.length - MAX_REFS} more` : ''}
    </Text>
  );
}

/** One source that gave something: what it is, what ActPath used from it, and which items. */
function SourceRow({ source, used }) {
  const how = [used?.count ? `${used.count} used` : 'used', source.status === 'partial' && 'partial answer', source.via === 'jira' && 'read from Jira'];
  // A comment only has a number, so it is not named.
  const refs = source.id === 'comments' ? [] : used?.refs ?? [];
  return (
    <Box xcss={row}>
      <IconRow glyph={SOURCE_ICON[source.id] ?? 'link'} label="">
        <Lines space="space.025">
          <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
            <Text>{source.label}</Text>
            <Lozenge maxWidth="none" appearance={source.status === 'partial' ? 'inprogress' : 'success'}>{how.filter(Boolean).join(', ')}</Lozenge>
          </Inline>
          {refs.length ? <Refs refs={refs} /> : null}
        </Lines>
      </IconRow>
    </Box>
  );
}

/**
 * Teamwork Graph cards for the Jira issue panel: what context ActPath read around this work item, and a button to
 * publish the finding into Teamwork Graph (or withdraw it). Every action re-reads and re-classifies on the server;
 * the resolvers take the work item from the panel context, never from this component.
 * `inCheck` is true when the panel's main check already used this context: the verdict above is the one with
 * context, so there is nothing to compare and no second check to offer.
 * `initial` is the context the panel's main check already read; when given, the card does not read the graph again.
 * @param {{ answers?: any, canPublish?: boolean, inCheck?: boolean, initial?: any, onRecheck?: () => any, invoke?: (key: string, payload?: any) => Promise<any> }} props
 */
export function GraphContext({ answers, canPublish = true, inCheck = false, initial = null, onRecheck, invoke = bridgeInvoke }) {
  const [read, setRead] = useState(/** @type {any} */ (null));

  useEffect(() => {
    if (initial) return undefined;
    let live = true;
    setRead(null);
    invoke('graphContext')
      .then((reply) => { if (live) setRead(reply ?? { status: 'error', error: 'No answer from Teamwork Graph.' }); })
      .catch(() => { if (live) setRead({ status: 'error', error: 'Teamwork Graph could not be read.' }); });
    return () => { live = false; };
  }, [invoke, initial]);

  const context = initial ?? read ?? { status: 'loading' };
  const sources = Array.isArray(context.sources) ? context.sources : [];
  const used = Array.isArray(context.used) ? context.used : [];
  const attempted = sources.filter((s) => s.status !== 'unconfigured');
  const answered = attempted.filter((s) => s.status === 'ok' || s.status === 'empty').length;
  const gave = sources.filter((s) => s.status === 'ok' || s.status === 'partial');
  const quiet = sources.filter((s) => s.status === 'empty');
  const failed = sources.filter((s) => !['ok', 'partial', 'empty', 'unconfigured'].includes(s.status));
  const notSetUp = sources.filter((s) => s.status === 'unconfigured');
  const incomplete = context.status === 'error' || answered < attempted.length;

  return (
    <Stack space="space.200" testId="actpath-graph-context">
      <ActionCard title="Teamwork Graph"
        hint="The fact that decides a verdict is often in linked work, so ActPath reads that too."
        aside={context.status === 'loading' ? null : <GraphBadge context={context} gave={gave.length} incomplete={incomplete} />}>
        {context.status === 'loading' ? (
          <Row alignBlock="center"><Spinner size="small" label="Reading linked work" /><Text color="color.text.subtle">Reading linked work, comments, goals and pages…</Text></Row>
        ) : null}
        {context.status === 'ok' ? (
          <Lines>
            <Text weight="medium">{context.summary}</Text>
            {inCheck ? <Text size="small" color="color.text.subtle" testId="actpath-graph-in-check">{canPublish ? 'The verdict above already includes this context.' : 'The check above already includes this context.'}</Text> : null}
          </Lines>
        ) : null}
        {context.status === 'error' ? <Text>{`Context not read: ${context.error ?? 'Teamwork Graph is not available.'} The check uses the work item's own text.`}</Text> : null}
        {gave.length ? <Box>{gave.map((s) => <SourceRow key={s.id} source={s} used={used.find((u) => u.id === s.id)} />)}</Box> : null}
        {quiet.length ? <Text size="small" color="color.text.subtle">{`${names(quiet)}: nothing found or not shared.`}</Text> : null}
        {notSetUp.length ? <Text size="small" color="color.text.subtle">{`${names(notSetUp)}: not set up in this copy of ActPath, so not read.`}</Text> : null}
        {context.status === 'ok' && !gave.length && !incomplete ? <Text>Link a related work item or the page that describes the system, then check again.</Text> : null}
        {failed.length || (attempted.length && incomplete) ? (
          <Lines>
            {failed.length ? <Text size="small" color="color.text.subtle">{`${names(failed)}: not available.`}</Text> : null}
            <Text size="small" testId="actpath-graph-partial">{`${answered} of ${attempted.length} sources answered fully. This check may have missed context.`}</Text>
          </Lines>
        ) : null}
        {incomplete && onRecheck ? <Inline><Button iconBefore="refresh" onClick={onRecheck}>Check again for context</Button></Inline> : null}
        {!inCheck && context.status === 'ok' && used.length ? <CheckWithContext answers={answers} invoke={invoke} /> : null}
      </ActionCard>
      {canPublish ? <PublishFinding answers={answers} inCheck={inCheck} invoke={invoke} /> : null}
    </Stack>
  );
}

function GraphBadge({ context, gave, incomplete }) {
  if (context.status === 'error') return <Lozenge>Not read</Lozenge>;
  if (gave) return <Lozenge appearance={incomplete ? 'inprogress' : 'success'}>{`${plural(gave, 'source')} used`}</Lozenge>;
  return <Lozenge>{incomplete ? 'Partly read' : 'Nothing linked'}</Lozenge>;
}

/** The graph's own replies say `status: 'ok'`, not `ok: true`. */
const graphReply = (reply) => ({ ...reply, ok: reply?.status === 'ok' || reply?.status === 'needs_input' });

/** The context was read after the main check: offer the same check with it, and say what it changes. */
function CheckWithContext({ answers, invoke }) {
  const checking = useAction(answers);
  const check = () => checking.run(async () => graphReply(await invoke('classifyWithGraph', answers ? { answers } : {})), {
    failed: 'That did not finish. Try again.',
    interrupted: 'That did not finish. Try again.',
  });
  if (checking.kind === 'done') {
    const reply = checking.reply;
    if (reply.status === 'needs_input') return <Text>{`Even with this context, ActPath needs an answer: ${reply.question ?? 'answer the open question above.'}`}</Text>;
    return (
      <Row alignBlock="center" testId="actpath-graph-verdict">
        <Text>With this context:</Text>
        <RiskLozenge label={reply.label} plainLabel={reply.plainLabel} />
        <Text>{`${reply.plainLabel ?? reply.label}${typeof reply.dutyCount === 'number' ? `, ${plural(reply.dutyCount, 'duty', 'duties')}` : ''}.`}</Text>
      </Row>
    );
  }
  return (
    <Stack space="space.100">
      <Inline><LoadingButton isLoading={checking.kind === 'busy'} onClick={check}>Check again with this context</LoadingButton></Inline>
      {checking.kind === 'error' ? <ActionError title="Not checked with this context" message={checking.message} /> : null}
    </Stack>
  );
}

/** Publish the finding, or take it back. Optional: it needs a project admin and a connected connector. */
function PublishFinding({ answers, inCheck, invoke }) {
  const publishing = useAction(answers);
  const withdrawing = useAction(answers);
  const [state, setState] = useStateFor(answers, /** @type {'none' | 'published' | 'withdrawn'} */ ('none'));
  const busy = publishing.kind === 'busy' || withdrawing.kind === 'busy';

  const publish = async () => {
    const reply = await publishing.run(async () => {
      const raw = await invoke('publishFinding', answers ? { answers } : {});
      const publication = raw?.publication ?? {};
      if (raw?.code === 'graph_project_admin_required') return { ok: true, optional: 'A project admin can publish the finding once an org admin connects the connector.' };
      if (raw?.status === 'needs_input') return { ok: false, error: 'Answer the open question first, then publish.' };
      if (raw?.status !== 'ok') return { ok: false, error: raw?.error };
      if (publication.reason === 'not_connected') return { ok: true, optional: 'An org admin has not connected the ActPath findings connector yet.' };
      if (!publication.published) return { ok: false, error: PUBLISH_REASONS[publication.reason] ?? `Teamwork Graph did not accept the finding: ${publication.reason ?? 'unknown reason'}.` };
      return { ok: true };
    }, { failed: 'The finding was not published. Try again.', interrupted: 'Forge did not confirm the publication. Publish again: it replaces the earlier finding.' });
    if (reply && !reply.optional) { withdrawing.reset(); setState('published'); }
  };
  const withdraw = async () => {
    const reply = await withdrawing.run(async () => {
      const raw = await invoke('withdrawFinding');
      if (raw?.status !== 'ok') return { ok: false, error: raw?.error };
      return raw.withdrawn ? { ok: true } : { ok: false, error: raw.errors?.[0] ?? 'Nothing was withdrawn: the connector is not connected.' };
    }, { failed: 'The finding was not withdrawn. Try again.', interrupted: 'Forge did not confirm that the finding was withdrawn. Try again.' });
    if (reply) { publishing.reset(); setState('withdrawn'); }
  };

  const problem = publishing.kind === 'error' ? publishing.message : withdrawing.kind === 'error' ? withdrawing.message : null;
  const optional = publishing.kind === 'done' ? publishing.reply.optional : null;
  return (
    <ActionCard title="Share the finding" testId="actpath-graph-publish"
      aside={state === 'published' ? <Lozenge appearance="success">Published</Lozenge> : <Lozenge>Optional</Lozenge>}
      hint="Publishes the verdict, duties and articles, so people can find them in Atlassian search and Rovo. It never includes the work item's description or comments.">
      <Inline space="space.100" shouldWrap>
        <LoadingButton isLoading={publishing.kind === 'busy'} isDisabled={busy && publishing.kind !== 'busy'} onClick={publish}>{state === 'published' ? 'Publish again' : 'Publish to Teamwork Graph'}</LoadingButton>
        {state === 'published' ? (
          <LoadingButton appearance="subtle" isLoading={withdrawing.kind === 'busy'} isDisabled={busy && withdrawing.kind !== 'busy'} onClick={withdraw}>Withdraw</LoadingButton>
        ) : null}
      </Inline>
      {state === 'published' ? (
        <Outcome title="Published to Teamwork Graph" testId="actpath-graph-published">
          <Text size="small" color="color.text.subtle">It can now appear in Atlassian search and Rovo, linked to this work item.</Text>
        </Outcome>
      ) : null}
      {state === 'withdrawn' ? <Outcome title="The finding was removed from Teamwork Graph" /> : null}
      {optional ? (
        <Outcome tone="information" title="Not published">
          <Text size="small">{`${optional} ${inCheck ? 'The check above already used Teamwork Graph context.' : 'You can still use the check, save the result and plan the duties.'}`}</Text>
        </Outcome>
      ) : null}
      {problem ? <ActionError title="That did not work" message={problem} /> : null}
      {state === 'none' && !optional ? <Text size="small" color="color.text.subtle">Needs a project admin, and an org admin who connected the ActPath findings connector. The check and the plan work without it.</Text> : null}
    </ActionCard>
  );
}
