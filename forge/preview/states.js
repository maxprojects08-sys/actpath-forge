import { actionStates } from './action-states.js';
import { featureStates } from './feature-states.js';
import { panelStates } from './panel-states.js';

// The browser runner uses these visible names to reach and verify interactive preview states.
export const interactiveStates = {
  ...featureStates,
  ...panelStates,
  'verdict-trace': { ready: 'How we got this verdict' },
  'guided-tour': { ready: 'Guided tour · 1 of 5' },
  settings: { ready: 'Save settings' },
  'setup-check': { action: 'Check my setup', ready: '1 thing to fix' },
  'jira-coverage': { action: 'Find unchecked work items', ready: 'About 12 more matches in Jira' },
  ...actionStates,
};

export function previewDocument(name, body, { interactive = false, wide = false } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
<style>
body{margin:0;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#F8F8F8;color:#292A2E}
main{max-width:${wide ? 1040 : 520}px;margin:24px auto;background:#fff;border-radius:8px;padding:20px}
</style></head><body><main data-state="${name}">${body}</main>${interactive ? '<script type="module" src="./interactive.js"></script>' : ''}</body></html>`;
}
