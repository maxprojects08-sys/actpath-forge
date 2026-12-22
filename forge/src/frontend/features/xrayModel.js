// What the backlog X-ray shows, worked out from the answers of the resolvers in src/xray. No React and no Forge here,
// so every sentence and every order on screen can be tested.
import { ANNEX_III } from '../../legal/annex-iii.js';
import { ARTICLES } from '../../legal/articles.js';
import { annexPointOf, eurlexUrlFor, plural } from '../components/model.js';
import { noticeOf, verdictLine } from './lines.js';

/** Work items checked in one go. A short rest is checked too, so nobody has to ask for "the next 3". */
export const RUN_SIZE = 60;
const SHORT_REST = 20;

export const formatCount = (count) => Number(count).toLocaleString('en-US');

/** The verdict line of a finding, for the shared colours and words of features/lines.js. */
export const lineOf = (item) => verdictLine({
  status: 'classified', verdict: { label: item?.label, plain_label: item?.plainLabel }, duty_count: item?.dutyCount ?? 0, duty_ids: item?.dutyIds,
});

/** Outcomes a person should look at. A finding they answered stays in the list, whatever the answer led to. */
export const isListed = (item) => item?.outcome === 'finding' || item?.outcome === 'question' || Boolean(item?.answered);

/**
 * The group a checked work item counts in. Order matters: it is the order on screen, most serious first.
 * `one` and `many` finish the sentence "2 ...".
 */
export const GROUPS = [
  { id: 'prohibited', labels: ['PROHIBITED', 'POSSIBLY PROHIBITED'], name: 'Possibly prohibited', says: 'Do not ship as described' },
  { id: 'high', labels: ['HIGH-RISK'], name: 'High-risk', says: 'Strict duties come first' },
  { id: 'gpai', labels: ['GPAI'], name: 'General-purpose AI', says: 'Duties of a model provider' },
  { id: 'transparency', labels: ['TRANSPARENCY'], name: 'Transparency duties', says: 'Say that it is AI' },
  { id: 'question', labels: [], name: 'Needs your answer', says: 'One fact is missing' },
  { id: 'general', labels: ['MINIMAL', 'NOT HIGH-RISK', 'OUT OF SCOPE'], name: 'General duties only', says: 'Nothing more found' },
];
const FOUND = GROUPS.filter(({ id }) => id !== 'general');

/** Which group an item belongs to: a verdict group, 'question', 'general', or null when it says nothing about AI. */
export function groupOf(item) {
  if (item?.outcome === 'question') return 'question';
  if (item?.outcome === 'finding') return GROUPS.find(({ labels }) => labels.includes(lineOf(item)?.key))?.id ?? 'general';
  return item?.outcome === 'general' ? 'general' : null;
}

/** Counts per group, and what the run could not say anything about. */
export function tally(items) {
  const count = (test) => items.filter(test).length;
  const groups = Object.fromEntries(GROUPS.map(({ id }) => [id, count((item) => groupOf(item) === id)]));
  return {
    ...groups,
    listed: count(isListed),
    saved: count(({ saved }) => saved === true),
    unsaid: count((item) => isListed(item) && item.saysAi === false),
    noAi: count(({ outcome }) => outcome === 'no-ai'),
    failed: count(({ outcome }) => outcome === 'failed'),
    unreadable: count(({ outcome }) => outcome === 'unreadable'),
    skipped: count(({ outcome }) => outcome === 'skipped'),
    checked: count(({ outcome }) => !['failed', 'unreadable', 'skipped'].includes(outcome)),
  };
}

const groupRank = (item) => { const at = FOUND.findIndex(({ id }) => id === groupOf(item)); return at < 0 ? FOUND.length : at; };

/** Most serious first, open questions after the verdicts, then the newest. */
export function worstFirst(items) {
  return [...items].sort((a, b) => groupRank(a) - groupRank(b)
    || String(b.updated ?? '').localeCompare(String(a.updated ?? '')) || a.key.localeCompare(b.key, 'en', { numeric: true }));
}

