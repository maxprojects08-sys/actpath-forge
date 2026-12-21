// The words of "What the Teamwork Graph changed", written only from what the graphImpact resolver measured. Each
// sentence states a fact that was checked for this work item (a phrase that is in one text and not in the other, or
// the verdict of a text the rules did run on). Where no such fact exists, a plainer sentence is used.
import { ARTICLES } from '../../legal/articles.js';
import { annexPointOf, annexQuote, plural } from '../components/model.js';
import { verdictLine } from './lines.js';

const JIRA_TYPES = new Set(['epic', 'story', 'task', 'bug', 'initiative', 'feature', 'subtask', 'sub-task']);
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const cap = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const joined = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join(''));
// A word joiner after the hyphen keeps a work item key on one line.
const whole = (key) => key.replace('-', '-\u2060');
const verdictName = (result) => verdictLine(result)?.short ?? 'not enough to decide';
const useIn = (item) => item.words?.find(({ provision }) => provision)?.phrase;
const roleIn = (item) => item.words?.find(({ fact }) => fact)?.phrase;

function short(text, max = 60) {
  if (text.length <= max) return text;
  const space = text.lastIndexOf(' ', max);
  return `${text.slice(0, space > max / 2 ? space : max)}…`;
}

/** A linked item in the middle of a sentence: "its epic PLAT-7", "a comment on it", "the linked page “Model spec”". */
export function nameOf(item) {
  const title = item.title ? ` “${short(item.title)}”` : '';
  if (item.kind === 'rest') return `${item.count} other linked items`;
  if (item.kind === 'comment') return 'a comment on it';
  if (item.kind === 'goal') return `its goal${title}`;
  if (item.kind === 'page') return `the linked page${title}`;
  if (item.kind === 'pullRequest') return `the linked pull request${title}`;
  const type = String(item.type ?? '').toLowerCase();
  const known = JIRA_TYPES.has(type) ? type : null;
  if (item.relation === 'parent') return `its ${known === 'epic' ? 'epic' : 'parent'} ${whole(item.key)}`;
  if (item.relation === 'child') return `its ${known?.startsWith('sub') ? known : `child ${known ?? 'work item'}`} ${whole(item.key)}`;
  return `the linked ${known ?? 'work item'} ${whole(item.key)}`;
}

/** A linked item on its own button and on the card without it: "PLAT-7", "this comment". */
export function shortName(item) {
  return item.key ? whole(item.key) : `this ${{ comment: 'comment', goal: 'goal', page: 'page', pullRequest: 'pull request' }[item.kind]}`;
}

/** The type of a node in the picture, as Jira or Confluence calls it. */
export function typeOf(item) {
  if (item.kind === 'workItem') return item.type ?? (item.relation === 'parent' ? 'Parent' : 'Work item');
  return { comment: 'Comment', goal: 'Goal', page: 'Confluence page', pullRequest: 'Pull request' }[item.kind];
}

/** Linked items (and the group of the rest) that made the difference at the level where the outcome changed. */
function causesOf(impact) {
  const rest = impact.rest ? [{ kind: 'rest', ...impact.rest }] : [];
  return [...impact.items, ...rest].filter((item) => item.effect?.level === impact.change);
}

/** The one sentence a product manager would repeat. */
export function headline(impact) {
  const causes = causesOf(impact);
  const many = COUNT[causes.length] ?? String(causes.length);
  const words = (item) => useIn(item) ?? roleIn(item);
  switch (impact.story) {
    case 'same': {
      const linked = impact.linked === 1 ? 'its linked item' : `its ${impact.linked} linked items`;
      // Words in the work item led to a verdict with duties of its own; a verdict without them needs no such words.
      const why = verdictLine(impact.alone)?.rank < 3 ? 'This work item says enough on its own.' : 'Nothing in its linked work changes it.';
      return `The verdict is ${verdictName(impact.all)} with or without ${linked}. ${why}`;
    }
    case 'one':
      return oneCause(impact, causes[0]);
    case 'any':
      return `${many} linked items lead to this verdict, each on its own: ${
        joined(causes.map((item) => `${nameOf(item)}${words(item) ? ` (“${words(item)}”)` : ''}`))}.`;
    case 'together':
      return `It takes ${many.toLowerCase()} linked items together: ${
        joined(causes.map((item) => (words(item) ? `${nameOf(item)} says “${words(item)}”` : nameOf(item))))}.`;
    case 'several':
      return `More than one linked item made the difference: ${joined(causes.map(nameOf))}.`;
    default:
      // No item is needed every time and none is enough. That can only be said when every item was tested.
      return [...impact.items, ...(impact.rest ? [impact.rest] : [])].every(({ effect }) => effect !== undefined)
        ? 'No single linked item explains the difference. It takes several of them together.'
        : 'The linked work made the difference, but the check stopped before it could be traced to one item.';
  }
}

