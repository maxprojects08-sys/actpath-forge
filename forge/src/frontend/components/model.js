// Pure helpers behind the ActPath panels (Jira and Confluence). No React and no Forge imports, so they are unit-tested
// with `node --test` and shared by every panel: the same verdict looks and reads the same everywhere.
import { ANNEX_III } from '../../legal/annex-iii.js';
import { ARTICLE_QUOTES } from '../../legal/article-quotes.js';
import { hasOwnSectorLaw, penaltyFor } from '../../legal/penalties.js';

/** EUR-Lex consolidated text of Regulation (EU) 2024/1689, the version the legal graph cites. */
export const EURLEX_BASE = 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02024R1689-20260727';

/**
 * Use the evidence phrase only when it can be located. A match in both inputs has no clear origin.
 * @param {{fact?: string, phrase?: string, source?: string}} item
 * @param {{answers?: any, text?: string, linkedText?: string, hasLinkedWork?: boolean}} [evidence]
 */
export function factSource(item, { answers, text, linkedText, hasLinkedWork = false } = {}) {
  const phrase = String(item?.phrase ?? '').trim().toLowerCase();
  if (!phrase) return undefined;
  const key = String(item?.fact ?? '').toLowerCase().replaceAll(' ', '_');
  if (Object.hasOwn(answers ?? {}, key) || (answers?.role && /^you (build|use) (the|an) ai/i.test(item?.fact ?? ''))) return 'answer';
  const point = /^annex iii (.+)$/i.exec(item?.fact ?? '')?.[1];
  if (point && answers?.annex_iii_points?.includes(point)) return 'answer';
  if (item?.source === 'answer') return 'answer';
  if (phrase.startsWith('similar to:') || phrase.startsWith('similar to the matcher')) return undefined;
  if (typeof text !== 'string') return item?.source ?? (hasLinkedWork ? undefined : 'text');
  const inText = text.toLowerCase().includes(phrase);
  const inLinked = typeof linkedText === 'string' && linkedText.toLowerCase().includes(phrase);
  if (inText && !inLinked) return 'text';
  if (!inText && inLinked) return 'graph';
  return undefined;
}

// Keep this delimiter in step with describeWithContext in twg/context.js.
export const GRAPH_CONTEXT_HEADING = 'Context from Teamwork Graph (linked work, comments, goals and documents):';

/**
 * How each verdict label is shown. Colour is never the only signal: every badge carries its label as text, and
 * `meaning` is the plain-language sentence a screen reader (and everyone else) reads next to it. `background`, `border`
 * and `icon` are the design tokens and the glyph for a larger surface, such as the verdict's header; `solid` is the full
 * colour behind the icon and `onSolid` the colour of the icon on it.
 */
export const RISK_STYLES = {
  PROHIBITED: { appearance: 'removed', tone: 'error', background: 'color.background.danger', border: 'color.border.danger', solid: 'color.background.danger.bold', onSolid: 'color.icon.inverse', icon: 'status-error', short: 'Prohibited', meaning: 'This use is banned in the EU under Article 5.' },
  'POSSIBLY PROHIBITED': { appearance: 'removed', tone: 'error', background: 'color.background.danger', border: 'color.border.danger', solid: 'color.background.danger.bold', onSolid: 'color.icon.inverse', icon: 'status-error', short: 'Possibly prohibited', meaning: 'This use may be banned in the EU under Article 5. Check it before going further.' },
  'HIGH-RISK': { appearance: 'moved', tone: 'warning', background: 'color.background.warning', border: 'color.border.warning', solid: 'color.background.warning.bold', onSolid: 'color.icon.warning.inverse', icon: 'status-warning', short: 'High-risk', meaning: 'Strict duties apply before and while this system is used, from the dates shown below.' },
  TRANSPARENCY: { appearance: 'inprogress', tone: 'information', background: 'color.background.information', border: 'color.border.information', solid: 'color.background.information.bold', onSolid: 'color.icon.inverse', icon: 'eye-open', short: 'Transparency duties', meaning: 'People must be told they are dealing with AI or AI-made content.' },
  GPAI: { appearance: 'new', tone: 'discovery', background: 'color.background.discovery', border: 'color.border.discovery', solid: 'color.background.discovery.bold', onSolid: 'color.icon.inverse', icon: 'status-discovery', short: 'General-purpose AI', meaning: 'Duties for general-purpose AI models apply.' },
  'NOT HIGH-RISK': { appearance: 'success', tone: 'success', background: 'color.background.success', border: 'color.border.success', solid: 'color.background.success.bold', onSolid: 'color.icon.inverse', icon: 'status-success', short: 'Not high-risk', meaning: 'The high-risk duties do not apply to this use. General duties may still apply.' },
  MINIMAL: { appearance: 'success', tone: 'success', background: 'color.background.success', border: 'color.border.success', solid: 'color.background.success.bold', onSolid: 'color.icon.inverse', icon: 'status-success', short: 'Minimal risk', meaning: 'No specific AI Act duties beyond the general ones apply.' },
  'OUT OF SCOPE': { appearance: 'default', tone: 'information', background: 'color.background.neutral', border: 'color.border', solid: 'color.background.neutral.bold', onSolid: 'color.icon.inverse', icon: 'status-information', short: 'Outside the AI Act', meaning: 'The AI Act does not apply to this as described. The reason is below.' },
};

const UNKNOWN_STYLE = { appearance: 'default', tone: 'information', background: 'color.background.neutral', border: 'color.border', solid: 'color.background.neutral.bold', onSolid: 'color.icon.inverse', icon: 'question-circle', short: 'Not classified', meaning: 'ActPath could not reach a verdict for this description.' };

