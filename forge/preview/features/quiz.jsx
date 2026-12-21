// Preview screens of "Beat the law", by the names in quiz.states.js.
import React from 'react';
import { BeatTheLaw } from '../../src/frontend/features/BeatTheLaw.jsx';

const answers = (stats) => async (key) => (key === 'quizStats' || key === 'quizFinish' ? { ok: true, stats } : { ok: false });
const fresh = answers({ rounds: 0 });
const played = answers({ rounds: 14, share: 68, since: '2026-12-21', hardest: { name: 'Angry callers', wrong: 6, played: 8 } });

export const screens = {
  'quiz-closed': <BeatTheLaw invoke={fresh} />,
  'quiz-played': <BeatTheLaw invoke={played} />,
  'quiz-question': <BeatTheLaw invoke={fresh} />,
};
