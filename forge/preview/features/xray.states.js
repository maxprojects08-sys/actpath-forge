// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'xray-closed': { ready: 'Takes seconds.', wide: true },
  'xray-running': { ready: '24 done, 3 found', wide: true },
  'xray-done': { ready: '9 AI systems nobody has checked.', wide: true },
  'xray-nothing': { ready: 'No unchecked AI system found', wide: true },
  'xray-confirm': { action: 'Add all 5 to the register', ready: 'Add 5 work items to the register?', wide: true },
  'xray-added': { ready: 'Added 4 of 5 to the register', wide: true },
  'xray-stopped': { ready: 'more work items could involve AI', wide: true },
  'xray-error': { action: 'X-ray my backlog', ready: 'Atlassian did not answer', wide: true },
  'xray-live': { action: 'X-ray my backlog', ready: 'AI systems nobody has checked.', wide: true },
};
