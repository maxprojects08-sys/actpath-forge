// Preview screens of "Beat the law", by the names in quiz.states.js. The cases are the real ones; the totals are added up
// from 14 rounds by the code that adds them up on a site.
import React from 'react';
import { BeatTheLaw } from '../../src/frontend/features/BeatTheLaw.jsx';
import { QuizCard } from '../../src/frontend/features/QuizCard.jsx';
import { dealRound, scoreRound } from '../../src/quiz/round.js';
import { siteStats, withRound } from '../../src/quiz/totals.js';

const { cases } = dealRound([], { opening: true });
/** A round with these answers, on screen at the last of them or, with `ended`, at the score. */
const roundWith = (answers, ended) => ({
  cases, given: answers.map((answer, index) => ({ id: cases[index].id, answer })), at: ended ? cases.length : answers.length - 1, counted: 'yes',
});

const close = ['banned', 'banned', 'no-special-rules', 'tell-people', 'high-risk'];
const lost = ['high-risk', 'banned', 'no-special-rules', 'tell-people', 'high-risk'];
const good = ['banned', 'banned', 'no-special-rules', 'tell-people', 'banned'];
const perfect = ['banned', 'high-risk', 'no-special-rules', 'tell-people', 'banned'];
const totals = [close, good, lost, good, close, good, perfect, close, good, lost, close, good, close, good]
  .reduce((sum, answers) => withRound(sum, scoreRound(roundWith(answers).given), '2026-12-21'), null);

const site = (stats) => async (key) => (key === 'quizStats' || key === 'quizFinish' ? { ok: true, stats } : { ok: false });
const nothing = () => {};
const card = (round, stats = { rounds: 1 }) => <QuizCard round={round} stats={stats} onPlay={nothing} onChoose={nothing} onNext={nothing} onClose={nothing} />;

export const screens = {
  'quiz-closed': <BeatTheLaw invoke={site({ rounds: 0 })} />,
  'quiz-played': <BeatTheLaw invoke={site(siteStats(totals))} />,
  'quiz-question': <BeatTheLaw invoke={site({ rounds: 0 })} />,
  'quiz-right': card(roundWith(close.slice(0, 1))),
  'quiz-wrong': card(roundWith(close.slice(0, 2))),
  'quiz-score': card(roundWith(close, true)),
  'quiz-score-totals': card(roundWith(lost, true), siteStats(totals)),
  'quiz-not-counted': card({ ...roundWith(perfect, true), counted: 'no' }),
};
