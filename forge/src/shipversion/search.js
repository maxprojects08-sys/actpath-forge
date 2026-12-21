// "Find a version you can ship": rewrite the design in the few ways that matter, run the whole law again on each new
// wording, and keep only what really came out better. Pure: the caller passes `run(request)`, which classifies one
// request, so the same code runs in the app, in the unit tests and against the live engine.
import { verdictLine } from '../frontend/features/lines.js';
import { GRAPH_CONTEXT_HEADING, plural } from '../frontend/components/model.js';
import { BELIEFS } from './beliefs.js';
import { COVERS, EXCEPTION_TEST, decidingProvisions, provisionText } from './law.js';
import { REDESIGNS } from './redesigns.js';
import { oldDesign, rewrite, sameTopic, sentences, sentencesWith } from './rewrite.js';

/** Redesigns tried per search, next to the role change and the changes people believe in. */
export const MAX_REDESIGNS = 6;
/** Checks of one redesign: the first cut, then at most three more when something that stayed still describes the old design. */
const MAX_ROUNDS = 4;
/** After this many checks no redesign gets another round, so a search stays quick. */
const MAX_CALLS = 15;
const AT_ONCE = 6;

/** The Annex III use a banned practice usually comes with: the same function, so the same redesigns answer both. */
const SAME_PRACTICE = {
  'Article 5(1)(d)': 'Annex III point 6(d)', 'Article 5(1)(e)': 'Annex III point 1(a)', 'Article 5(1)(f)': 'Annex III point 1(c)',
  'Article 5(1)(g)': 'Annex III point 1(b)', 'Article 5(1)(h)': 'Annex III point 1(a)',
};

/** Confirmed facts about the organisation stay true whatever the system does. Every other answer described the old design. */
const ORGANISATION_FACTS = ['deployer_is_public_body', 'deployer_is_employer', 'used_at_workplace', 'deployer_provides_public_services'];

/** The facts an Article 6(3) version stands on, the same ones the engine's own what-if uses (api/forge.py, fill_article_6_3). */
const exceptionFacts = (task) => ({
  exception_task_codes: [task], exception_no_significant_risk: true, exception_no_material_influence: true,
  human_final_decision: true, profiles_natural_persons: false,
});

const pointCode = (provision) => String(provision).replace('Annex III point ', '');

const ROLE_CHANGES = {
  provider: { id: 'buy-it', kind: 'role', role: 'deployer', title: 'Buy it instead of building it', givesUp: 'The vendor owns the model, not you' },
  deployer: { id: 'build-it', kind: 'role', role: 'provider', title: 'Build it yourself instead of buying it', givesUp: 'Your own team carries the work' },
};

