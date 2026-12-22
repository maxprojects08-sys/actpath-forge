import React from 'react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { Code, Link, LoadingButton, Text, Tooltip } from '@forge/react';
import { ActionError, Outcome } from './ActionCard.jsx';
import { recordChanged } from './recordChanges.js';
import { nextStep, useAction } from './useAction.js';
import { displayLabel, productSearchUrl, requestPayload, riskStyle } from './model.js';

const HINT = {
  issue: 'Adds the verdict, a label and a comment with the duties and articles to this work item, so search, the register and the review gate can use them.',
  page: 'Adds the verdict and a label to this page and shows it in the byline, so search and the register can use them.',
};

/**
 * "Save to page" / "Save to work item": writes the result back where the team works, then says exactly what was
 * written and how to find it again. The resolver re-runs the check server-side before saving.
 * `isSaved` says that this same result is already saved: it can be saved again, but that is no longer the main action.
 * `onCheckAgain` starts a new check, offered when the linked context of this one has run out and saving again cannot work.
 * @param {{ resolverKey: string, answers: any, graphSnapshot?: string, target?: 'page' | 'issue', isSaved?: boolean, invoke?: (key: string, payload: any) => Promise<any>, onSaved?: (r: any) => any, onCheckAgain?: () => any }} props
 */
export function SaveResult({ resolverKey, answers, graphSnapshot, target = 'page', isSaved = false, invoke = bridgeInvoke, onSaved, onCheckAgain }) {
  const saving = useAction([resolverKey, answers, graphSnapshot]);
  const thing = target === 'issue' ? 'work item' : 'page';

  const save = async () => {
    const reply = await saving.run(() => invoke(resolverKey, requestPayload(answers, graphSnapshot)), {
      failed: 'The result was not saved. Try again.',
      interrupted: `Forge did not confirm the save. Reload this ${thing} to see if the result is there, or save again: it replaces the earlier result.`,
    });
    if (!reply) return;
    onSaved?.(reply);
    recordChanged();
  };

  if (saving.kind === 'done') {
    const saved = saving.reply.saved ?? {};
    const risk = saved.property?.riskLabel;
    const query = saved.cql ?? (risk ? `aiActRisk = "${risk}"` : null);
    const verdict = risk ? `${riskStyle(displayLabel(risk, saved.property?.plainLabel)).short} result` : 'Result';
    return (
      <Outcome title={`Saved on this ${thing}`} testId="actpath-saved">
        <Text size="small">{`${verdict}${saved.label ? ` with the label ${saved.label}` : ''}${target === 'issue' && saved.commentId ? ', and a comment lists the duties and articles' : ''}.`}</Text>
        {query ? (
          <Text size="small" color="color.text.subtle">
            {`Find every ${thing} like this one: `}<Code>{query}</Code>{' '}
            <Link href={productSearchUrl(target, query)} openNewTab>{target === 'issue' ? 'Open in Jira search' : 'Open in Confluence search'}</Link>
          </Text>
        ) : null}
      </Outcome>
    );
  }
  if (saving.kind === 'error') {
    return (
      <ActionError title={`Not saved on this ${thing}`} message={saving.message} testId="actpath-save-error"
        {...nextStep(saving, save, onCheckAgain, 'Try saving again')} />
    );
  }
  return (
    <Tooltip content={HINT[target]}>
      <LoadingButton appearance={isSaved ? 'default' : 'primary'} isLoading={saving.kind === 'busy'} onClick={save}>{`Save to ${thing}`}</LoadingButton>
    </Tooltip>
  );
}
