// The words of "What the Teamwork Graph changed", written only from what the graphImpact resolver measured. Each
// sentence states a fact that was checked for this work item (a phrase that is in one text and not in the other, or
// the verdict of a text the rules did run on). Where no such fact exists, a plainer sentence is used.
import { ARTICLES } from '../../legal/articles.js';
import { annexPointOf, annexQuote, plural } from '../components/model.js';
import { verdictLine } from './lines.js';

const JIRA_TYPES = new Set(['epic', 'story', 'task', 'bug', 'initiative', 'feature', 'subtask', 'sub-task']);
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const cap = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const joined = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join(''));
// A word joiner after the hyphen keeps a work item key on one line.
const whole = (key) => key.replace('-', '-\u2060');
const useIn = (item) => item.words?.find(({ provision }) => provision)?.phrase;
const roleIn = (item) => item.words?.find(({ fact }) => fact)?.phrase;

/** What a check comes out as, in a few words: the verdict, or why there is none. */
export const outcomeName = (result) => verdictLine(result)?.short ?? (result.question ? 'Not enough to decide' : 'No AI system described');

function short(text, max = 60) {
  if (text.length <= max) return text;
  const space = text.lastIndexOf(' ', max);
  return `${text.slice(0, space > max / 2 ? space : max)}…`;
}

/** The last two words stay together, so no line on screen holds a single word. */
export const together = (text) => text.replace(/ (\S+)$/, '\u00a0$1');