/**
 * The label to show for a verdict. ActPath can label a result PROHIBITED while its own words hedge ("Potentially
 * prohibited practice"); it is then shown as "Possibly prohibited", so no badge claims more than the verdict does.
 */
export function displayLabel(label, plainLabel) {
  const key = String(label ?? '').toUpperCase();
  return key === 'PROHIBITED' && /potential|possibl|\bmay\b/i.test(String(plainLabel ?? '')) ? 'POSSIBLY PROHIBITED' : (label ?? null);
}

/** What leaves Atlassian, said the same way on every ActPath screen (details in docs/PRIVACY.md). */
export const DATA_NOTICE = 'What leaves Atlassian: the text being checked (plus linked context when Teamwork Graph is used) and your answers, sent to the ActPath API in the EU (Frankfurt) each time ActPath checks. E-mail addresses and links are replaced first. ActPath adds no names or account ids, but names written in the text go with it. The text is not stored there, and the API calls no AI model.';

export function riskStyle(label) {
  if (!label) return { ...UNKNOWN_STYLE, label: null };
  const key = String(label).toUpperCase();
  return { ...(RISK_STYLES[key] ?? { ...UNKNOWN_STYLE, short: String(label) }), label: key };
}

/** What a verdict means, in one plain sentence. A car or a machine is high-risk without a duty of the AI Act itself. */
export function verdictMeaning(label, plainLabel) {
  return hasOwnSectorLaw(plainLabel) ? 'This product counts as high-risk, but its duties come from the law of its own sector, not from the AI Act.' : riskStyle(label).meaning;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-12-02" -> "2 Dec 2027". Fixed English format so it reads the same in every locale and in tests. */
export function formatDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : null;
}

