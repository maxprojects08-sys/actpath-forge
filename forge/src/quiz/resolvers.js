// UI resolvers of "Beat the law". Helpers are described in ../features/resolvers.js.
import { ActPathError } from '../actpath.js';
import { scoreRound } from './round.js';
import { addRound, readTotals } from './store.js';
import { siteStats } from './totals.js';

/** @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver @param {any} helpers */
export function defineQuizResolvers(resolver, { panelFailure }) {
  resolver.define('quizStats', async () => {
    try { return { ok: true, stats: siteStats(await readTotals()) }; } catch (error) { return panelFailure(error); }
  });

  // Only case ids and answers are read from the browser. The score is worked out here, and nothing about the player is
  // read or stored: the context, which holds the account id, is not even taken from the request.
  resolver.define('quizFinish', async ({ payload }) => {
    try {
      const score = scoreRound(payload?.answers);
      if (!score) throw new ActPathError('These answers are not a finished round, so they were not counted.', 400);
      return { ok: true, score, stats: siteStats(await addRound(score)) };
    } catch (error) { return panelFailure(error, 'save'); }
  });
}
