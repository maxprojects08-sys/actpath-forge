// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'xray-closed': { ready: 'Takes seconds. Nothing is written until you add a result to the register.', wide: true },
  'xray-running': { ready: 'Searched 48,234 work items. Checking 57 that could involve AI: 24 done, 3 found.', wide: true },
  'xray-done': { ready: '9 AI systems nobody has checked. 1 should not ship as described.', wide: true },
  'xray-nothing': { ready: 'Clear X-ray: nothing beyond the general duties.', wide: true },
  'xray-confirm': { action: 'Add all 5 to the register', ready: 'Add 5 work items to the register?', wide: true },
  'xray-added': { ready: 'Added 4 of 5 to the register', wide: true },
  'xray-stopped': { ready: 'About 273 more work items could involve AI and are not checked yet.', wide: true },
  'xray-error': { action: 'X-ray my backlog', ready: 'Atlassian did not answer', wide: true },
  'xray-live': { action: 'X-ray my backlog', ready: '9 AI systems nobody has checked. 1 should not ship as described.', wide: true },
};