export function plural(count, one, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "In 353 days", "Today", "12 days ago". */
export function relativeDays(days) {
  if (typeof days !== 'number' || Number.isNaN(days)) return null;
  if (days === 0) return 'today';
  if (days > 0) return `in ${plural(days, 'day')}`;
  return `${plural(-days, 'day')} ago`;
}

/** One sentence about the next date that matters, or null when nothing is upcoming. */
export function deadlineSentence(nextDeadline) {
  if (!nextDeadline?.date) return null;
  const when = formatDate(nextDeadline.date);
  const rel = relativeDays(nextDeadline.days);
  const count = nextDeadline.duty_count ?? 0;
  const what = count ? `${plural(count, 'duty', 'duties')} start` : 'Duties start';
  return `${what} on ${when}${rel ? `, ${rel}` : ''}.`;
}

/**
 * The verdict's legal label on one line: the API joins its two parts with a dash, the panels with a comma. When it
 * starts with the risk level that already stands above it (`short`), only the rest is left.
 */
export function legalLabel(plainLabel, short) {
  const label = String(plainLabel ?? '').replace(/\s+[\u2014\u2013]\s+/g, ', ').trim();
  const rest = short && label.toLowerCase().startsWith(`${short.toLowerCase()}: `) ? label.slice(short.length + 2) : label;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

// The provision each risk level rests on, so the words quoted next to a verdict are the ones that led to it.
const VERDICT_PROVISION = {
  PROHIBITED: /^Article 5\b/,
  'POSSIBLY PROHIBITED': /^Article 5\b/,
  'HIGH-RISK': /^(?:Annex III|Article 6)\b/,
  TRANSPARENCY: /^Article 50\b/,
  GPAI: /^Article 5[1-6]\b/,
};

/** The quote from the text that led to this risk level ({ quote, provision }), or null when no quote did. */
export function leadTrigger(verdict) {
  const provision = VERDICT_PROVISION[String(verdict?.label ?? '').toUpperCase()];
  return (provision && (verdict?.triggers ?? []).find((t) => t?.quote && provision.test(String(t.provision ?? '')))) || null;
}

// How ActPath lists linked work before a check ("- Related work items: Hiring assistant — We build …", see twg/context.js).
// A quote can start inside that label, which nobody wrote.
const LINKED_LABEL = /^(?:- )?(?:[A-Za-z]+ )*(?:items|comments|goals|requests|pages): /i;

/**
 * The quoted words as somebody wrote them. A title and the first words under it are not one sentence, so only the line
 * with the matched phrase stays; for `linked` work, ActPath's own label and the dash after a title go too.
 */
export function tidyQuote({ quote, phrase }, linked = false) {
  const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
  const lines = String(quote ?? '').split(linked ? /\n+|\s—(?:\s|$)/ : /\n+/)
    .map((line) => (linked ? oneLine(oneLine(line).replace(LINKED_LABEL, '')) : oneLine(line))).filter(Boolean);
  const words = oneLine(phrase).toLowerCase();
  return (words && lines.find((line) => line.toLowerCase().includes(words))) || lines.join(' ');
}

/**
 * The words behind a provision, and whose they are: `linked` when they stand in the linked work and nowhere in the
 * item itself. `evidence` is the text that was read ({ text, linkedText }).
 * @param {any} trigger @param {{ text?: string, linkedText?: string }} [evidence]
 */
export function quotedWords(trigger, evidence) {
  const linked = Boolean(trigger?.quote && evidence?.linkedText?.includes(trigger.quote) && !evidence.text?.includes(trigger.quote));
  return { words: tidyQuote(trigger, linked), linked };
}

// Article 50(1) and 50(2) bind the provider only. A company that buys a chatbot has no such duty itself, so its verdict is
// "Minimal risk", and it still has to know that people must be told.
const PROVIDER_NOTICE = {
  'Article 50(1)': 'People must be told that they are dealing with AI, unless that is obvious',
  'Article 50(2)': 'What AI makes must carry a mark that software can read',
};

/** The sentence about a duty to tell people that the text leads to but that is the provider's, or null. */
export function providersNotice(result, evidence) {
  if (String(result?.verdict?.label ?? '').toUpperCase() !== 'MINIMAL' || result.system?.role !== 'deployer') return null;
  const trigger = (result.verdict.triggers ?? []).find((t) => t?.quote && PROVIDER_NOTICE[t.provision]);
  return trigger ? `${PROVIDER_NOTICE[trigger.provision]} (${trigger.provision}, because of “…${quotedWords(trigger, evidence).words}…”). That is the provider’s duty: ask yours how it is done.` : null;
}

/** The two figures of a maximum fine, read from its own sentence so that the short and the long version never differ. */
export function fineFigures(penalty) {
  const text = String(penalty?.text ?? '');
  const euros = Number((/€([\d,]+)/.exec(text)?.[1] ?? '').replaceAll(',', ''));
  if (!euros) return null;
  return {
    amount: euros % 1_000_000 ? `€${euros.toLocaleString('en-IE')}` : `€${euros / 1_000_000} million`,
    share: /(\d+(?:\.\d+)?%) of/.exec(text)?.[1] ?? null,
  };
}

const ROLE_FACT = { provider: { value: 'Provider', note: 'You build it' }, deployer: { value: 'Deployer', note: 'You use it' } };

/**
 * How many duties apply on `today` (or on the day the check was made), or null when the result does not say. The API
 * cuts a long list by article number, so for a cut list the count comes from its dates, which cover every duty.
 */
function dutiesInForce(result, today) {
  const duties = result?.duties ?? [];
  const listed = duties.filter((duty) => (today && duty.applies_from ? duty.applies_from <= today : duty.in_force)).length;
  const count = result?.duty_count ?? duties.length;
  if (duties.length >= count) return listed;
  const day = today ?? result?.provenance?.as_of;
  if (!day || !result.deadlines?.length) return listed || null;
  const dated = result.deadlines.filter((group) => group?.date <= day).reduce((sum, group) => sum + (Number(group.duty_count) || 0), 0);
  return Math.max(listed, Math.min(dated, count));
}

/**
 * The key facts of a classified result, for the tiles under a verdict: the role, how many duties and how many of them
 * apply now, the next date, the maximum fine. A fact without data is left out, so there is never an empty tile.
 * For a banned practice only the role and the fine are left: the answer is to stop, not to comply by a date. Outside
 * the AI Act there is nothing to count at all.
 * @param {any} result
 * @param {string} [today] yyyy-mm-dd. Counts the days from this day; without it, the days the check itself counted.
 * @returns {{ id: 'role' | 'duties' | 'date' | 'fine', label: string, value: string, note?: string }[]}
 */
export function verdictFacts(result, today) {
  const facts = [];
  if (String(result?.verdict?.label).toUpperCase() === 'OUT OF SCOPE') return facts;
  const banned = isProhibited(result?.verdict?.label);
  const role = ROLE_FACT[result?.system?.role];
  if (role) facts.push({ id: 'role', label: 'Your role', ...role });

  const duties = result?.duties ?? [];
  const count = result?.duty_count ?? duties.length;
  if (count && !banned) {
    const now = dutiesInForce(result, today);
    const note = now === null ? undefined : now === 0 ? 'none in force yet' : now < count ? `${now} in force now` : count === 1 ? 'in force now' : 'all in force now';
    facts.push({ id: 'duties', label: 'Duties', value: String(count), note });
  }

  const date = result?.next_deadline?.date;
  if (formatDate(date) && !banned) {
    const days = today ? daysBetween(today, date) : result.next_deadline.days;
    facts.push({ id: 'date', label: 'Next date', value: formatDate(date), note: daysLeft(days) ?? undefined });
  }

  const fine = fineFigures(result?.penalty ?? penaltyFor(result?.verdict));
  if (fine) {
    // It is what a breach can cost, not what this system costs.
    const only = banned ? 'if confirmed' : 'for a breach';
    facts.push({ id: 'fine', label: 'Maximum fine', value: fine.amount, note: fine.share ? `${only}, or ${fine.share} of turnover` : only });
  }
  return facts;
}

/** Whole days from one yyyy-mm-dd day to another, or null when either is not a date. */
export function daysBetween(from, to) {
  const [a, b] = [from, to].map((iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso ?? '')) ? Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) : NaN));
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86_400_000);
}

/** "346 days left", "tomorrow", "today", "12 days ago", or null without a number. */
export function daysLeft(days) {
  if (typeof days !== 'number' || Number.isNaN(days)) return null;
  if (days > 1) return `${days} days left`;
  return days === 1 ? 'tomorrow' : relativeDays(days);
}

/**
 * The saved record as a result the verdict's header can show, for the moments without a fresh check: while the text is
 * read again, or when that fails. It holds only what was saved, so nothing is claimed that the record does not say.
 */
export function savedResult(saved) {
  if (!saved?.riskLabel) return null;
  return {
    verdict: { label: saved.riskLabel, plain_label: saved.plainLabel ?? null },
    system: { role: saved.role ?? null },
    duty_count: Number(saved.dutyCount) || 0,
    deadlines: (saved.dutyDates ?? []).map(({ date, count }) => ({ date, duty_count: count })),
    next_deadline: saved.nextDeadline ? { date: saved.nextDeadline } : null,
  };
}

/** What a saved record says that the result on screen does not: another role, or another number of duties. */
function savedOtherwise(saved, result) {
  const role = result?.system?.role;
  if (saved.role && role && saved.role !== role) return ` (${saved.role})`;
  const [before, now] = [saved.dutyCount, result?.duty_count];
  if (typeof before !== 'number' || typeof now !== 'number' || before === now) return '';
  return ` (${before} ${before === 1 ? 'duty' : 'duties'})`;
}