/**
 * Which changes to try for a verdict. The panel uses it too, to say how many changes are being checked and to stay
 * out of the way when there is nothing to improve (`count` 0).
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
    const answering = REDESIGNS.filter((entry) => entry.answers.includes(provision) && fits(entry) && !redesigns.some(({ id }) => id === entry.id));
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

/** The words that made a verdict apply: the quoted triggers first, then every phrase the engine understood as a use or a practice. */
function evidenceOf(result) {
  const triggers = (result?.verdict?.triggers ?? []).filter(({ provision }) => /^(?:Article 5\(|Annex III|Article 6\(1\))/.test(String(provision)));
  const understood = (result?.system?.understood ?? []).filter(({ fact, phrase }) => /^(?:Annex III |Article 5:)/.test(String(fact)) && !/^similar to\b/i.test(String(phrase)));
  return [...triggers, ...understood];
}

/** The author's own text without the linked work, and the linked work without the comments ActPath wrote itself. */
export function splitContext(description) {
  const [own, linked = ''] = String(description ?? '').split(`\n\n${GRAPH_CONTEXT_HEADING}\n`);
  return { own, linked: linked.split('\n').filter((line) => !/^- [^:]+: EU AI Act (?:check|proposal) \(ActPath\)/.test(line)).join('\n') };
}

/** Where linked work says one of these words: { label, quote } with the linked item's own words, or null. */
function linkedSource(linked, evidence) {
  const lines = linked.split('\n').map((line) => /^- ([^:]+): (.*)$/.exec(line)).filter(Boolean);
  for (const { quote, phrase } of evidence) {
    const wanted = String(phrase ?? quote ?? '').toLowerCase();
    const found = wanted ? lines.find(([, , words]) => words.toLowerCase().includes(wanted)) : null;
    if (found) return { label: found[1], quote: excerpt(found[2], found[2].toLowerCase().indexOf(wanted), wanted.length) };
  }
  return null;
}

/** The whole line when it is short, otherwise the words around the phrase. */
function excerpt(line, at, length) {
  if (line.length <= 90) return line;
  const from = at > 35 ? line.indexOf(' ', at - 35) + 1 : 0;
  const to = line.indexOf(' ', at + length + 35);
  return `${from ? '…' : ''}${line.slice(from, to < 0 ? undefined : to)}${to < 0 ? '' : '…'}`;
}

/** "We buy an AI tool that ..." for whoever uses the system, "We build ..." for whoever makes it. */
export const wordingFor = (change, role) => `${role === 'provider' ? 'We build' : 'We buy'} an AI tool that ${change.does}.${change.also ? ` ${change.also}` : ''}`;

/** @type {[RegExp, string][]} */
const VERBS = [[/\bbuilding\b/i, 'buying'], [/\bbuilds\b/i, 'buys'], [/\bbuilt\b/i, 'bought'], [/\bbuild\b/i, 'buy'],
  [/\bdeveloping\b/i, 'buying'], [/\bdevelops\b/i, 'buys'], [/\bdeveloped\b/i, 'bought'], [/\bdevelop\b/i, 'buy'],
  [/\bcreate\b/i, 'buy'], [/\bcreated\b/i, 'bought'], [/\btrain\b/i, 'buy'], [/\btrained\b/i, 'bought']];

/** "We build an AI that ..." becomes "We buy an AI that ...", in the author's own sentence. Without such a verb the text says it in a sentence of its own. */
function boughtInstead(pieces, result) {
  const said = (result.system?.understood ?? []).find(({ fact }) => /^You build the AI/i.test(String(fact)))?.phrase;
  const index = said ? pieces.findIndex(({ text }) => text.toLowerCase().includes(said.toLowerCase())) : -1;
  const verb = index >= 0 ? VERBS.find(([pattern]) => pattern.test(said)) : null;
  const add = 'We buy the AI from a vendor.';
  const changed = verb ? pieces[index].text.replace(new RegExp(said.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), (words) => words.replace(verb[0], verb[1])) : null;
  const parts = pieces.flatMap((piece, i) => (changed && i === index ? [{ kind: 'removed', text: piece.text }, { kind: 'added', text: changed }] : [{ kind: 'kept', text: piece.text }]));
  if (!changed) parts.push({ kind: 'added', text: add });
  const text = pieces.map((piece, i) => (changed && i === index ? changed : piece.text) + piece.gap).join('');
  return { text: changed ? text : `${text} ${add}`, parts };
}

async function inParallel(items, limit, work) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const index = next++; out[index] = await work(items[index], index); }
  }));
  return out;
}

const summary = (result) => ({
  status: result.status, system: { role: result.system?.role ?? null }, duty_count: result.duty_count ?? 0,
  verdict: result.verdict ? { label: result.verdict.label, plain_label: result.verdict.plain_label } : null,
});

/** Better means a verdict that is closer to shipping, or the same verdict with fewer duties. A banned practice with fewer duties is still banned. */
export function isBetter(before, after) {
  const was = verdictLine(before);
  const now = verdictLine(after);
  if (!was || !now) return false;
  if (now.rank !== was.rank) return now.rank > was.rank;
  return was.rank > 0 && (after.duty_count ?? 0) < (before.duty_count ?? 0);
}

/** The words of the law, the reason and the Commission's example shown on a version. */
function lawFor(change, main) {
  if (change.task) return { provision: 'Article 6(3)', words: EXCEPTION_TEST, url: provisionText('Article 6(3)').url, leavesOut: true, stays: change.provision };
  const leavesOut = change.leavesOut?.[change.provision];
  const provision = change.provision ?? main;
  return { provision, words: leavesOut ?? COVERS[provision], url: provisionText(provision)?.url ?? null, leavesOut: Boolean(leavesOut) };
}

function roleReason(role, better) {
  if (role === 'deployer' && better) return 'Whoever builds the system carries the provider’s duties (Article 3(3)). You keep the duties of the one who uses it. Put your own name on it or change it substantially, and you are the provider again (Article 25(1)).';
  return null;
}

/** Which duties go and which come, by the engine's own ids and titles. */
function dutyChange(before, after) {
  const gone = (before.duty_ids ?? []).filter((id) => !(after.duty_ids ?? []).includes(id));
  const added = (after.duty_ids ?? []).filter((id) => !(before.duty_ids ?? []).includes(id));
  const named = (ids, result) => ids.map((id) => (result.duties ?? []).find((duty) => duty.id === id)).filter(Boolean).map(({ id, title, article }) => ({ id, title, article }));
  return { before: before.duty_count ?? 0, after: after.duty_count ?? 0, gone: named(gone, before), goneCount: gone.length, added: named(added, after), addedCount: added.length };
}

/**
 * Try every planned change (or only the one with the id `only`) on the text and keep what came out better.
 * @param {{ title?: string, description: string, result: any, request: any, only?: string,
 *   run: (request: any) => Promise<any>, now?: () => number, budgetMs?: number }} input
 *   `description` is the text the verdict was read from, linked work included; `title` its first line, if it has one.
 */
