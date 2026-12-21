// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'graph-impact-sample': { ready: 'Changed the verdict' },
  'graph-impact-unseen': { ready: 'The check would stop here' },
  'graph-impact-asked': { ready: 'Changed the verdict' },
  'graph-impact-epic': { ready: 'Changed the verdict' },
  'graph-impact-answers': { ready: 'Answered the question' },
  'graph-impact-comment': { ready: 'Changed the verdict' },
  'graph-impact-left-out': { action: 'Leave out this comment', ready: 'Without this comment' },
  'graph-impact-together': { ready: 'Leave out this comment' },
  'graph-impact-any': { ready: 'Leave out this goal' },
  'graph-impact-shared': { ready: 'Not decisive on their own' },
  'graph-impact-same': { ready: 'The verdict is High-risk with or without its 2 linked items. This work item says enough on its own.' },
  'graph-impact-many': { ready: '5 more linked items' },
  'graph-impact-loading': { ready: 'Checking this work item without its linked work…' },
  'graph-impact-failed': { ready: 'The comparison did not finish. The verdict still stands.' },
};