/**
 * The sentence a manager repeats. Says the worst that is true, and nothing more.
 * @param {Record<string, number>} counts from tally() @param {boolean} complete nothing is left to check
 */
export function headline(counts, complete) {
  if (!counts.listed) return !complete ? 'Nothing found so far.' : counts.checked ? 'Nothing found beyond the general duties.' : 'No unchecked AI system found.';
  if (counts.saved === counts.listed) return counts.saved === 1 ? 'The AI system found is now in the register.' : `All ${counts.saved} AI systems found are now in the register.`;
  if (counts.saved) return `${counts.saved} of ${counts.listed} AI systems found are now in the register.`;
  const systems = `${plural(counts.listed, 'AI system')} nobody has checked.`;
  if (counts.prohibited) return `${systems} ${counts.prohibited} should not ship as described.`;
  if (counts.high) return `${systems} ${counts.high === 1 ? '1 looks' : `${counts.high} look`} high-risk.`;
  if (counts.gpai || counts.transparency) return `${systems} None looks prohibited or high-risk.`;
  return `${systems} ${counts.listed === 1 ? 'It needs' : 'Each needs'} one answer from you.`;
}

/** Where the search looked. Jira does not always say how many work items there are. */
const placeSearched = (total) => (Number.isInteger(total) ? `${formatCount(total)} work items` : 'your Jira site');

/** The live line while a run is going: also what a screen reader hears. */
export const progressLine = ({ total, toCheck, done, found }) => `Searched ${placeSearched(total)}. Checking ${toCheck} that could involve AI: ${done} done, ${found} found.`;

/**
 * What was searched and checked, under the headline. `candidates` could involve AI and were read; `unread` more wait in
 * Jira by its own estimate (null when it did not say), if there is a next page (`more`).
 */
export function searchedLine({ total, checked, candidates, more, unread, seconds }) {
  if (!candidates) return `Searched ${placeSearched(total)}. None that you can see describes AI without a result.`;
  const all = more ? `about ${formatCount(candidates + (unread ?? 0))}` : `the ${formatCount(candidates)}`;
  const which = more && unread === null ? `the first ${formatCount(checked)}`
    : checked < candidates || more ? `${formatCount(checked)} of ${all}` : candidates === 1 ? 'the one' : all;
  return `Searched ${placeSearched(total)}${seconds ? ` in ${plural(seconds, 'second')}` : ''} and ran the AI Act on ${which} that could involve AI.`;
}

/** What the tiles leave out, so the numbers on screen add up. Null when there is nothing to say. */
export function restLine(counts) {
  const parts = [
    [counts.noAi, 'say that no AI is in use', 'says that no AI is in use'],
    [counts.skipped, 'got a result in the meantime', 'got a result in the meantime'],
    [counts.unreadable, 'could not be read, because they are gone or not visible to you', 'could not be read, because it is gone or not visible to you'],
    [counts.failed, 'could not be checked', 'could not be checked'],
  ].filter(([count]) => count).map(([count, many, one]) => `${count} ${count === 1 ? one : many}`);
  return parts.length ? `Not counted above: ${parts.join('; ')}.` : null;
}

/** What a next run would do: { line, button }, or null when everything has been checked. */
export function nextRun({ waiting, failed, more, unread }) {
  if (!waiting && !more) return failed ? { line: null, button: `Check ${failed} again` } : null;
  const left = waiting + failed + (unread ?? 0);
  const count = more && unread === null ? 'More work items' : `${more ? 'About ' : ''}${formatCount(left)} more work item${left === 1 ? '' : 's'}`;
  const size = waiting + failed + (more ? unread ?? RUN_SIZE : 0);
  // The estimate counts words, not systems, so a last small run gets no number it may not reach.
  const button = more && nextRunSize(size) === size ? 'Check the rest' : size === 1 ? 'Check the last one' : `Check the next ${nextRunSize(size)}`;
  return { line: `${count} could involve AI and ${left === 1 && !more ? 'is' : 'are'} not checked yet.`, button };
}

/** What a keyword search would have missed. Null when every finding says "AI" itself. */
export function unsaidLine({ unsaid }) {
  if (!unsaid) return null;
  return unsaid === 1 ? '1 of them never says “AI”: ActPath found it by what it does.' : `${unsaid} of them never say “AI”: ActPath found them by what they do.`;
}

