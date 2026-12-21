// Preview states of the action cards under the verdict (see actions.jsx): the button to press and the text to wait for.
export const actionStates = {
  'action-row': { ready: 'Check again' },
  'save-done': { action: 'Save to work item', ready: 'Saved on this work item' },
  'save-failed': { action: 'Save to work item', ready: 'Not saved on this work item' },
  'plan-idle': { ready: 'Plan the duties as sub-tasks' },
  'plan-preview': { action: 'Plan the duties as sub-tasks', ready: 'Add 8 sub-tasks to this work item?' },
  'plan-created': { action: 'Create 8 sub-tasks', ready: '8 sub-tasks created' },
  'plan-moved': { ready: 'One due date no longer matches the law.' },
  'plan-in-place': { ready: 'Every duty has a sub-task' },
  'review-needed': { ready: 'Next: compare the verdict with the cited articles, then mark it reviewed.' },
  'review-blocked': { ready: 'Next: ask a colleague to open this work item and press Mark reviewed.' },
  stale: { ready: 'Review out of date' },
  reviewed: { ready: 'With the ActPath gate, this review no longer blocks Done' },
  'decision-log-verified': { action: 'Verify decision log', ready: 'Decision log verified' },
  'decision-log-broken': { action: 'Verify decision log', ready: 'The decision log has been altered' },
  'decision-log-mismatch': { action: 'Verify decision log', ready: 'The saved result does not match the decision log' },
};
