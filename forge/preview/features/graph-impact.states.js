// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'graph-impact-sample': { ready: 'Changed the verdict' },
  'graph-impact-epic': { ready: 'Changed the verdict' },
  'graph-impact-comment': { ready: 'Changed the verdict' },
  'graph-impact-together': { ready: 'It takes two linked items together' },
  'graph-impact-any': { ready: 'Two linked items lead to this verdict' },
  'graph-impact-same': { ready: 'The verdict is the same' },
  'graph-impact-many': { ready: 'Changed the verdict' },
  'graph-impact-loading': { ready: 'Checking it without its linked work' },
  'graph-impact-failed': { ready: 'The comparison did not finish' },
};
