// Preview states of the whole panels (panels.jsx), by name: the button to press, if any, and the text to wait for.
// Plain JavaScript, because the Playwright spec imports it too. A name that ends in a tab's name has that tab open.
export const panelStates = {
  'jira-panel': { ready: 'Potential high-risk AI system, Article 6(2) and Annex III' },
  'jira-panel-opening': { ready: 'Checking the work item as it is now. This can take a few seconds.' },
  'jira-panel-saved': { ready: 'Needs human review' },
  'jira-panel-after-save': { action: 'Save to work item', ready: 'Saved on this work item' },
  'jira-panel-plan': { action: 'Plan the duties as sub-tasks', ready: 'Add 8 sub-tasks to this work item?' },
  'jira-panel-changed': { ready: 'Saved on this work item: Minimal risk, 1 Dec 2026. Save again to update it.' },
  'jira-panel-stale': { ready: 'This work item changed after the result was saved' },
  'jira-panel-provider': { ready: 'Provider duties (20)' },
  'jira-panel-prohibited': { ready: 'Stop before anyone uses this in the EU' },
  'jira-panel-offline': { ready: 'Try again' },
  'jira-panel-question': { ready: 'Did you build or provide the AI, or do you use an AI built by someone else?' },
  'jira-panel-prohibited-why': { ready: 'How we got this verdict' },
  'jira-panel-why': { ready: 'How we got this verdict' },
  'jira-panel-review': { ready: 'Mark reviewed' },
  'jira-panel-linked': { ready: 'Publish to Teamwork Graph' },
  'confluence-panel': { ready: 'Page: Candidate ranking service' },
  'confluence-panel-saved': { ready: 'Saved on this page on 14 Dec 2026' },
  'confluence-panel-documents': { ready: 'Create system dossier' },
  'confluence-panel-log': { ready: 'Decision log verified' },
};
