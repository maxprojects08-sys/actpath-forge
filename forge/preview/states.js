import { featureStates } from './feature-states.js';

// The browser runner uses these visible names to reach and verify interactive preview states.
export const interactiveStates = {
  ...featureStates,
  'verdict-trace': { action: 'How we got this verdict', ready: 'Hide details' },
  'guided-tour': { ready: 'Read the verdict' },
  'graph-partial': { action: 'Check again for context', ready: 'Used 1 related work item and 1 linked Confluence page from Teamwork Graph.' },
  stale: { ready: 'Review out of date' },
  reviewed: { ready: 'Reviewed by a person' },
  'review-blocked': { ready: 'Someone else must review this result.' },
  'plan-preview': { action: 'Plan the duties as sub-tasks', ready: 'Add 1 sub-task to this work item?' },
  dossier: { action: 'Create system dossier', ready: 'System dossier created' },
  fria: { action: 'Create FRIA draft', ready: 'FRIA draft created' },
  'decision-log-verified': { action: 'Verify decision log', ready: 'Decision log verified' },
  'decision-log-broken': { action: 'Verify decision log', ready: 'The decision log has been altered' },
  'incident-clock': { action: 'Report a serious incident', ready: 'Practice run, the duty applies from 2 Dec 2027.' },
  'jira-coverage': { action: 'Find unchecked work items', ready: 'About 12 more matches in Jira' },
  // Guided tour: one state per step, then the tour closed and a sample the tour does not stop at.
  'guided-tour-2': { ready: 'Check a system nobody has checked' },
  'guided-tour-3': { ready: 'Answer one question' },
  'guided-tour-4': { ready: 'Turn the duties into work' },
  'guided-tour-5': { ready: 'See what linked work adds' },
  'guided-tour-6': { ready: 'See every system in one place' },
  'guided-tour-closed': { ready: 'Show the guided tour' },
  'guided-tour-other': { ready: 'Sample work item' },
  // Settings: the setup check runs by itself, and Save waits for a change.
  settings: { ready: 'Ready' },
  'settings-defaults': { ready: 'Checking your setup…' },
  'settings-unsaved': { ready: 'Unsaved changes' },
  'settings-saved': { ready: 'Saved. The settings are active now.' },
  'settings-save-failed': { ready: 'The settings were not saved' },
  'setup-check': { ready: '2 things to fix' },
  'setup-check-all': { action: 'Show all checks', ready: 'Hide the details' },
  'setup-check-failed': { ready: 'The setup check did not finish' },
  // "Start here" in the register.
  'register-start': { ready: 'Start here: see ActPath on sample work items' },
  'register-start-loading': { ready: 'Start here: see ActPath on sample work items' },
  'register-start-no-project': { ready: 'You need a project first' },
  'register-start-pick': { action: 'Use another project', ready: 'Start here: see ActPath on sample work items' },
  'register-start-creating': { action: 'Create sample work items', ready: 'Creating your sample work items' },
  'register-start-checking': { action: 'Create sample work items', ready: 'Checking the samples against the EU AI Act' },
  'register-start-done': { action: 'Create sample work items', ready: 'Next: Hiring assistant' },
  'register-start-partial': { action: 'Create sample work items', ready: '1 sample not created' },
  'register-start-error': { action: 'Create sample work items', ready: 'The sample work items were not created' },
  'register-start-existing': { ready: 'Next: Customer support chatbot' },
  'register-start-linked': { ready: 'Next: Train the scoring model for the new ranking service' },
  'register-start-finished': { ready: 'You have checked every sample that waited for you' },
  'register-start-confirm': { action: 'Remove the samples', ready: 'Remove the sample work items from AI systems (AI)?' },
  'register-start-removed': { ready: '7 sample work items removed' },
};

export function previewDocument(name, body, { interactive = false, wide = false } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
<style>
body{margin:0;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#F8F8F8;color:#292A2E}
main{max-width:${wide ? 1040 : 520}px;margin:24px auto;background:#fff;border-radius:8px;padding:20px}
</style></head><body><main data-state="${name}">${body}</main>${interactive ? '<script type="module" src="./interactive.js"></script>' : ''}</body></html>`;
}
