import { featureStates } from './feature-states.js';
import { actionStates } from './action-states.js';

// The browser runner uses these visible names to reach and verify interactive preview states.
export const interactiveStates = {
  ...featureStates,
  ...actionStates,
  'verdict-trace': { action: 'How we got this verdict', ready: 'Hide details' },
  'guided-tour': { ready: 'Guided tour · 1 of 5' },
  'graph-partial': { action: 'Check again for context', ready: 'Used 1 related work item and 1 linked Confluence page from Teamwork Graph.' },
  dossier: { action: 'Create system dossier', ready: 'System dossier created' },
  fria: { action: 'Create FRIA draft', ready: 'FRIA draft created' },
  settings: { ready: 'Save settings' },
  'setup-check': { action: 'Check my setup', ready: '1 thing to fix' },
  'incident-clock': { action: 'Report a serious incident', ready: 'Practice run, the duty applies from 2 Dec 2027.' },
  'jira-coverage': { action: 'Find unchecked work items', ready: 'About 12 more matches in Jira' },
};

export function previewDocument(name, body, { interactive = false, wide = false } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
<style>
body{margin:0;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#F8F8F8;color:#292A2E}
main{max-width:${wide ? 1040 : 520}px;margin:24px auto;background:#fff;border-radius:8px;padding:20px}
</style></head><body><main data-state="${name}">${body}</main>${interactive ? '<script type="module" src="./interactive.js"></script>' : ''}</body></html>`;
}