function oneCause({ alone, all, change }, item) {
  const name = nameOf(item);
  if (useIn(item)) return `On its own, this work item never mentions “${useIn(item)}”. ${cap(name)} does.`;
  if (roleIn(item)) return `On its own, this work item does not say who builds the AI. ${cap(name)} does.`;
  if (change === 'uses') return `The verdict is ${verdictName(all)} either way, but ${name} changes the use it rests on.`;
  if (change === 'duties') return `The verdict is ${verdictName(all)} either way, but ${name} changes the duties.`;
  if (!item.effect.enough) return `Without ${name}, this check would not have said ${verdictName(all)}.`;
  if (alone.status === 'needs_input') return `On its own, this work item is not enough to decide. With ${name}, it is.`;
  return `On its own, this work item comes out as ${verdictName(alone)}. With ${name}, it comes out as ${verdictName(all)}.`;
}

/**
 * A second sentence that says what is at stake, as parts ([{ text, match }], match: in bold), or null when the two
 * cards already say it all.
 */
export function consequence({ alone, all, answered, change }) {
  const plain = (text) => [{ text, match: false }];
  const withBold = (before, bold) => [{ text: before, match: false }, { text: bold, match: true }, { text: '.', match: false }];
  if (alone.status === 'needs_input') {
    if (!answered) return null;
    if (answered.same) return plain('The linked work answers that question, so nobody has to.');
    const instead = answered.duty_count === all.duty_count ? '' : ` instead of ${all.duty_count}`;
    return withBold(
      `${answered.option ? `Answer “${answered.option}”, and` : 'With that question answered,'} this work item alone comes out as `,
      `${verdictName(answered)}, with ${plural(answered.duty_count, 'duty', 'duties')}${instead}`,
    );
  }
  if (change === 'verdict') return withBold('Without the Teamwork Graph, this check would have said ', verdictName(alone));
  if (change === 'uses') {
    const { added, removed } = usesBetween(alone, all);
    return plain(added.length ? `The linked work adds ${joined(added)}.` : `The linked work takes away ${joined(removed)}.`);
  }
  if (change === 'duties') {
    const [before, after] = [alone.system.role, all.system.role];
    const duties = alone.duty_count === all.duty_count ? '' : `: ${plural(all.duty_count, 'duty', 'duties')} instead of ${alone.duty_count}`;
    if (before && after && before !== after) return plain(`With its linked work you are the ${after}, not the ${before}${duties}.`);
    return plain(duties ? `The linked work changes what applies${duties}.` : 'The number of duties stays the same, but not every duty does.');
  }
  return null;
}

/** The Annex III points that `after` has and `before` lacks, and the other way round. */
function usesBetween(before, after) {
  const points = (result) => result.system.annex_iii_points.map(({ point_code }) => `Annex III ${point_code}`);
  const minus = (list, other) => list.filter((point) => !other.includes(point));
  return { added: minus(points(after), points(before)), removed: minus(points(before), points(after)) };
}

/** What a linked item did, in the words shown on it. @param {any} item @param {any} [all] the outcome with all linked work */
export function tagOf(item, all) {
  if (item.effect === undefined) return 'Not checked';
  if (item.effect === null) return 'No effect on the verdict';
  if (item.effect.level === 'verdict') return 'Changed the verdict';
  if (item.effect.level === 'duties') return 'Changed the duties';
  const added = item.without?.status === 'classified' ? usesBetween(item.without, all).added : [];
  return added.length ? `Added ${joined(added)}` : 'Changed the Annex III use';
}

const shortProvision = (provision) => provision.replace('Annex III point ', 'Annex III ');

/** What a matched phrase means for the AI Act, as the engine reported it. */
export function meaningOf(word) {
  if (word.provision) return shortProvision(word.provision);
  return /^You build/.test(word.fact) ? 'you build the AI' : 'someone else builds the AI';
}

/** The provisions a verdict rests on, in a few words, or null when it rests on none in particular. */
export function reasonOf(result) {
  return result.basis.length ? joined(result.basis.map(shortProvision)) : null;
}

/**
 * The first clause of a provision in its official words, with its EUR-Lex link; null when it is not a provision we hold
 * (src/legal). Every point of Article 5(1) starts with the same list of acts, so its quote starts at "the use of".
 */
export function lawOf(provision, max = 130) {
  const law = annexQuote(annexPointOf(provision), Infinity) ?? ARTICLES[provision];
  if (!law) return null;
  const from = /^Article 5\(/.test(provision) ? Math.max(law.text.indexOf('the use of'), 0) : 0;
  const text = law.text.slice(from).replace(/^\d+\. /, '');
  const lead = from ? '…' : '';
  if (text.length <= max) return { text: `${lead}${text}`, url: law.url };
  const start = text.slice(0, max);
  const clause = start.search(/[,;:][^,;:]*$/);
  return { text: `${lead}${start.slice(0, clause > 40 ? clause : start.lastIndexOf(' '))}…`, url: law.url };
}