/** A linked item in the middle of a sentence: "its epic PLAT-7", "a comment on it", "the linked page “Model spec”". */
export function nameOf(item) {
  const title = item.title ? ` “${short(item.title)}”` : '';
  if (item.kind === 'rest') return `${item.items.length} other linked items`;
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

/** Several linked items as the subject of a sentence: two by name, more of them by number (a group counts as several). */
function namesOf(causes) {
  if (causes.length > 2) return `${causes.some(({ kind }) => kind === 'rest') ? 'several' : COUNT[causes.length]} linked items`;
  return causes.every(({ kind }) => kind === 'comment') ? 'two comments on it' : joined(causes.map(nameOf));
}

/** The one sentence a product manager would repeat. */
export function headline(impact) {
  const { alone, all, change, story, linked, items, rest } = impact;
  const causes = causesOf(impact);
  if (story === 'same') {
    // Words in the work item led to a verdict with duties of its own; a verdict without them needs no such words.
    const why = verdictLine(alone)?.rank < 3 ? 'This work item says enough on its own.' : 'Nothing in its linked work changes it.';
    return `The verdict is ${outcomeName(all)} with or without ${linked === 1 ? 'its linked item' : `its ${linked} linked items`}. ${why}`;
  }
  if (story === 'none') {
    // No item is needed every time and none is enough. That can only be said when every item was tested.
    return [...items, ...(rest ? [rest] : [])].every(({ effect }) => effect !== undefined)
      ? 'No single linked item explains the difference. It takes several of them together.'
      : 'The linked work made the difference, but the check stopped before it could be traced to one item.';
  }
  if (story === 'one') return oneCause(impact, causes[0]);
  if (change !== 'verdict') {
    const how = { any: 'each ', together: 'together ' }[story] ?? '';
    return `The verdict is ${outcomeName(all)} either way, but ${namesOf(causes)} ${how}change ${WHAT[change]}.`;
  }
  if (story === 'any') return `${cap(namesOf(causes))} each lead to this verdict on their own.`;
  if (story === 'several') return `${cap(namesOf(causes))} made the difference.`;
  const said = causes.map(sayingOf);
  if (causes.length > 2 || said.includes(null)) return `It takes ${namesOf(causes)} together to reach this verdict.`;
  const [one, other] = causes.every(({ kind }) => kind === 'comment') ? ['one comment on it', 'another'] : causes.map(nameOf);
  return `It takes two linked items together: ${one} says “${said[0]}” and ${other} says “${said[1]}”.`;
}

/** The words of a linked item that the headline quotes: those behind the provision, or those on who builds the AI. */
const sayingOf = (item) => useIn(item) ?? roleIn(item) ?? null;
/** What changed when the verdict did not. */
const WHAT = { uses: 'the use it rests on', duties: 'the duties' };

function oneCause({ alone, all, change }, item) {
  const name = nameOf(item);
  if (alone.status === 'no_ai' && item.effect.enough) return `On its own, this work item does not seem to describe an AI system. ${cap(name)} does.`;
  if (useIn(item)) return `On its own, this work item never mentions “${useIn(item)}”. ${cap(name)} does.`;
  if (roleIn(item) && alone.status === 'needs_input') return `On its own, this work item does not say who builds the AI. ${cap(name)} does.`;
  if (change !== 'verdict') return `The verdict is ${outcomeName(all)} either way, but ${name} changes ${WHAT[change]}.`;
  if (!item.effect.enough) return `Without ${name}, this check would not have said ${outcomeName(all)}.`;
  if (alone.status === 'needs_input') return `On its own, this work item is not enough to decide. With ${name}, it is.`;
  return `On its own, this work item comes out as ${outcomeName(alone)}. With ${name}, it comes out as ${outcomeName(all)}.`;
}

/**
 * A second sentence that says what is at stake, as parts ([{ text, match }], match: in bold), or null when the two
 * cards already say it all. `fromJira`: some of the linked work was read from Jira, not from the graph.
 */
export function consequence({ alone, all, answered, change, fromJira = false }) {
  const plain = (text) => [{ text, match: false }];
  const withBold = (before, bold) => [{ text: before, match: false }, { text: bold, match: true }, { text: '.', match: false }];
  if (alone.status === 'needs_input') {
    if (!answered) return null;
    if (answered.same) return plain('The linked work answers that question, so nobody has to.');
    const instead = answered.duty_count === all.duty_count ? '' : ` instead of ${all.duty_count}`;
    return withBold(
      `${answered.option ? `If you answer “${answered.option}”` : 'With that question answered'}, this work item alone comes out as `,
      `${outcomeName(answered)}, with ${plural(answered.duty_count, 'duty', 'duties')}${instead}`,
    );
  }
  if (change === 'verdict') return withBold(`Without ${fromJira ? 'its linked work' : 'the Teamwork Graph'}, this check would have said `, outcomeName(alone));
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

/** The label over the linked items that are no cause. Only when the causes reach the verdict without them had they no part in it. */
export function quietLabel(complete, count) {
  if (complete) return 'No effect on the verdict';
  return count === 1 ? 'Not decisive on its own' : 'Not decisive on their own';
}

/** What a linked item did, in the words shown on it. */
export function tagOf(item, { all, answered }) {
  // With its question answered the work item alone reaches the same verdict, so the answer is all this item gave.
  if (item.effect.level === 'verdict') return answered?.same ? 'Answered the question' : 'Changed the verdict';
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
 * The start of a provision in its official words, with its EUR-Lex link; null when it is not a provision we hold
 * (src/legal). It stops at the first clause that says what the provision is about and never runs past its first
 * sentence. Every point of Article 5(1) starts with the same list of acts, so its quote starts at "the use of".
 */
export function lawOf(provision) {
  const law = annexQuote(annexPointOf(provision), Infinity) ?? ARTICLES[provision];
  if (!law) return null;
  // Points 6 and 7 of Annex III first list the authorities they are about, so those quotes run on to the use itself.
  const [min, max] = /^Annex III point [67]\(/.test(provision) ? [150, 300] : [80, 240];
  const from = /^Article 5\(/.test(provision) ? Math.max(law.text.indexOf('the use of'), 0) : 0;
  const [sentence] = law.text.slice(from).replace(/^\d+\. /, '').split(/(?<=\.)\s+(?=[A-Z])/);
  const clause = sentence.slice(min).search(/[,;:]/);
  const end = clause < 0 ? sentence.length : min + clause;
  const text = sentence.slice(0, end <= max ? end : sentence.lastIndexOf(' ', max));
  return { text: `${from ? '…' : ''}${text}${text === sentence ? '' : '…'}`, url: law.url };
}
