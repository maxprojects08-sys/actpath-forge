// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
const FIND = 'Find a version you can ship';

export const states = {
  'ship-version-closed-banned': { ready: 'This design should not ship as described. ActPath can look for one that can.' },
  'ship-version-closed-high-risk': { ready: 'This design can ship once 8 duties are met. ActPath can look for a lighter version.' },
  'ship-version-checking': { action: FIND, ready: 'Checking 10 design changes against the AI Act' },
  'ship-version-found': { action: FIND, ready: 'Tried 10 design changes. 5 lead to a version you can ship.' },
  'ship-version-found-high-risk': { action: FIND, ready: 'Tried 9 design changes. 4 lead to a lighter version.' },
  'ship-version-found-builder': { action: FIND, ready: 'Tried 8 design changes. 5 lead to a lighter version.' },
  'ship-version-what-does-not-help': { action: 'Show why', ready: 'Hide the reasons' },
  'ship-version-nothing-found': { action: FIND, ready: 'Tried 10 design changes. None leads to a version you can ship.' },
  'ship-version-linked': { action: FIND, ready: 'The deciding words are not in this work item' },
  'ship-version-saved': { action: 'Add this version to the work item', ready: 'Open the comment' },
};
