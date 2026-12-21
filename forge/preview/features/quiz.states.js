// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'quiz-closed': { ready: 'Can you spot a banned AI', wide: true },
  'quiz-played': { ready: 'Played 14 times on this site', wide: true },
  'quiz-question': { action: 'Play', ready: 'Case 1 of 5', wide: true },
};
