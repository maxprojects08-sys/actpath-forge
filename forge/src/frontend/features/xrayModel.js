// What the backlog X-ray shows, worked out from the answers of the resolvers in src/xray. No React and no Forge here,
// so every sentence and every order on screen can be tested.
import { ANNEX_III } from '../../legal/annex-iii.js';
import { ARTICLES } from '../../legal/articles.js';
import { annexPointOf, plural } from '../components/model.js';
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
  { id: 'prohibited', labels: ['PROHIBITED', 'POSSIBLY PROHIBITED'], name: 'Possibly prohibited', says: 'Do not ship as described' },
  { id: 'high', labels: ['HIGH-RISK'], name: 'High-risk', says: 'Strict duties come first' },
  { id: 'gpai', labels: ['GPAI'], name: 'General-purpose AI', says: 'Duties of a model provider' },
  { id: 'transparency', labels: ['TRANSPARENCY'], name: 'Transparency duties', says: 'People must be told' },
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
    unsaid: count((item) => isListed(item) && item.saysAi === false),
    noAi: count(({ outcome }) => outcome === 'no-ai'),
    failed: count(({ outcome }) => outcome === 'failed'),
    unreadable: count(({ outcome }) => outcome === 'unreadable'),
  };
}

const groupRank = (item) => { const at = FOUND.findIndex(({ id }) => id === groupOf(item)); return at < 0 ? FOUND.length : at; };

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
export function searchedLine({ total, checkedCount, seconds }) {
  const where = Number.isInteger(total) ? `${formatCount(total)} work items` : 'your Jira site';
  const time = seconds ? ` in ${plural(seconds, 'second')}` : '';
  return `Searched ${where}${time} and ran the AI Act on ${checkedCount === 1 ? 'the one' : `the ${formatCount(checkedCount)}`} that could involve AI.`;
}

/** What a keyword search would have missed. Null when every finding says "AI" itself. */
export function unsaidLine({ unsaid }) {
  if (!unsaid) return null;
  return unsaid === 1 ? '1 of them never says “AI”: ActPath found it by what it does.' : `${unsaid} of them never say “AI”: ActPath found them by what they do.`;
}

const lower = (sentence) => sentence.charAt(0).toLowerCase() + sentence.slice(1);

// What a verdict asks for, to finish the sentence "If you build it, ...".
const CONSEQUENCE = {
  prohibited: () => 'do not ship it as described', high: (duties) => `it is high-risk, with ${duties}`, gpai: (duties) => `${duties} apply`,
  transparency: () => 'people must be told', general: () => 'only general duties apply',
};
const consequence = (answer) => {
  const group = groupOf({ outcome: 'finding', ...answer });
  return CONSEQUENCE[group]?.(plural(answer.dutyCount, 'duty', 'duties')) ?? null;
};

/** What the verdict means for a finding, in one plain sentence. Says what the role changes when the text leaves it open. */
export function meaningOf(item) {
  const line = lineOf(item);
  if (item.outcome === 'question') return line ? `Could be ${lower(line.short)}.` : null;
  const by = (role) => item.answers?.find(({ facts }) => facts?.role === role);
  const [build, use] = [by('provider'), by('deployer')];
  if (!build || !use) return `${line?.ship ?? 'Only general duties apply'}.`;
  if (build.label !== use.label) return `If you build it, ${consequence(build)}. If someone else does, ${consequence(use)}.`;
  return groupOf(item) === 'prohibited' ? `${line.ship}, whoever builds it.`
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

/** The official text behind a finding: { text, url }, cut to its telling words with "…" where something is left out. */
export function lawWords(provision, questionId) {
  const name = String(provision ?? '');
  const point = annexPointOf(name);
  // The engine names two provisions more loosely: "Article 53 (general-purpose AI model)", "Article 6(1) and Annex I".
  const code = point ?? (name.startsWith('Article 53') ? 'Article 53(1)' : /^Article \d+(?:\(\w+\))*/.exec(name)?.[0]);
  const law = point ? ANNEX_III[point] : ARTICLES[code];
  if (!law) return null;
  const full = law.text.replace(/\s+/g, ' ').replace(/^\d+\.\s/, '').trim();
  const [first, last] = TELLING_WORDS[questionId] ?? TELLING_WORDS[code] ?? [];
  const from = Math.max(first ? full.indexOf(first) : 0, 0);
  const stop = last ? full.indexOf(last, from) + last.length : from + 60 + full.slice(from + 60).search(/[,;.]|$/);
  const text = full.slice(from, stop).slice(0, MAX_LAW).trim();
  const ends = from + text.length >= full.length - 1;
  return { url: law.url, text: `${from ? '…' : ''}${text}${ends ? '' : '…'}` };
}

/** The answers a person can give right in the list: { label, facts }. Short words for the role, the engine's own for the rest. */
export function answerButtons(item) {
  const roles = { provider: 'We build it', deployer: 'Someone else does' };
  return (item?.answers ?? []).map(({ answer, facts }) => ({ label: roles[facts?.role] ?? answer, facts }));
}

/** How many of the waiting work items the next run takes. */
export const nextRunSize = (waiting) => (waiting <= RUN_SIZE + SHORT_REST ? waiting : RUN_SIZE);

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
