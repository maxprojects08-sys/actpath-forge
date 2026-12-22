// Which design changes "Find a version you can ship" tries for a verdict. Pure and small, because the panel uses it as
// well: to say how many changes are being checked, and to stay out of the way when there is nothing to improve.
import { verdictLine } from '../frontend/features/lines.js';
import { BELIEFS } from './beliefs.js';
import { decidingProvisions } from './law.js';
import { REDESIGNS } from './redesigns.js';

/** Redesigns tried per search, next to the role change and the changes people believe in. */
export const MAX_REDESIGNS = 6;
/** The Annex III use a banned practice usually comes with: the same function, so the same redesigns answer both. */
const SAME_PRACTICE = {
  'Article 5(1)(d)': 'Annex III point 6(d)', 'Article 5(1)(e)': 'Annex III point 1(a)', 'Article 5(1)(f)': 'Annex III point 1(c)',
  'Article 5(1)(g)': 'Annex III point 1(b)', 'Article 5(1)(h)': 'Annex III point 1(a)',
};

const ROLE_CHANGES = {
  provider: { id: 'buy-it', kind: 'role', role: 'deployer', title: 'Buy it instead of building it', givesUp: 'The vendor owns the model, not you' },
  deployer: { id: 'build-it', kind: 'role', role: 'provider', title: 'Build it yourself instead of buying it', givesUp: 'Your own team carries the work' },
};

/**
 * The changes to try, best guess first. `count` is 0 when there is nothing to improve.
 * @param {any} result the classified answer on screen
 * @param {string} [text] the description it was read from
 */
export function planChanges(result, text = '') {
  const none = { main: null, redesigns: [], role: null, beliefs: [], count: 0 };
  const before = verdictLine(result);
  if (!before || before.rank > 1) return none;
  const provisions = decidingProvisions(result);
  const [main] = provisions;
  if (!main) return none;
  const fits = (entry) => !(entry.when && !entry.when.test(text)) && !(entry.unless && entry.unless.test(text));
  const redesigns = [];
  for (const provision of provisions) {
    if (provision !== main && provision === SAME_PRACTICE[main]) continue;
    // The ones made for the world of this text (a school, a shop, a hospital) go before the general ones.
    const answering = REDESIGNS.filter((entry) => entry.answers.includes(provision) && fits(entry) && !redesigns.some(({ id }) => id === entry.id))
      .sort((a, b) => Number(Boolean(b.when)) - Number(Boolean(a.when)));
    // A second provision in the same text gets its two closest redesigns; the exception only ever answers the main one.
    redesigns.push(...(provision === main ? answering : answering.filter((entry) => !entry.task).slice(0, 2)).map((entry) => ({ ...entry, kind: 'redesign', provision })));
  }
  const tried = redesigns.slice(0, MAX_REDESIGNS);
  if (!tried.length) return none;
  // Article 5(1)(h) is only about using the system, so there is no builder to switch with.
  const role = main === 'Article 5(1)(h)' ? null : ROLE_CHANGES[result.system?.role] ?? null;
  const beliefs = BELIEFS.filter((belief) => belief.offered(main, result)).map((belief) => ({ ...belief, kind: 'belief' }));
  return { main, redesigns: tried, role, beliefs, count: tried.length + (role ? 1 : 0) + beliefs.length };
}