/**
 * One short line about the saved result, for the verdict's header. `result` is the one on screen: when the saved one
 * has another risk level, role or number of duties, the line says which (`differs`). Null when nothing is saved.
 * @param {any} saved @param {any} [result] @param {string} [thing]
 */
export function savedSummary(saved, result, thing = 'work item') {
  if (!saved?.riskLabel) return null;
  const verdict = result?.verdict;
  const short = riskStyle(displayLabel(saved.riskLabel, saved.plainLabel)).short;
  const shown = verdict ? riskStyle(displayLabel(verdict.label, verdict.plain_label)).short : null;
  const on = formatDate(saved.classifiedOn) ?? saved.classifiedOn;
  const otherwise = shown === short ? savedOtherwise(saved, result) : '';
  if (shown === short && !otherwise) return { differs: false, text: `Saved on this ${thing}${on ? ` on ${on}` : ''}` };
  return { differs: Boolean(shown), text: `Saved on this ${thing}: ${short}${otherwise}${on ? `, ${on}` : ''}${shown ? '. Save again to update it.' : ''}` };
}

/**
 * Group duties by the date they apply: everything already in force first, then each upcoming date in order,
 * then duties without a date. Each group has a stable id, a heading and an accessible one-line summary.
 */
export function groupDuties(duties) {
  const inForce = [];
  const byDate = new Map();
  const undated = [];
  for (const duty of duties ?? []) {
    if (duty.in_force) inForce.push(duty);
    else if (duty.applies_from) {
      if (!byDate.has(duty.applies_from)) byDate.set(duty.applies_from, []);
      byDate.get(duty.applies_from).push(duty);
    } else undated.push(duty);
  }
  const groups = [];
  if (inForce.length) groups.push({ id: 'in-force', status: 'in_force', heading: 'In force now', date: null, duties: inForce });
  for (const date of [...byDate.keys()].sort()) {
    groups.push({ id: `from-${date}`, status: 'upcoming', heading: `From ${formatDate(date) ?? date}`, date, duties: byDate.get(date) });
  }
  if (undated.length) groups.push({ id: 'undated', status: 'unspecified', heading: 'Date not fixed in the Act', date: null, duties: undated });
  return groups.map((g) => ({ ...g, summary: `${g.heading}: ${plural(g.duties.length, 'duty', 'duties')}` }));
}

/**
 * EUR-Lex link for a citation such as "Article 26(1)", "Articles 6(2), 113; Annex III" or "Annex III, point 4(a)".
 * Returns null for anything that is not an article or annex of Regulation (EU) 2024/1689 (for example the
 * Digital Omnibus, Regulation (EU) 2026/1744), so we never link a citation to the wrong act.
 */
export function eurlexUrlFor(citation) {
  const text = String(citation ?? '').trim();
  if (!text || /Regulation \(EU\) (?!2024\/1689)\d{4}\/\d+/i.test(text) || /^Original\b/i.test(text)) return null;
  const article = /^Articles?\s+(\d+)/i.exec(text);
  if (article) return `${EURLEX_BASE}#art_${article[1]}`;
  const annex = /^Annex\s+([IVXL]+)\b/i.exec(text);
  if (annex) return `${EURLEX_BASE}#anx_${annex[1].toUpperCase()}`;
  return null;
}

/**
 * Every source behind the result, deduplicated by article, in the order the reader meets them: the verdict's
 * legal basis, then the duties' articles. Each has `label` and `url` (null when we cannot link it safely).
 */
export function citationList(result) {
  const seen = new Map();
  const add = (label, url) => {
    const key = String(label ?? '').trim();
    if (!key || seen.has(key)) return;
    seen.set(key, { label: key, url: url ?? eurlexUrlFor(key) });
  };
  // The verdict's own basis first: the plain label names it ("… Article 6(2) and Annex III"), and the API may trim legal_basis.
  for (const ref of String(result?.verdict?.plain_label ?? '').match(/\b(?:Article \d+(?:\(\d+\))?|Annex [IVXL]+\b)/g) ?? []) add(ref, null);
  for (const basis of result?.verdict?.legal_basis ?? []) add(basis, null);
  for (const c of result?.citations ?? []) add(c.article, c.eurlex_url);
  for (const d of result?.duties ?? []) add(d.article, d.eurlex_url);
  return [...seen.values()];
}

/**
 * The same sources, compacted for display: one entry per article or annex ("Article 26: (1), (2), (4)"), linked
 * once, in reading order; citations we cannot link safely (other acts, historical wording) are kept as `other`.
 */