const lower = (sentence) => sentence.charAt(0).toLowerCase() + sentence.slice(1);

// Section B products, such as cars and aircraft: high-risk with no duty listed here.
const OWN_SECTOR = 'under the approval rules of its own sector';
const mustSay = ({ tell, mark }) => [tell && 'people must be told', mark && 'its output must be marked as AI-made'].filter(Boolean).join(' and ');
// What a verdict asks for, to finish the sentence "If you build it, ...".
const CONSEQUENCE = {
  prohibited: () => 'do not ship it as described', high: (duties, count) => `it is high-risk, ${count ? `with ${duties}` : OWN_SECTOR}`, gpai: (duties) => `${duties} apply`,
  transparency: (_, __, dutyIds) => mustSay(noticeOf(dutyIds)), general: () => 'only general duties apply',
};
const consequence = (answer) => {
  const group = groupOf({ outcome: 'finding', ...answer });
  return CONSEQUENCE[group]?.(plural(answer.dutyCount, 'duty', 'duties'), answer.dutyCount, answer.dutyIds) ?? null;
};

/** What the verdict means for a finding, in one plain sentence. Says what the role changes when the text leaves it open. */
export function meaningOf(item) {
  const line = lineOf(item);
  if (item.outcome === 'question') return line ? `Could be ${lower(line.short)}.` : null;
  const by = (role) => item.answers?.find(({ facts }) => facts?.role === role);
  const [build, use] = [by('provider'), by('deployer')];
  if (!build || !use) return `${line?.ship ?? 'Only general duties apply'}.`;
  if (build.label === use.label && groupOf(item) === 'general') return 'Only general duties apply, whoever builds it.';
  // Article 50 can ask the two for different things: a mark on the output from who builds it, a notice from who uses it.
  if (build.label !== use.label || (groupOf(item) === 'transparency' && String(build.dutyIds) !== String(use.dutyIds))) {
    return `If you build it, ${consequence(build)}. If someone else does, ${consequence(use)}.`;
  }
  if (groupOf(item) !== 'high') return `${line.ship}, whoever builds it.`;
  return !build.dutyCount && !use.dutyCount ? `High-risk whoever builds it, ${OWN_SECTOR}.`
    : `${line.short} whoever builds it: ${plural(build.dutyCount, 'duty', 'duties')} if you do, ${use.dutyCount} if someone else does.`;
}

// Where the telling words of a provision start and stop. The words themselves always come from src/legal, verbatim: a
// test checks that every pair below still stands in the official text.
export const TELLING_WORDS = {
  'Article 5(1)(a)': ['an AI system that deploys', 'deceptive techniques'],
  'Article 5(1)(b)': ['an AI system that exploits', 'economic situation'],
  'Article 5(1)(c)': ['the evaluation or classification of natural persons', 'personality characteristics'],
  'Article 5(1)(d)': ['an AI system for making risk assessments', 'a criminal offence'],
  'Article 5(1)(e)': ['AI systems that create or expand facial recognition databases', 'CCTV footage'],
  'Article 5(1)(f)': ['AI systems to infer emotions', 'education institutions'],
  'Article 5(1)(g)': ['biometric categorisation systems', 'sexual orientation'],
  'Article 5(1)(h)': ['the use of ‘real-time’ remote biometric', 'law enforcement'],
  'Article 6(1)': ['the AI system is intended to be used as a safety component', 'listed in Annex I'],
  'Article 50(1)': ['the natural persons concerned are informed', 'with an AI system'],
  'Article 50(2)': ['the outputs of the AI system are marked', 'generated or manipulated'],
  'Article 50(3)': ['Deployers of an emotion recognition system', 'operation of the system'],
  'Article 53(1)': ['Providers of general-purpose AI models shall', 'technical documentation of the model'],
  // The question about logging in is the Act's own exception to point 1(a).
  biometric_verification: ['This shall not include', 'claims to be'],
};
const MAX_LAW = 190;

