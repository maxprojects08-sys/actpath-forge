// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'quiz-closed': { ready: 'Can you spot a banned AI? Five cases from the European Commission’s guidelines, one minute.', wide: true },
  'quiz-played': { ready: 'Played 14 times on this site since 21 Dec 2026, 69% right. Most people get “Angry callers” wrong.', wide: true },
  'quiz-question': { action: 'Play', ready: 'Case 1 of 5', wide: true },
  'quiz-right': { ready: 'Right. This is banned.', wide: true },
  'quiz-wrong': { ready: 'Not this time. This is high-risk.', wide: true },
  'quiz-score': { ready: 'You beat the law 3 to 2', wide: true },
  'quiz-score-totals': { ready: 'The law wins 3 to 2', wide: true },
  'quiz-not-counted': { ready: 'This round could not be added to the totals of your site. Your score is not affected.', wide: true },
};