export async function findVersions({ title = '', description, result, request, only, run, now = Date.now, budgetMs = 16000 }) {
  const { own: text, linked } = splitContext(description);
  const plan = planChanges(result, text);
  if (!plan.count) return { status: 'not_needed', tried: 0, versions: [], noHelp: [], failed: 0 };
  const ends = now() + budgetMs;
  const heading = String(title ?? '').trim();
  const hasTitle = Boolean(heading) && text.startsWith(heading);
  const body = hasTitle ? text.slice(heading.length) : text;
  const lead = /^\s*/.exec(body)[0];
  const pieces = hasTitle ? [{ start: 0, end: heading.length, text: heading, gap: lead }, ...sentences(body).map((piece) => ({ ...piece, start: piece.start + heading.length, end: piece.end + heading.length }))] : sentences(text);
  const evidence = evidenceOf(result);
  const deciding = sentencesWith(pieces, text, evidence);
  if (!deciding.size) {
    const source = linkedSource(linked, evidence);
    // The deciding words are somebody else's: say where they are, never rewrite another item's text.
    if (source) return { status: 'linked', source, tried: 0, versions: [], noHelp: [], failed: 0 };
    // The verdict came from an answer, not from the text: the whole description makes way.
    pieces.forEach((_, index) => { if (!(hasTitle && index === 0) || pieces.length === 1) deciding.add(index); });
  }
  // "We build", "we use a vendor's AI": the sentence that brings the system in makes way for the one that brings in the new one.
  const said = (fact) => sentencesWith(pieces, text, (result.system?.understood ?? []).filter((one) => fact.test(String(one.fact))));
  const drop = oldDesign(pieces, new Set([...deciding, ...said(/^You (?:build|use)/i)]), hasTitle);
  // "HR makes the final decision on every candidate": a design that no longer decides about people has no use for it.
  const decision = said(/^human final decision$/);

  const role = result.system?.role ?? request?.role ?? null;
  const kept = Object.fromEntries(Object.entries(request?.answers ?? {}).filter(([key]) => ORGANISATION_FACTS.includes(key)));
  const withAnswers = (answers) => (Object.keys(answers).length ? { answers } : {});
  // Annex III uses that sentences outside the change still describe. An exception is never checked without them.
  let otherUses = [];

  let calls = 0;
  const ask = async (change, made) => {
    if (now() >= ends) return { change, error: new Error('out of time') };
    calls += 1;
    try { return { change, ...made, result: await run(made.request) }; } catch (error) { return { change, error }; }
  };
  const redesign = (change, dropped) => {
    const point = change.task ? pointCode(change.provision) : null;
    const written = rewrite(pieces, change.task ? dropped : new Set([...dropped, ...decision]), { wording: wordingFor(change, role), name: change.name, hasTitle });
    return ask(change, {
      ...written,
      request: {
        description: written.text, ...(role ? { role } : {}),
        // The exception is checked inside the Annex III use it belongs to, never by leaving that use out.
        ...(point ? { annex_iii_points: [...new Set([point, ...otherUses])] } : {}),
        ...withAnswers({ ...kept, ...(point ? exceptionFacts(change.task) : {}) }),
      },
    });
  };
  /**
   * Run one redesign. While the engine still sees the old use in something that stayed, that goes as well and the whole
   * law runs again: first the sentences with its words, then the title and what is about the same things, then the rest.
   * The diff shows everything that went.
   */
  const settle = async (change, from) => {
    const dropped = new Set(from);
    let outcome = await redesign(change, dropped);
    for (let round = 1; round < MAX_ROUNDS && calls < MAX_CALLS && outcome.result && !change.task && !((verdictLine(outcome.result)?.rank ?? 0) > 1); round += 1) {
      const wording = wordingFor(change, role).toLowerCase();
      const still = evidenceOf(outcome.result).map(({ phrase }) => String(phrase).toLowerCase()).filter((phrase) => !wording.includes(phrase));
      const stayed = pieces.map((_, index) => index).filter((index) => !dropped.has(index) && !decision.has(index));
      if (!stayed.length) break;
      const worded = stayed.filter((index) => still.some((phrase) => pieces[index].text.toLowerCase().includes(phrase)));
      const related = [...new Set([...(hasTitle && stayed[0] === 0 ? [0] : []), ...sameTopic(pieces, dropped, stayed)])];
      [worded, related, stayed].find((some) => some.length).forEach((index) => dropped.add(index));
      outcome = await redesign(change, dropped);
    }
    return { outcome, dropped };
  };
  const attempt = async (change) => {
    if (change.kind === 'redesign') return (await settle(change, base)).outcome;
    if (change.kind === 'role') {
      const written = change.role === 'deployer' ? boughtInstead(pieces, result) : { text, parts: [] };
      const { role: _old, ...rest } = request ?? {};
      return ask(change, { ...written, request: { ...rest, description: written.text, role: change.role } });
    }
    const longer = `${text}${/[.!?]$/.test(text) ? '' : '.'} ${change.adds}`;
    return ask(change, { text: longer, parts: [{ kind: 'kept', text }, { kind: 'added', text: change.adds }],
      request: { ...request, ...(role ? { role } : {}), description: longer, ...withAnswers({ ...(request?.answers ?? {}), ...(change.answers ?? {}) }) } });
  };

  // One redesign goes first and finds every sentence that has to go; the others then start from the same cut.
  const probe = plan.redesigns.find((change) => !change.task) ?? plan.redesigns[0];
  const { outcome: first, dropped: base } = await settle(probe, drop);
  otherUses = (first.result?.system?.annex_iii_points ?? []).map(({ point_code: code }) => code);

  const others = [...plan.redesigns.filter(({ id }) => id !== probe.id), ...(plan.role ? [plan.role] : []), ...plan.beliefs]
    .filter(({ id }) => !only || id === only);
  const outcomes = [...(!only || probe.id === only ? [first] : []), ...await inParallel(others, AT_ONCE, attempt)];
  const failed = outcomes.filter(({ error }) => error);
  if (outcomes.length && failed.length === outcomes.length) throw failed[0].error;

  const order = [...plan.redesigns, ...plan.beliefs, ...(plan.role ? [plan.role] : [])].map(({ id }) => id);
  const done = outcomes.filter((outcome) => outcome.result);
  const versions = done.filter(({ result: after }) => isBetter(result, after)).map(({ change, text: wording, parts, request: asked, result: after }) => ({
    id: change.id, kind: change.kind, title: change.title, givesUp: change.givesUp ?? null, text: wording, parts, request: asked, result: after,
    summary: hasTitle ? wording.split('\n')[0] : null,
    because: change.kind === 'role' ? roleReason(change.role, true) : change.kind === 'belief' ? change.because(plan.main, after) : change.because,
    law: change.kind === 'redesign' ? lawFor(change, plan.main) : change.kind === 'role' ? { provision: 'Article 3(3)', words: null, url: provisionText('Article 3(3)').url, leavesOut: false } : null,
    example: change.example ?? null, task: change.task ?? null, duties: dutyChange(result, after),
  })).sort((a, b) => verdictLine(b.result).rank - verdictLine(a.result).rank || a.duties.after - b.duties.after
    || a.parts.filter(({ kind }) => kind === 'removed').length - b.parts.filter(({ kind }) => kind === 'removed').length || order.indexOf(a.id) - order.indexOf(b.id));
  const noHelp = done.filter(({ change, result: after }) => !isBetter(result, after) && change.kind !== 'redesign').map(({ change, result: after }) => ({
    id: change.id, kind: change.kind, title: change.title, adds: change.adds ?? null, cites: change.cites ?? null, result: summary(after),
    because: change.kind === 'belief' ? change.because(plan.main, after) : unhelpfulRole(result, after),
  })).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  return {
    status: versions.length ? 'found' : 'nothing',
    main: plan.main, tried: done.length, failed: failed.length, versions, noHelp,
    // Redesigns that came out no better, so "tried" always adds up on screen.
    noBetter: done.filter(({ change, result: after }) => change.kind === 'redesign' && !isBetter(result, after)).map(({ change }) => ({ id: change.id, title: change.title })),
    ...(linked && versions.length ? { linked: await linkedCheck({ linked, version: versions[0], result, evidence, run, enough: now() < ends }) } : {}),
  };
}

function unhelpfulRole(before, after) {
  if (before.verdict?.label === 'PROHIBITED') return 'The ban is the same for whoever builds, sells or uses the system.';
  const [was, now] = [before.duty_count ?? 0, after.duty_count ?? 0];
  return now > was ? `Whoever builds the system takes on the provider’s duties: ${plural(now, 'duty', 'duties')} instead of ${was}.`
    : 'The duties do not get fewer.';
}

/** Linked work is read with the next check too. If it still describes the old design, say so now. */
async function linkedCheck({ linked, version, result, evidence, run, enough }) {
  if (!enough) return { status: 'unknown' };
  try {
    const together = await run({ ...version.request, description: `${version.text}\n\n${GRAPH_CONTEXT_HEADING}\n${linked}` });
    if (verdictLine(together)?.rank === verdictLine(version.result).rank) return { status: 'clear' };
    return { status: 'conflict', source: linkedSource(linked, [...evidenceOf(together), ...evidence]), result: summary(together) };
  } catch { return { status: 'unknown' }; }
}
