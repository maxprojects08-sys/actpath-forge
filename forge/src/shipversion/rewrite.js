// Rewriting a description, one sentence at a time. Pure: no Forge, no React, no engine.
// The sentences that made a provision apply go, the redesign's sentence takes their place, and every other word stays
// exactly as the author wrote it. The list of kept, removed and added pieces is the diff the screen shows, so the diff
// can never say anything else than what was classified.

/** Abbreviations whose full stop does not end a sentence. */
const ABBREVIATION = /(?:\b(?:e\.g|i\.e|etc|vs|approx|incl|no|nr|art|dr|mr|mrs|ms|prof|inc|ltd|st)|\b[A-Z])\.$/i;

/**
 * The sentences of a text, in order. A line break always ends one, so a summary, a heading or a list item is a piece
 * of its own. `gap` is the white space that followed it, so joining text and gap gives back the original.
 * @param {string} text
 * @returns {{ start: number, end: number, text: string, gap: string }[]}
 */
export function sentences(text) {
  const source = String(text ?? '');
  const out = [];
  let start = 0;
  const push = (end, next) => {
    const piece = source.slice(start, end);
    if (piece.trim()) out.push({ start, end, text: piece, gap: source.slice(end, next) });
    else if (out.length) out.at(-1).gap += source.slice(start, next);
    start = next;
  };
  const boundary = /(\s*\n\s*)|([.!?]["'”’)\]]*)(\s+)(?=["'“‘(\[]?[\p{Lu}\p{N}])/gu;
  for (let found = boundary.exec(source); found; found = boundary.exec(source)) {
    if (found[1] !== undefined) push(found.index, boundary.lastIndex);
    else {
      const end = found.index + found[2].length;
      if (!ABBREVIATION.test(source.slice(start, end))) push(end, boundary.lastIndex);
    }
  }
  push(source.length, source.length);
  return out;
}

/** White space and case do not matter when a quote is looked up in the text it was taken from. */
const loose = (value) => String(value).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

/**
 * Which sentences hold the words that made a provision apply. The engine quotes a couple of words either side of the
 * phrase, so a quote can reach into the next sentence: only the phrase itself decides. The engine looks for the first
 * place where the phrase stands, so this does too.
 * @param {{ start: number, end: number }[]} pieces
 * @param {string} text
 * @param {{ quote?: string, phrase?: string }[]} evidence
 * @returns {Set<number>} indexes into `pieces`
 */
export function sentencesWith(pieces, text, evidence) {
  const hit = new Set();
  for (const { quote, phrase } of evidence ?? []) {
    const wanted = String(phrase ?? quote ?? '').trim();
    if (!wanted) continue;
    const found = new RegExp(loose(wanted), 'iu').exec(text);
    if (!found) continue;
    const from = found.index;
    const to = from + found[0].length;
    pieces.forEach((piece, index) => { if (piece.start < to && piece.end > from) hit.add(index); });
  }
  return hit;
}

// What a system does to people or to data, and what comes out of it.
const DOES = new RegExp(`\\b(?:${['rank', 'scor', 'rat(?:es?|ed|ing|ings)\\b', 'evaluat', 'assess', 'predict', 'profil', 'shortlist', 'flag', 'detect', 'monitor',
  'track', 'watch', 'analy[sz]', 'analytic', 'recogni[sz]', 'recognition', 'identif', 'classif', 'categori[sz]', 'infer', 'recommend', 'suggest', 'select', 'filter',
  'screen(?:s|ed|ing)?\\b', 'match', 'grad(?:es?|ed|ing)\\b', 'compar', 'measur', 'listen', 'scan', 'spot(?:s|ted|ting)?\\b', 'estimat', 'calculat', 'learn',
  'reports?\\b', 'alert', 'warn', 'dashboard', 'results?\\b', 'outputs?\\b', 'surveillance', 'proctor', 'sentiment', 'who\\b'].join('|')})`, 'i');
// The system itself, by any of its usual names, or a wish of its future user.
const SYSTEM = /\b(?:AI|artificial intelligence|machine learning|systems?|tools?|models?|algorithms?|software|bots?|chatbots?|assistants?|applications?|apps?|platforms?|solutions?|products?|cameras?|webcams?)\b|^\W*as an? [^.]{1,60}\bI (?:want|need|can|would like)\b/i;
// "It flags noise" goes on about the old system; "It runs in Frankfurt" is true of the new one as well.
const GOES_ON = /^\W*(?:it|they|this|these|that)\b(?!\s+(?:runs?|works?|costs?|lives?|starts?|launch(?:es)?|(?:is|are) (?:hosted|stored|paid|due|live))\b)/i;
// What a line can be about and still be true of the new design: where it runs, what is stored, when it is due, who pays.
const STILL_TRUE = new RegExp(`(?:\\b(?:${['(?:runs?|works?) (?:on|in|with)\\b', 'host(?:s|ed|ing)?\\b', 'stor(?:es?|ed|age|ing)\\b', 'delet', 'retention', 'encrypt', 'backups?\\b', 'servers?\\b', 'cloud\\b', 'on-?prem', 'data cent(?:re|er)',
  'EU region', 'GDPR', 'DPIA', 'deadline', 'due\\b', 'launch', 'roll-?out', 'go[- ]live', 'releases?\\b', 'sprint', 'quarter', 'Q[1-4]\\b',
  'budget', 'costs?\\b', 'licen[cs]e', 'pays? for', 'paid (?:by|from)', 'owners?\\b', 'API\\b', 'SSO\\b', 'browsers?\\b', 'dark mode', 'WCAG', 'translat'].join('|')})|[€$£])`, 'i');
const MONTH = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/;
// Not when it speaks of people, or of a limit that decides about them: "Below 500 we say no".
const ABOUT_PEOPLE = new RegExp(`\\b(?:${['applicants?', 'candidates?', 'customers?', 'clients?', 'employees?', 'staff', 'agents?', 'students?', 'pupils?', 'patients?', 'users?', 'people', 'persons?', 'colleagues?', 'workers?',
  'drivers?', 'citizens?', 'residents?', 'tenants?', 'borrowers?', 'claimants?', 'members?', 'families', 'child(?:ren)?', 'parents?', 'women', 'men', 'them', 'they', 'those', 'who(?:ever|m)?', 'everyone', 'anyone', 'nobody',
  'below', 'above', 'under', 'over', 'lowest', 'highest', 'top', 'bottom', 'best', 'worst', 'slowest', 'fastest', 'reject\\w*', 'declin\\w*', 'refus\\w*', 'den(?:y|ied|ies)', 'approv\\w*', 'invit\\w*', 'priorit\\w*', 'bonus\\w*'].join('|')})\\b`, 'i');

const isListItem = (text) => /^\s*(?:[-*•–]|\d+[.)])\s/.test(text);
const isHeading = ({ text, gap }) => text.length <= 60 && /\n/.test(gap) && !/[.!?;,]$/.test(text) && !isListItem(text);

/**
 * Which pieces describe what the old system is and does, whether or not the engine reacted to their words. The new
 * sentence takes the place of all of them: "it rates every agent" may not stay in a design that no longer rates
 * anybody, even if the law would let the rest of the text pass. A line can say so in any words ("Below 500 we say no"),
 * so only what is clearly about something else stays, such as hosting, storage, dates or money, and headings.
 * @param {{ text: string, gap: string }[]} pieces
 * @param {Set<number>} drop indexes that go already
 * @param {boolean} hasTitle whether the first piece is the title; it goes only when it names what the system does
 * @param {Set<number>} [decision] indexes of the lines that say who decides, which some redesigns still need
 * @returns {Set<number>}
 */
export function oldDesign(pieces, drop, hasTitle = false, decision = new Set()) {
  const gone = new Set(drop);
  pieces.forEach((piece, index) => {
    const { text } = piece;
    const isTitle = hasTitle && index === 0;
    const isElse = isHeading(piece) || decision.has(index) || ((STILL_TRUE.test(text) || MONTH.test(text)) && !ABOUT_PEOPLE.test(text));
    if (DOES.test(text) || (!isTitle && (SYSTEM.test(text) || GOES_ON.test(text) || !isElse))) gone.add(index);
  });
  return gone;
}

/** The cut plus every heading that has nothing left under it, unless the new sentence goes there. */
function withEmptyHeadings(pieces, drop, first, hasTitle) {
  const gone = new Set(drop);
  pieces.forEach((piece, index) => {
    if (gone.has(index) || (hasTitle && index === 0) || !isHeading(piece)) return;
    let next = index + 1;
    while (next < pieces.length && !isHeading(pieces[next])) next += 1;
    if (next > index + 1 && !(first > index && first < next) && pieces.slice(index + 1, next).every((_, offset) => gone.has(index + 1 + offset))) gone.add(index);
  });
  return gone;
}

const COMMON = new Set(`about after again also been before could data does during each every from have into like made make more most need only other over should some start
  such take team than that their them then there these they this those under used very want were what when where which while will with work would your`.split(/\s+/));
const topics = (text) => (text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map((word) => word.replace(/s$/, '')).filter((word) => word.length > 3 && !COMMON.has(word));

/**
 * Which of the pieces that stayed talk about the same things as the ones that went ("exams from home" next to "watches
 * students during the exam"). Used when the engine still sees the old use without naming a word.
 * @param {{ text: string }[]} pieces
 * @param {Iterable<number>} gone
 * @param {number[]} stayed
 */
export function sameTopic(pieces, gone, stayed) {
  const old = new Set([...gone].flatMap((index) => topics(pieces[index].text)));
  return stayed.filter((index) => topics(pieces[index].text).some((word) => old.has(word)));
}

/**
 * Take sentences out and put the redesign in the place of the first one. When only the first line (the summary or page
 * title) had to go, the redesign follows it as the description.
 * @param {{ text: string, gap: string }[]} pieces the sentences of the original
 * @param {Set<number>} drop indexes to take out
 * @param {{ wording: string, name: string, hasTitle?: boolean }} redesign its sentences, and a neutral name for the first line
 * @returns {{ text: string, parts: { kind: 'kept' | 'removed' | 'added', text: string }[] }}
 */
export function rewrite(pieces, drop, { wording, name, hasTitle = false }) {
  const parts = [];
  let text = '';
  let placed = false;
  const add = (kind, value, gap) => {
    parts.push({ kind, text: value });
    if (kind !== 'removed') text += value + gap;
  };
  const lines = (space) => (space.match(/\n/g) ?? []).length;
  const firstBody = [...drop].filter((index) => !(hasTitle && index === 0)).sort((a, b) => a - b)[0];
  const gone = withEmptyHeadings(pieces, drop, firstBody, hasTitle);
  pieces.forEach((piece, index) => {
    const isTitle = hasTitle && index === 0;
    if (!gone.has(index)) {
      add('kept', piece.text, piece.gap);
    } else if (isTitle) {
      add('removed', piece.text, '');
      add('added', name, piece.gap || '\n\n');
    } else {
      add('removed', piece.text, '');
      // In a list the new sentence is an item as well.
      if (index === firstBody) { add('added', `${/^\s*(?:[-*•–]|\d+[.)])\s+/.exec(piece.text)?.[0] ?? ''}${wording}`, piece.gap || ' '); placed = true; }
      // The paragraph still ends where its last sentence ended.
      else if (text && lines(piece.gap) > lines(/\s*$/.exec(text)[0])) text = text.trimEnd() + piece.gap;
    }
    // Only the title was taken out: the new sentence still has to say what the system does now.
    if (isTitle && firstBody === undefined) { if (!/\s$/.test(text)) text += '\n\n'; add('added', wording, ' '); placed = true; }
  });
  if (!placed) { if (text && !/\s$/.test(text)) text += ' '; add('added', wording, ''); }
  return { text: text.trim(), parts };
}
