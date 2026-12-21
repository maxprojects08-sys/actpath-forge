// What the backlog X-ray shows, worked out from the answers of the resolvers in src/xray. No React and no Forge here,
// so every sentence and every order on screen can be tested.
import { plural } from '../components/model.js';
import { verdictLine } from './lines.js';

/** Work items checked in one go. A short rest is checked too, so nobody has to ask for "the next 3". */
export const RUN_SIZE = 60;
const SHORT_REST = 20;

export const formatCount = (count) => Number(count).toLocaleString('en-US');

/** The verdict line of a finding, for the shared colours and words of features/lines.js. */
export const lineOf = (item) => verdictLine({
  status: 'classified', verdict: { label: item?.label, plain_label: item?.plainLabel }, duty_count: item?.dutyCount ?? 0,
});

/** Outcomes a person should look at. A finding they answered stays in the list, whatever the answer led to. */
export const isListed = (item) => item?.outcome === 'finding' || item?.outcome === 'question' || Boolean(item?.answered);

/**
 * The group a checked work item counts in. Order matters: it is the order on screen, most serious first.
 * `one` and `many` finish the sentence "2 ...".
 */
export const GROUPS = [
  { id: 'prohibited', labels: ['PROHIBITED', 'POSSIBLY PROHIBITED'], name: 'Possibly prohibited' },
  { id: 'high', labels: ['HIGH-RISK'], name: 'High-risk' },
  { id: 'gpai', labels: ['GPAI'], name: 'General-purpose AI' },
  { id: 'transparency', labels: ['TRANSPARENCY'], name: 'Transparency duties' },
  { id: 'question', labels: [], name: 'Needs your answer' },
];

/** Which group an item belongs to: a verdict group, 'question', 'general', or null when it says nothing about AI. */
export function groupOf(item) {
  if (item?.outcome === 'question') return 'question';
  if (item?.outcome === 'finding') return GROUPS.find(({ labels }) => labels.includes(lineOf(item)?.key))?.id ?? 'general';
  return item?.outcome === 'general' ? 'general' : null;
}

/** Counts per group, and what the run could not say anything about. */
export function tally(items) {
  const count = (test) => items.filter(test).length;
  const groups = Object.fromEntries([...GROUPS.map(({ id }) => id), 'general'].map((id) => [id, count((item) => groupOf(item) === id)]));
  return {
    ...groups,
    listed: count(isListed),
    noAi: count(({ outcome }) => outcome === 'no-ai'),
    failed: count(({ outcome }) => outcome === 'failed'),
    unreadable: count(({ outcome }) => outcome === 'unreadable'),
  };
}

const groupRank = (item) => { const at = GROUPS.findIndex(({ id }) => id === groupOf(item)); return at < 0 ? GROUPS.length : at; };

/** Most serious first, open questions after the verdicts, then the newest. */
export function worstFirst(items) {
  return [...items].sort((a, b) => groupRank(a) - groupRank(b)
    || String(b.updated ?? '').localeCompare(String(a.updated ?? '')) || a.key.localeCompare(b.key, 'en', { numeric: true }));
}

/** The sentence a manager repeats. Says the worst that is true, and nothing more. */
export function headline(counts) {
  const systems = `${plural(counts.listed, 'AI system')} nobody has checked.`;
  if (counts.prohibited) return `${systems} ${counts.prohibited} should not ship as described.`;
  if (counts.high) return `${systems} ${counts.high === 1 ? '1 looks' : `${counts.high} look`} high-risk.`;
  if (counts.gpai || counts.transparency) return `${systems} None looks prohibited or high-risk.`;
  return `${systems} ${counts.listed === 1 ? 'It needs' : 'Each needs'} one answer from you.`;
}

/** The live line while a run is going: also what a screen reader hears. */
export function progressLine({ total, toCheck, done, found }) {
  const searched = Number.isInteger(total) ? `Searched ${formatCount(total)} work items.` : 'Searched your Jira site.';
  return `${searched} Checking ${toCheck} that describe AI: ${done} done, ${found} found.`;
}

/** What was searched, under the headline. */
export function searchedLine({ total, checkedCount, counts, seconds }) {
  const where = Number.isInteger(total) ? `${formatCount(total)} work items` : 'your Jira site';
  const time = seconds ? ` in ${plural(seconds, 'second')}` : '';
  const rest = counts.general ? ` ${counts.general === 1 ? 'The other one brings' : `The other ${counts.general} bring`} only general duties.` : '';
  return `Searched ${where} and checked ${plural(checkedCount, 'that mentions AI', 'that mention AI')}${time}.${rest}`;
}

const lower = (sentence) => sentence.charAt(0).toLowerCase() + sentence.slice(1);

/** What the open role changes, in the words of the shared verdict lines. Null when the role is known. */
export function roleSentence(item) {
  const by = (role) => { const found = item?.answers?.find(({ facts }) => facts?.role === role); return found ? lineOf(found)?.ship : null; };
  const [build, use] = [by('provider'), by('deployer')];
  return build && use ? `The text does not say who builds it. If you do: ${lower(build)}. If someone else does: ${lower(use)}.` : null;
}

/** What the verdict means for a finding, in one plain sentence. */
export function meaningOf(item) {
  const line = lineOf(item);
  if (!line) return null;
  if (item.outcome === 'question') return `Could be ${lower(line.short)}`;
  return line.ship;
}

/** The buttons of an open question: { label, facts }. Short words for the role question, the engine's own for others. */
export function answerButtons(item) {
  const roles = { provider: 'We build it', deployer: 'Someone else builds it' };
  return (item?.answers ?? []).map(({ answer, facts }) => ({ label: roles[facts?.role] ?? answer, facts }));
}

/** How many of the waiting work items the next run takes. */
export const nextRunSize = (waiting) => (waiting <= RUN_SIZE + SHORT_REST ? waiting : RUN_SIZE);

/** What is still unchecked after a run: { count, more }. `more` means Jira has further pages, so the count is a minimum. */
export function remaining({ waiting, nextPageToken }) {
  return { count: waiting, more: Boolean(nextPageToken) };
}

/** A finding can go to the register when its verdict is settled and it is not there yet. */
export const canAdd = (item) => Boolean(item?.label && item.role && item.outcome !== 'question' && item.saved !== true);

/** "Added 5 of 6 ...", with the reason for each one that was not. */
export function savedSummary(results) {
  const added = results.filter(({ outcome }) => outcome === 'saved' || outcome === 'already');
  const why = {
    changed: ({ label }) => `its text changed and the verdict is now ${lineOf({ label })?.short ?? 'different'}. X-ray again to see it`,
    open: () => 'one answer is missing. Open the work item to give it',
    failed: ({ reason }) => String(reason ?? 'Jira did not save it').replace(/\.$/, ''),
  };
  return {
    added: added.length,
    total: results.length,
    title: added.length === results.length ? `Added ${results.length === 1 ? added[0].key : `all ${results.length}`} to the register` : `Added ${added.length} of ${results.length} to the register`,
    problems: results.filter(({ outcome }) => why[outcome]).map((item) => `${item.key} was not added: ${why[item.outcome](item)}.`),
    notes: results.filter(({ outcome, reason }) => outcome === 'saved' && reason).map(({ key, reason }) => `${key} is in the register, but not everything was written: ${reason}`),
  };
}