/** Cut at a word when it is too long. */
const shorten = (text) => (text.length <= MAX_LAW ? text : text.slice(0, MAX_LAW).replace(/\s+\S*$/, ''));

/** The telling words of a provision in its official text, with "…" where something is left out: { text, url }, or null. */
function lawWords(provision, questionId) {
  const point = annexPointOf(provision);
  // The engine names two provisions more loosely: "Article 53 (general-purpose AI model)", "Article 6(1) and Annex I".
  const code = point ?? (provision.startsWith('Article 53') ? 'Article 53(1)' : /^Article \d+(?:\(\w+\))*/.exec(provision)?.[0]);
  const law = point ? ANNEX_III[point] : ARTICLES[code];
  if (!law) return null;
  const full = law.text.replace(/\s+/g, ' ').replace(/^\d+\.\s/, '').trim();
  const [first, last] = TELLING_WORDS[questionId] ?? TELLING_WORDS[code] ?? [];
  const from = Math.max(first ? full.indexOf(first) : 0, 0);
  const stop = last ? full.indexOf(last, from) + last.length : from + 60 + full.slice(from + 60).search(/[,;.]|$/);
  const text = shorten(full.slice(from, stop).trim());
  const ends = from + text.length >= full.length - 1;
  return { url: law.url, text: `${from ? '…' : ''}${text}${ends ? '' : '…'}` };
}

/**
 * The law behind a finding: { provision, url, text }. Null when there is none to show: next to "only general duties apply"
 * an article would mislead, unless it says why, like the exception for logging in.
 */
export function lawOf(item) {
  const provision = item?.quote?.provision;
  if (!provision || (item.outcome === 'general' && !TELLING_WORDS[item.questionId])) return null;
  const words = lawWords(provision, item.questionId);
  return { provision, url: words?.url ?? eurlexUrlFor(provision), text: words?.text ?? null };
}

/** The answers a person can give right in the list: { label, facts }. Short words for the role, the engine's own for the rest. */
export function answerButtons(item) {
  const roles = { provider: 'We build it', deployer: 'Someone else does' };
  return (item?.answers ?? []).map(({ answer, facts }) => ({ label: roles[facts?.role] ?? answer, facts }));
}

/** How many of the waiting work items the next run takes. */
export const nextRunSize = (waiting) => (waiting <= RUN_SIZE + SHORT_REST ? waiting : RUN_SIZE);

/** A finding can go to the register when no answer is open and it is not there yet. */
export const canAdd = (item) => Boolean(item?.label && !item.answers?.length && item.outcome !== 'question' && item.saved !== true);

/**
 * What "Add to the register" did. Only what this run wrote counts as added, not a result somebody else saved meanwhile.
 * `complete`: everything that was added got its label and its comment too.
 */
export function savedSummary(results) {
  const added = results.filter(({ outcome }) => outcome === 'saved');
  const unsure = results.some(({ outcome }) => outcome === 'unanswered');
  const say = {
    saved: ({ reason }) => (reason ? `is in the register, but not everything was written: ${reason}` : null),
    already: () => 'was not added, because it got a result in the meantime.',
    changed: ({ label }) => `was not added: with its current text and linked work the verdict is ${lineOf({ label })?.short ?? 'different'}. Open the work item to see it.`,
    open: () => 'was not added: one answer is missing. Open the work item to give it.',
    failed: ({ reason }) => `was not added: ${String(reason ?? 'Jira did not save it').replace(/\.$/, '')}.`,
    unanswered: () => 'may be in the register: no answer came back. Add it again to be sure, nothing is written twice.',
  };
  return {
    added: added.length,
    unsure,
    title: added.length === results.length ? `Added ${results.length === 1 ? added[0].key : `all ${results.length}`} to the register`
      : `Added ${unsure && added.length ? 'at least ' : ''}${added.length} of ${results.length} to the register`,
    complete: added.length > 0 && added.every(({ reason }) => !reason),
    lines: results.map((item) => [item.key, say[item.outcome]?.(item)]).filter(([, words]) => words).map(([key, words]) => `${key} ${words}`),
  };
}