export function citationGroups(result) {
  const groups = new Map();
  const other = [];
  for (const { label, url } of citationList(result)) {
    const base = /^(Articles?\s+\d+|Annex\s+[IVXL]+)/i.exec(label);
    if (!url || !base) { other.push(label); continue; }
    const key = base[1].replace(/^Articles/i, 'Article');
    if (!groups.has(key)) groups.set(key, { label: key, url: eurlexUrlFor(key) ?? url, parts: [] });
    const rest = label.slice(base[0].length).trim();
    if (rest && /^(\(|,\s*point)/.test(rest) && !/[;]/.test(rest)) {
      const part = rest.replace(/^,\s*/, '');
      if (!groups.get(key).parts.includes(part)) groups.get(key).parts.push(part);
    }
  }
  return {
    linked: [...groups.values()].map((g) => ({ ...g, text: g.parts.length ? `${g.label}${g.parts[0].startsWith('(') ? '' : ', '}${g.parts.join(', ')}` : g.label })),
    other,
  };
}

/** The Annex III uses the result is based on, as short readable strings. */
/** Annex III area titles, by the area number that starts each point code ("4(a)" is in area 4). */
export const ANNEX_III_AREAS = {
  1: 'Biometrics',
  2: 'Critical infrastructure',
  3: 'Education and vocational training',
  4: 'Employment, workers’ management and access to self-employment',
  5: 'Access to essential private and public services and benefits',
  6: 'Law enforcement',
  7: 'Migration, asylum and border control management',
  8: 'Administration of justice and democratic processes',
};

/**
 * Official text cut at a word boundary to `max` characters, with its EUR-Lex link. Null without a text. The semicolon
 * that ends an item of a list in the Act is left out.
 */
function officialQuote(source, max) {
  if (!source) return null;
  const full = source.text.replace(/\s+/g, ' ').trim().replace(/;$/, '');
  if (full.length <= max) return { text: full, url: source.url, cut: false };
  const cut = full.slice(0, max).replace(/[\s,;:]+\S*$/, '');
  return { text: `${cut}…`, url: source.url, cut: true };
}

/**
 * The official wording of an Annex III point, cut at a word boundary to `max` characters, with its EUR-Lex link.
 * Null for a code the Annex does not have.
 */
export function annexQuote(code, max = 260) {
  return officialQuote(ANNEX_III[String(code ?? '')], max);
}

/**
 * The official wording of the provision a trigger names: an Annex III point, an Article 5(1) practice or an Article 50
 * duty. Articles get more room, because their exceptions ("except where", "unless") come later in the sentence.
 * Null for any other provision.
 */
export function lawQuote(provision) {
  const point = annexPointOf(provision);
  return point ? annexQuote(point, 200) : officialQuote(ARTICLE_QUOTES[String(provision ?? '')], 330);
}

/** The Annex III point a trigger provision names ("Annex III point 4(a)" → "4(a)"), or null. */
export function annexPointOf(provision) {
  return /Annex III,? (?:point )?(\d(?:\([a-z]\))?)/.exec(String(provision ?? ''))?.[1] ?? null;
}

export function annexUses(system) {
  return (system?.annex_iii_points ?? []).map((p) => ({
    code: p.point_code,
    label: `Annex III ${p.point_code}`,
    detail: p.area || p.title || ANNEX_III_AREAS[parseInt(String(p.point_code), 10)] || null,
    quote: annexQuote(p.point_code),
  }));
}

const ROLE_TEXT = { provider: 'Provider (you build it, or have it built, under your name)', deployer: 'Deployer (you use it)' };

export function roleText(role) {
  return ROLE_TEXT[role] ?? 'Role not confirmed';
}

/** "8 of 9 claims re-checked against legal graph 2026-12-01." */
export function provenanceSentence(provenance) {
  if (!provenance) return null;
  const { verified_claims: ok, total_claims: total, graph_version: version, as_of: asOf } = provenance;
  const parts = [];
  if (typeof ok === 'number' && typeof total === 'number' && total > 0) {
    parts.push(`${ok} of ${plural(total, 'claim')} re-checked against the legal graph${version ? ` (version ${version})` : ''}`);
  } else if (version) parts.push(`Legal graph version ${version}`);
  if (asOf) parts.push(`as of ${formatDate(asOf) ?? asOf}`);
  return parts.length ? `${parts.join(', ')}.` : null;
}

/**
 * Merge the facts of a chosen answer into what we already know. Later answers win, so changing your mind
 * on the same question replaces the earlier answer instead of stacking.
 */
export function mergeAnswers(previous, option) {
  return { ...(previous ?? {}), ...(option?.facts ?? {}) };
}

/** The payload the resolver expects ({role?, annexIiiPoints?, answers?}) from the accumulated answers. */
export function requestPayload(answers, graphSnapshot = undefined) {
  const rest = { ...(answers ?? {}) };
  const payload = {};
  if (rest.role) payload.role = rest.role;
  delete rest.role;
  if (Array.isArray(rest.annex_iii_points)) payload.annexIiiPoints = rest.annex_iii_points.length ? rest.annex_iii_points.join(',') : 'none';
  delete rest.annex_iii_points;
  if (Object.keys(rest).length) payload.answers = rest;
  if (graphSnapshot) payload.graphSnapshot = graphSnapshot;
  return payload;
}

// The API names what it read by the profile's own keys ("deployer is employer"). These are the same facts in plain words.
const FACT_TEXT = {
  used_at_workplace: 'Used at work',
  deployer_is_employer: 'An employer uses it',
  deployer_is_public_body: 'A public body uses it',
  deployer_provides_public_services: 'Used to provide public services',
  direct_human_interaction: 'People talk to it directly',
  generates_synthetic_content: 'Makes text, images, audio or video',
  public_interest_text: 'Writes about matters of public interest',
  emotion_recognition: 'Reads emotions',
  biometric_categorisation: 'Sorts people by biometric traits',
  profiles_natural_persons: 'Evaluates people (profiling)',
  affected_person_explanation_trigger: 'Supports decisions with a serious effect on people',
  human_final_decision: 'Who makes the final decision',
  uses_gpai_model: 'Uses a general-purpose AI model',
  uses_third_party_gpai_model: 'Uses a general-purpose AI model from someone else',
  provides_gpai_model: 'Provides a general-purpose AI model',
  gpai_systemic_risk: 'General-purpose AI model with systemic risk',
  annex_i_product: 'Part of a regulated product (Annex I)',
  exception_no_significant_risk: 'No significant risk stated (Article 6(3))',
  exception_no_material_influence: 'No material influence on decisions stated (Article 6(3))',
  exception_task_codes: 'Limited task (Article 6(3))',
};
const PRACTICE_TEXT = {
  manipulation_or_deception: 'manipulating or deceiving people',
  exploitation_of_vulnerability: 'exploiting vulnerable people',
  social_scoring: 'social scoring',
  predictive_crime_risk: 'predicting crime from profiling',
  untargeted_facial_scraping: 'untargeted scraping of face images',
  emotion_workplace_or_school: 'reading emotions at work or school',
  sensitive_biometric_inference: 'inferring sensitive traits from biometrics',
  real_time_remote_biometric: 'real-time remote biometric identification',
};

/** A fact the API read from the text, in words a person would use: never a raw key such as "deployer is employer". */
export function factText(fact) {
  const text = String(fact ?? '').trim();
  const key = (value) => value.toLowerCase().replaceAll(' ', '_');
  const practice = /^Article 5: (.+)$/i.exec(text)?.[1];
  if (practice) return `Practice named in Article 5: ${PRACTICE_TEXT[key(practice)] ?? practice}`;
  return FACT_TEXT[key(text)] ?? text.charAt(0).toUpperCase() + text.slice(1);
}

/** What choosing an option of the open question means, from the facts it carries: the role, or the law's words for a use. */
export function optionNote(option) {
  const facts = option?.facts ?? {};
  if (facts.provides_gpai_model) return 'You would be the provider of a general-purpose AI model.';
  if (facts.role) return facts.role === 'provider' ? 'You would be the provider.' : 'You would be the deployer.';
  const quote = annexQuote(facts.annex_iii_points?.[0], 150);
  return quote ? `Annex III ${facts.annex_iii_points[0]}: “${quote.text}”` : null;
}

// Answers to the questions that are not about the role or the use, as short statements.
const ANSWER_TEXT = {
  annex_i_product: { true: 'A notified body assesses the product', false: 'No notified body assesses the product' },
  annex_i_failure_endangers_safety: { true: 'People depend on it for their safety' },
  ai_system: { yes: 'The system learns or infers', no: 'The system only runs rules people wrote' },
  real_system: { yes: 'The system is used, built or planned', no: 'Nothing is used or planned' },
};

/** Human labels for answers already given, so the user can see (and undo) what they told us. */
export function answeredSummary(answers) {
  const out = [];
  for (const [key, value] of Object.entries(answers ?? {})) {
    if (key === 'role') out.push(roleText(value));
    else if (key === 'annex_iii_points') out.push(value?.length ? `Use: Annex III ${value.join(', ')}` : 'Use: none of the Annex III uses');
    else if (key === 'human_final_decision') out.push(value ? 'A person makes the final decision' : 'No person makes the final decision');
    else if (key === 'provides_gpai_model') out.push(value ? 'You provide the general-purpose model' : 'You do not provide the model');
    else if (key === 'scope_exclusion') out.push(value === 'none' ? 'Also used for other purposes' : `Used only for a purpose Article ${value} excludes`);
    else if (key === 'possible_prohibited_practices') out.push(...value.map((practice) => `Practice: ${PRACTICE_TEXT[practice] ?? practice}`));
    else if (ANSWER_TEXT[key]?.[String(value)]) out.push(ANSWER_TEXT[key][String(value)]);
    else out.push(`${key.replace(/_/g, ' ')}: ${Array.isArray(value) ? value.join(', ') || 'none' : String(value)}`);
  }
  return out;
}

/** Which screen to show for a resolver error: an empty page is not a failure, it is an empty state. */
export function errorKind(message) {
  const text = String(message ?? '').toLowerCase();
  if (/no (summary or description|text|description) to read/.test(text)) return 'empty';
  if (/did not answer in time|could not reach|http 5\d\d|try again/.test(text)) return 'retryable';
  return 'error';
}

/** Titles for the error box, by the error code the resolver sends (see ERROR_CODES in src/actpath.js). */
export const ERROR_TITLES = {
  api_not_found: 'The ActPath service is unavailable',
  api_server: 'The ActPath service had a problem',
  api_timeout: 'The ActPath service is taking too long',
  api_network: 'Forge could not reach the ActPath service',
  api_auth: 'The ActPath service refused the request',
  api_rejected: 'The ActPath service could not use this text',
  invalid_input: 'Something in the request needs fixing',
  empty_input: 'Nothing to check yet',
  no_ai_described: 'No AI system described',
  dossier_page: 'This page is a system dossier',
  fria_page: 'This page is a FRIA draft',
  registration_page: 'This page is a registration draft',
  not_found: 'Not found, or no permission to see it',
  forbidden: 'You do not have permission',
  site_error: 'Atlassian did not answer',
  plan_item: 'This work item is part of a compliance plan',
  incident_item: 'This work item is a serious incident report',
  context_expired: 'The linked context has changed',
  prohibited: 'Nothing to plan for a banned practice',
  no_duties: 'No duties to plan',
  is_subtask: 'Plan on the parent work item',
  no_subtask_type: 'This project has no sub-tasks',
  forge_timeout: 'The check took too long',
  forge_auth: 'Access needs your approval',
  forge_error: 'The panel could not run the check',
  unknown: 'ActPath could not check this',
};

/**
 * A rejected invoke() never reached the resolver's own error handling: Forge stopped the function (25 s limit),
 * the user has not granted the app access yet, or the bridge failed. Turn it into a normal error response.
 */
export function bridgeErrorResponse(error) {
  const text = String(error?.message ?? error ?? '');
  if (/timed? ?out|timeout|took too long/i.test(text)) {
    return { ok: false, code: 'forge_timeout', retryable: true, error: 'Forge stopped the check after 25 seconds, usually because the ActPath service was starting up. Try again: the second check is normally fast.' };
  }
  if (error?.name === 'NEEDS_AUTHENTICATION_ERR' || /\b401\b|consent|allow access|authentication required/i.test(text)) {
    return { ok: false, code: 'forge_auth', retryable: true, error: 'This app needs your permission before it can read the content. Allow access when Atlassian asks, then try again.' };
  }
  if (/\b403\b|unauthori[sz]ed|forbidden|permission|authenticat/i.test(text)) {
    return { ok: false, code: 'forbidden', retryable: false };
  }
  return { ok: false, code: 'forge_error', retryable: true, error: 'The panel could not run the check in Forge. Reload the page and try again.' };
}

const ERROR_MESSAGES = {
  forbidden: 'Ask your Jira or Confluence admin for access, then try again.',
  not_found: 'Check the work item or page and make sure you have access, then try again.',
  forge_auth: 'Allow access when Atlassian asks, then try again.',
  api_auth: 'Ask your admin to check the app’s access to ActPath.',
  api_not_found: 'The ActPath service is unavailable. Try again in a few minutes.',
  api_server: 'The ActPath service could not finish this request. Try again in a moment.',
  api_timeout: 'The ActPath service took too long to answer. Try again.',
  api_network: 'ActPath could not reach its service. Try again in a moment.',
  api_rejected: 'Check the description and selected answers, then try again.',
  site_error: 'Atlassian could not complete the request. Try again in a moment.',
};

/** Present actionable copy while keeping protocol and trace details out of user-facing surfaces. */
export function surfaceError(response, fallback = 'ActPath could not complete this request. Try again.') {
  const raw = String(response?.error ?? '').trim();
  const accessDenied = /\bHTTP\s+40[13]\b|permission denied|access denied/i.test(raw);
  const code = response?.code && response.code !== 'unknown' ? response.code : accessDenied ? 'forbidden' : 'unknown';
  const permission = ['forbidden', 'not_found', 'forge_auth', 'api_auth'].includes(code);
  const technical = /\bHTTP\s+\d{3}\b|\b(?:TypeError|ReferenceError|SyntaxError)\b|\n\s*at\s+/i.test(raw);
  return {
    kind: permission ? 'permission' : 'error', code,
    title: ERROR_TITLES[code],
    message: code === 'api_rejected' && raw && !technical
      ? raw
      : ERROR_MESSAGES[code] ?? (!technical && raw ? raw : fallback),
    retryable: response?.retryable ?? (!permission || code === 'forge_auth'),
  };
}

const LOW_LABELS = new Set(['MINIMAL', 'NOT HIGH-RISK']);

/**
 * Turn a resolver response ({ok, result} or {ok:false, error}) into one UI state:
 * idle | loading | empty | not-ai | error | question | result | language-unsure | no-verdict. Successful states carry `notices`
 * (for example 'non_english') for a banner above the result.
 */
export function viewState(response) {
  if (!response) return { kind: 'idle' };
  if (response.ok === false || response.status === 'error') {
    const message = response.error || 'Something went wrong while checking this against the EU AI Act.';
    if (response.code === 'no_ai_described') return { kind: 'not-ai', message };
    const kind = errorKind(message);
    if (kind === 'empty' || response.code === 'empty_input') return { kind: 'empty', message, retryable: false };
    const problem = surfaceError(response, 'ActPath could not check this. Try again.');
    return { ...problem, title: problem.title ?? ERROR_TITLES.unknown };
  }
  const result = response.result ?? response;
  const notices = Array.isArray(response.notices) ? response.notices : [];
  if (result.status === 'needs_input' && result.question) return { kind: 'question', result, notices };
  if (result.status === 'classified' && !result.verdict) return { kind: 'no-verdict', result, notices };
  // Non-English text where ActPath found nothing that triggers a duty: more likely it could not read the text than
  // that the system is harmless, so ask for more instead of showing a confident low verdict.
  if (result.status === 'classified' && notices.includes('non_english') && LOW_LABELS.has(String(result.verdict?.label ?? '').toUpperCase())) {
    return { kind: 'language-unsure', result, notices };
  }
  if (result.status === 'classified') return { kind: 'result', result, notices };
  return { kind: 'error', message: 'ActPath returned an incomplete answer. Check again.', retryable: true };
}

/** True for verdicts that mean the practice is (or may be) banned under Article 5. */
export function isProhibited(label) {
  return /PROHIBITED/.test(String(label ?? '').toUpperCase());
}

/** Risk levels in the order the register lists them: most serious first. */
export const RISK_ORDER = ['PROHIBITED', 'POSSIBLY PROHIBITED', 'HIGH-RISK', 'TRANSPARENCY', 'GPAI', 'NOT HIGH-RISK', 'MINIMAL', 'OUT OF SCOPE'];

/**
 * Totals for the AI Act register across Jira and Confluence: one entry per risk level present, most serious first,
 * plus the grand total. Sources that failed count as zero.
 */
export function registerSummary(jira, confluence) {
  const counts = {};
  for (const source of [jira, confluence]) {
    if (!source?.ok) continue;
    const rows = source.issues ?? source.pages;
    if (Array.isArray(rows)) {
      // Count what each row shows, so a hedged PROHIBITED verdict is counted as "Possibly prohibited".
      for (const row of rows) { const label = displayLabel(row.riskLabel, row.plainLabel) ?? 'unknown'; counts[label] = (counts[label] ?? 0) + 1; }
    } else {
      for (const [label, n] of Object.entries(source.counts ?? {})) counts[label] = (counts[label] ?? 0) + n;
    }
  }
  const order = (label) => { const i = RISK_ORDER.indexOf(label); return i === -1 ? RISK_ORDER.length : i; };
  const levels = Object.keys(counts).filter((l) => l !== 'unknown').sort((a, b) => order(a) - order(b))
    .map((label) => ({ label, count: counts[label], ...riskStyle(label) }));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { total, levels };
}

/**
 * Deadline figures for the register, from the dates saved with each result (the legal graph's next date for that
 * system and role). `next`: the nearest date still ahead, how many days away and which systems it affects.
 * `passed`: systems whose saved next date is already behind us, so those duties now apply and the result should be
 * checked again to show the date after it. Sources that failed count as empty.
 * @param {any} jira @param {any} confluence @param {string} [today] YYYY-MM-DD, defaults to today (UTC)
 */
export function registerDeadlines(jira, confluence, today = new Date().toISOString().slice(0, 10)) {
  const rows = [
    ...(jira?.ok ? (jira.issues ?? []).map((i) => ({ name: i.key, date: i.nextDeadline })) : []),
    ...(confluence?.ok ? (confluence.pages ?? []).map((p) => ({ name: p.title || `Page ${p.id}`, date: p.nextDeadline })) : []),
  ].filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(String(row.date ?? '')));
  const ahead = rows.filter((row) => row.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const passed = rows.filter((row) => row.date < today);
  let next = null;
  if (ahead.length) {
    const date = ahead[0].date;
    const names = ahead.filter((row) => row.date === date).map((row) => row.name);
    const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    next = { date, days, count: names.length, names };
  }
  return { next, passed: { count: passed.length, names: passed.map((row) => row.name) }, dated: rows.length };
}

/** "today", "tomorrow", "in 12 days" for a whole number of days ahead. */
export function daysAway(days) {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

/** Sort register rows: most serious risk first, then the nearest upcoming date. */
export function sortRegisterRows(rows) {
  const order = (label) => { const i = RISK_ORDER.indexOf(label); return i === -1 ? RISK_ORDER.length : i; };
  return [...(rows ?? [])].sort((a, b) => order(a.riskLabel) - order(b.riskLabel)
    || String(a.nextDeadline ?? '9999').localeCompare(String(b.nextDeadline ?? '9999')));
}

/** Position of a risk level in RISK_ORDER (unknown labels last), used as the table's sort value. */
export function riskRank(label) {
  const i = RISK_ORDER.indexOf(label);
  return i === -1 ? RISK_ORDER.length : i;
}

/** Register rows whose name (key, summary or page title) contains the search text, case-insensitive. */
export function filterRegisterRows(rows, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return rows ?? [];
  return (rows ?? []).filter((row) => [row.key, row.summary, row.title].some((v) => String(v ?? '').toLowerCase().includes(q)));
}

/**
 * Where the same list opens in the product's own search, which also exports to CSV and Excel
 * (Jira issue search: Export; Confluence search: filters). Relative to the site.
 */
export function productSearchUrl(kind, query) {
  if (!query) return null;
  return kind === 'issue' ? `/issues/?jql=${encodeURIComponent(query)}` : `/wiki/search?cql=${encodeURIComponent(query)}`;
}

/**
 * The law timeline across the register: every date on which saved systems' duties apply, with the systems and
 * the number of duties that start that day. Uses each saved result's full list of dates (dutyDates); results saved
 * before that list existed only know their next date, and `partial` says so.
 */
export function registerTimeline(jira, confluence, today = new Date().toISOString().slice(0, 10)) {
  const valid = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d ?? ''));
  const systems = [
    ...(jira?.ok ? (jira.issues ?? []).map((i) => ({ name: i.key, dates: i.dutyDates, next: i.nextDeadline })) : []),
    ...(confluence?.ok ? (confluence.pages ?? []).map((p) => ({ name: p.title || `Page ${p.id}`, dates: p.dutyDates, next: p.nextDeadline })) : []),
  ].map((s) => Array.isArray(s.dates)
    ? { name: s.name, full: true, dates: s.dates.filter((d) => valid(d?.date)).map((d) => ({ date: d.date, count: Number(d.count) || 0 })) }
    : { name: s.name, full: false, dates: valid(s.next) ? [{ date: s.next, count: null }] : [] });
  const byDate = new Map();
  for (const system of systems) {
    for (const { date, count } of system.dates) {
      const row = byDate.get(date) ?? { date, systems: [], duties: 0, dutiesKnown: true };
      if (!row.systems.includes(system.name)) row.systems.push(system.name);
      if (count === null) row.dutiesKnown = false; else row.duties += count;
      byDate.set(date, row);
    }
  }
  const dayMs = 86_400_000;
  const dates = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((row) => ({
    ...row,
    days: Math.round((Date.parse(`${row.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / dayMs),
  }));
  return { dates, systems: systems.length, dated: systems.filter((s) => s.dates.length).length, partial: systems.some((s) => !s.full && s.dates.length) };
}

/**
 * The register as it stands on one day: how many systems already have duties that apply, how many duties, and
 * the next date on which more start. `asOf` is a yyyy-mm-dd day; dates on or before it apply.
 */
export function timelineAsOf(timeline, asOf) {
  const dates = timeline?.dates ?? [];
  const applying = dates.filter((d) => d.date <= asOf);
  const systems = new Set(applying.flatMap((d) => d.systems));
  const upcoming = dates.find((d) => d.date > asOf) ?? null;
  return {
    asOf,
    systems: systems.size,
    duties: applying.reduce((sum, d) => sum + d.duties, 0),
    dutiesKnown: applying.every((d) => d.dutiesKnown),
    next: upcoming ? {
      date: upcoming.date,
      days: Math.round((Date.parse(`${upcoming.date}T00:00:00Z`) - Date.parse(`${asOf}T00:00:00Z`)) / 86_400_000),
      systems: upcoming.systems,
      duties: upcoming.dutiesKnown ? upcoming.duties : null,
    } : null,
  };
}
