// The words of "What the Teamwork Graph changed", written only from what the graphImpact resolver measured. Each
// sentence states a fact that was checked for this work item (a phrase that is in one text and not in the other, or
// the verdict of a text the rules did run on). Where no such fact exists, a plainer sentence is used.
import { ARTICLES } from '../../legal/articles.js';
import { annexPointOf, annexQuote, plural } from '../components/model.js';
import { verdictLine } from './lines.js';

const JIRA_TYPES = new Set(['epic', 'story', 'task', 'bug', 'initiative', 'feature', 'subtask', 'sub-task']);
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const cap = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
// A word joiner after the hyphen keeps a work item key on one line.
const whole = (key) => key.replace('-', '-\u2060');
const short = (text, max = 60) => (text.length <= max ? text : `${text.slice(0, text.lastIndexOf(' ', max) > 20 ? text.lastIndexOf(' ', max) : max)}…`);
export const joined = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join(''));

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

/** The type above a node of the picture, as Jira or Confluence calls it. */
export function typeOf(item) {
  if (item.kind === 'workItem') return item.type ?? (item.relation === 'parent' ? 'Parent' : 'Work item');
  return { comment: 'Comment', goal: 'Goal', page: 'Confluence page', pullRequest: 'Pull request' }[item.kind];
}

const useOf = (item) => item.words?.find(({ provision }) => provision);
const roleOf = (item) => item.words?.find(({ fact }) => fact);
const verdictName = (result) => verdictLine(result)?.short ?? 'open';

/** Linked items (and the group of the rest) that made the difference at the level where the outcome changed. */
export function causesOf(impact) {
  const rest = impact.rest ? [{ kind: 'rest', ...impact.rest }] : [];
  return [...(impact.items ?? []), ...rest].filter((item) => item.effect && item.effect.level === impact.change);
}

/** The one sentence a product manager would repeat. */
export function headline(impact) {
  const causes = causesOf(impact);
  const said = (item) => useOf(item)?.phrase ?? roleOf(item)?.phrase;
  if (impact.story === 'same') return 'The verdict is the same with and without its linked work.';
  if (impact.story === 'one') {
    const [item] = causes;
    const name = nameOf(item);
    if (useOf(item)) return `On its own, this work item never mentions “${useOf(item).phrase}”. ${cap(name)} does.`;
    if (roleOf(item)) return `On its own, this work item does not say who builds the AI. ${cap(name)} does.`;
    if (impact.change === 'uses') return `The verdict is ${verdictName(impact.all)} either way, but ${name} changes the use it rests on.`;
    if (impact.change === 'duties') return `The verdict is ${verdictName(impact.all)} either way, but ${name} changes the duties.`;
    if (!item.effect.enough) return `Without ${name}, this check would not come out as ${verdictName(impact.all)}.`;
    if (impact.alone.status === 'needs_input') return `On its own, this work item is not enough to decide. With ${name}, it is.`;
    return `On its own, this work item comes out as ${verdictName(impact.alone)}. With ${name}, it comes out as ${verdictName(impact.all)}.`;
  }
  if (impact.story === 'any') {
    const list = causes.map((item) => `${nameOf(item)}${said(item) ? ` (“${said(item)}”)` : ''}`);
    return `${COUNT[causes.length] ?? causes.length} linked items lead to this verdict, each on its own: ${joined(list)}.`;
  }
  if (impact.story === 'together') {
    const list = causes.map((item) => `${nameOf(item)}${said(item) ? ` says “${said(item)}”` : ' matters too'}`);
    return `It takes ${(COUNT[causes.length] ?? String(causes.length)).toLowerCase()} linked items together: ${joined(list)}.`;
  }
  if (impact.story === 'several') return `More than one linked item made the difference: ${joined(causes.map(nameOf))}.`;
  // No item is needed every time and none is enough. That holds only if every item was tested.
  const tested = [...(impact.items ?? []), ...(impact.rest ? [impact.rest] : [])].every(({ effect }) => effect !== undefined);
  return tested
    ? 'No single linked item explains the difference. It takes several of them together.'
    : 'The linked work made the difference, but the check stopped before it could be traced to one item.';
}

/**
 * A second sentence that says what is at stake, as parts ([{ text, match }], match: in bold), or null when the two
 * cards already say it all.
 */
export function consequence(impact) {
  const { alone, all, answered, change } = impact;
  const plain = (text) => [{ text, match: false }];
  if (alone.status === 'needs_input' && answered) {
    if (answered.same) return plain('The linked work answers that question, so nobody has to.');
    const fewer = answered.duty_count < all.duty_count ? ` instead of ${all.duty_count}` : '';
    return [
      { text: answered.option ? `Answer “${answered.option}”, and this work item alone comes out as ` : 'With that question answered, this work item alone comes out as ', match: false },
      { text: `${verdictName(answered)}, with ${plural(answered.duty_count, 'duty', 'duties')}${fewer}`, match: true },
      { text: '.', match: false },
    ];
  }
  if (change === 'uses') {
    const added = minus(points(all), points(alone));
    const removed = minus(points(alone), points(all));
    if (added.length) return plain(`The linked work adds ${joined(added.map((code) => `Annex III ${code}`))}.`);
    return plain(`The linked work takes away ${joined(removed.map((code) => `Annex III ${code}`))}.`);
  }
  if (change === 'duties' && alone.duty_count !== all.duty_count) {
    return plain(`The linked work takes it from ${alone.duty_count} to ${plural(all.duty_count, 'duty', 'duties')}.`);
  }
  return null;
}

/** What a linked item did, in the words shown on it. */
export function tagOf(item) {
  if (item.effect === undefined) return 'Not checked';
  if (item.effect === null) return 'No effect on the verdict';
  return { verdict: 'Changed the verdict', uses: 'Changed the Annex III use', duties: 'Changed the duties' }[item.effect.level];
}

const shortProvision = (provision) => provision.replace('Annex III point ', 'Annex III ');

/** What a matched phrase means for the AI Act, as the engine reported it. */
export function meaningOf(word) {
  if (word.provision) return shortProvision(word.provision);
  return /^You build/.test(word.fact) ? 'you build the AI' : 'someone else builds the AI';
}

/**
 * The official words of a provision, cut to a line or two, with its EUR-Lex link; null when it is not a provision we
 * hold (src/legal). Every point of Article 5(1) starts with the same list of acts, so its quote starts at "the use of".
 */
export function lawOf(provision, max = 120) {
  const point = annexQuote(annexPointOf(provision), max);
  if (point) return { text: point.text, url: point.url };
  const article = ARTICLES[provision];
  if (!article) return null;
  const from = /^Article 5\(/.test(provision) ? Math.max(article.text.indexOf('the use of'), 0) : 0;
  const text = article.text.slice(from).replace(/^\d+\. /, '');
  const cut = text.length > max ? `${text.slice(0, max).replace(/[\s,;:]+\S*$/, '')}…` : text;
  return { text: `${from ? '…' : ''}${cut}`, url: article.url };
}

const points = (result) => (result.system?.annex_iii_points ?? []).map(({ point_code }) => point_code);
const minus = (list, other) => list.filter((code) => !other.includes(code));

/** The provisions a verdict rests on, in a few words, or null when it rests on none in particular. */
export function reasonOf(result) {
  return result.basis?.length ? joined(result.basis.map(shortProvision)) : null;
}

/** A linked item in the title of a card: "except PLAT-7", "except this comment". */
export function exceptOf(item) {
  return item.key ?? `this ${{ comment: 'comment', goal: 'goal', page: 'page', pullRequest: 'pull request' }[item.kind]}`;
}
