// The audit binder: what goes on its pages. One evidence row per system, the same rows as the CSV export, which is
// attached to the PDF with its signature. pdf.js draws, fonts.js measures.
import { createHash } from 'node:crypto';
import { COLUMNS, toCsv } from '../evidence.js';
import { displayLabel, eurlexUrlFor, formatDate, legalLabel, plural, riskRank, riskStyle, verdictMeaning } from '../frontend/components/model.js';
import { signExport, UNSIGNED_TRAILER } from '../signing.js';
import { widthOf, wrap } from './fonts.js';
import { createPdf, PAGE } from './pdf.js';

export const VERIFY_URL = 'https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/verify/verify.html';
export const ATTACHMENT = 'actpath-evidence.csv';

const LEFT = 48;
const RIGHT = PAGE.width - LEFT;
const INNER = RIGHT - LEFT;
/** Nothing but the footer is drawn below this line. */
const BOTTOM = PAGE.height - 66;

const INK = '#172B4D';
const SUBTLE = '#505F79';
const LINK = '#0C66E4';
const LINE = '#DCDFE4';
const PANEL = '#F7F8F9';
const NAVY = '#101828';
const GOLD = '#C9A227';
const WHITE = '#FFFFFF';

/** The colours of the risk levels, as on the screens of the app. */
const RED = { solid: '#C9372C', on: WHITE, soft: '#FFECEB' };
const GREEN = { solid: '#1F845A', on: WHITE, soft: '#DCFFF1' };
const GREY = { solid: '#626F86', on: WHITE, soft: '#F1F2F4' };
const AMBER = { solid: '#FBC828', on: INK, soft: '#FFF7D6' };
const COLORS = {
  PROHIBITED: RED, 'POSSIBLY PROHIBITED': RED, 'HIGH-RISK': AMBER,
  TRANSPARENCY: { solid: '#0C66E4', on: WHITE, soft: '#E9F2FF' }, GPAI: { solid: '#6E5DC6', on: WHITE, soft: '#F3F0FF' },
  'NOT HIGH-RISK': GREEN, MINIMAL: GREEN,
};
const colorsOf = (label) => COLORS[label] ?? GREY;

/** What the printed SHA-256 covers: the attached file ends with a signature line that is not part of it. */
const DIGEST = 'Evidence CSV SHA-256 (the records, without the signature line at the end of the file)';

const DRAFT_PAGE = /(?:^|, )page (\d+)$/;

/** The dossier page that the decision log of a Confluence page recorded last, unless the log was altered. */
function dossierUrl(row, siteUrl) {
  if (row.Source !== 'Confluence' || row['Decision log check'] === 'Log altered') return null;
  const serializedLog = row['Decision log (JSON)'];
  if (!serializedLog) return null;
  const event = JSON.parse(serializedLog).entries.findLast(({ action }) => action === 'dossier');
  const pageId = DRAFT_PAGE.exec(event?.note ?? '')?.[1];
  return pageId ? `${siteUrl}/wiki/pages/viewpage.action?pageId=${pageId}` : null;
}

function reviewText(row) {
  const state = row['Human review'];
  if (state === 'n/a') return 'Kept in Jira only';
  if (!row['Reviewed on']) return state;
  const on = formatDate(row['Reviewed on']);
  if (state !== 'Reviewed') return `${state}, last reviewed on ${on}`;
  return `Reviewed on ${on}${{ Yes: ' by an independent reviewer', No: ', not by an independent reviewer' }[row['Independent reviewer']] ?? ''}`;
}

/** When the next duties start. A system whose duties all apply already has no next date. */
function nextStart(row, { counts = [] }, day) {
  const next = formatDate(row['Next duties start']);
  if (next) return next;
  if (row.Duties === 0) return 'None';
  return counts.length && counts.every(({ date }) => date <= day) ? 'All in force' : 'Not recorded';
}

/** One evidence row with the names and words the binder prints. */
function readSystem(row, { siteUrl, plans, duties, day }) {
  const id = row['Key or page id'];
  const label = displayLabel(row['Risk level'], row.Verdict);
  const style = riskStyle(label);
  const inJira = row.Source === 'Jira';
  return {
    row, id, label, inJira,
    colors: colorsOf(style.label),
    risk: style.short,
    meaning: label ? verdictMeaning(label, row.Verdict).replace(', from the dates shown below', '') : '',
    verdict: legalLabel(row.Verdict, style.short),
    name: row.Name || 'Saved AI Act result',
    place: inJira ? id : `Confluence page ${id}`,
    duties: duties.get(id) ?? {},
    next: nextStart(row, duties.get(id) ?? {}, day),
    plan: plans.get(id) ?? (inJira ? 'Status unavailable' : 'Kept in Jira only'),
    dossier: dossierUrl(row, siteUrl),
    edited: row['Edited since saved'] === 'Yes',
  };
}

/** What an auditor would ask about first. Only what the rows say, no judgement of the systems. */
function openPoints(systems) {
  const names = (list) => (list.length > 4 ? '' : ` (${list.map(({ inJira, id }) => (inJira ? id : `page ${id}`)).join(', ')})`);
  const point = (list, one, many) => (list.length ? [`${plural(list.length, 'system')} ${list.length === 1 ? one : many}${names(list)}.`] : []);
  return [
    ...point(systems.filter(({ row, label }) => row.Source === 'Jira' && /PROHIBITED|^HIGH-RISK/.test(label ?? '') && row['Human review'] !== 'Reviewed'),
      'is prohibited or high-risk and has no current human review', 'are prohibited or high-risk and have no current human review'),
    ...point(systems.filter(({ edited }) => edited), 'was edited after its result was saved', 'were edited after their results were saved'),
    ...point(systems.filter(({ row }) => row['Decision log check'] !== 'Verified'),
      'has a decision log that does not confirm the saved result', 'have a decision log that does not confirm the saved result'),
  ];
}

/** The ActPath mark, `size` points wide. */
function mark(page, x, y, size) {
  const s = size / 24;
  const ring = (cx, cy, options) => page.box(x + (cx - 2.5) * s, y + (cy - 2.5) * s, 5 * s, 5 * s, { radius: 2.5 * s, thickness: 1.8 * s, ...options });
  const path = (...points) => page.line(...points.map((value, index) => (index % 2 ? y : x) + value * s), { color: GOLD, thickness: 1.8 * s });
  path(6.4, 16, 10.7, 9.1);
  path(13.4, 9.2, 17.7, 14);
  ring(5, 18, { stroke: GOLD });
  ring(12, 7, { fill: GOLD });
  ring(19, 16, { stroke: GOLD });
}

/**
 * Pages that fill from top to bottom. `need(height)` starts a new page when that much does not fit any more; `again`
 * draws what a following page starts with and returns where its content begins.
 */
function createFlow(pdf, start, again) {
  const flow = {
    page: pdf.page(), y: start, again,
    need(height) {
      if (flow.y + height <= BOTTOM) return false;
      flow.page = pdf.page();
      flow.y = flow.again(flow.page);
      return true;
    },
    /** Lines of text, with the page break where it falls. */
    write(text, { x = LEFT, width = INNER, size = 10, font = 'regular', color = INK, lead = size * 1.4, maxLines = Infinity, link = null } = {}) {
      for (const line of wrap(text, width, size, font, maxLines)) {
        flow.need(lead);
        const drawn = flow.page.text(x, flow.y + size, line, { size, font, color });
        if (link) flow.page.link(drawn.left, flow.y, drawn.width, lead, link);
        flow.y += lead;
      }
    },
    heading(text, size = 13) {
      flow.need(size + 44);
      flow.page.text(LEFT, flow.y + size, text, { size, font: 'bold' });
      flow.y += size + 9;
    },
  };
  return flow;
}

function chip(page, x, y, text, { solid, on }) {
  const width = widthOf(text, 8.5, 'bold') + 12;
  page.box(x, y, width, 15, { fill: solid, radius: 3 });
  page.text(x + 6, y + 10.6, text, { size: 8.5, font: 'bold', color: on });
  return width;
}

/** A box on a grey ground with label and value pairs, for fingerprints and other values to compare. */
function valueBox(flow, items) {
  const rows = items.map((item) => ({ ...item, lines: wrap(item.value, INNER - 28, 8.5, item.font ?? 'mono') }));
  const height = rows.reduce((sum, { lines }) => sum + 14 + lines.length * 12 + 6, 14);
  flow.need(height);
  flow.page.box(LEFT, flow.y, INNER, height, { fill: PANEL, stroke: LINE, radius: 6 });
  let y = flow.y + 10;
  for (const { label, lines, font = 'mono' } of rows) {
    flow.page.text(LEFT + 14, y + 9, label, { size: 8.5, color: SUBTLE });
    y += 14;
    for (const line of lines) { flow.page.text(LEFT + 14, y + 9, line, { size: 8.5, font }); y += 12; }
    y += 6;
  }
  flow.y += height;
}

const notice = (flow, text, colors) => {
  const lines = wrap(text, INNER - 32, 10);
  const height = lines.length * 14 + 16;
  flow.need(height);
  flow.page.box(LEFT, flow.y, INNER, height, { fill: colors.soft, radius: 4 });
  flow.page.box(LEFT, flow.y, 4, height, { fill: colors.solid });
  lines.forEach((line, index) => flow.page.text(LEFT + 18, flow.y + 19 + index * 14, line));
  flow.y += height;
};

const SHARES = { height: 16, least: 10 };

/** The risk levels as one bar, most serious first, with the number of systems of each below it. */
function riskBar(flow, systems) {
  const levels = [...new Set(systems.map(({ label }) => label))].sort((a, b) => riskRank(a) - riskRank(b))
    .map((label) => ({ label, count: systems.filter((system) => system.label === label).length }));
  const free = INNER - levels.length * SHARES.least - (levels.length - 1) * 2;
  let x = LEFT;
  for (const { label, count } of levels) {
    const width = SHARES.least + free * count / systems.length;
    flow.page.box(x, flow.y, width, SHARES.height, { fill: colorsOf(label).solid });
    x += width + 2;
  }
  flow.y += SHARES.height + 9;
  x = LEFT;
  for (const { label, count } of levels) {
    const text = `${count} ${riskStyle(label).short}`;
    const width = 14 + widthOf(text, 10);
    if (x + width > RIGHT) { x = LEFT; flow.y += 17; }
    flow.page.box(x, flow.y + 2, 8, 8, { fill: colorsOf(label).solid, radius: 2 });
    flow.page.text(x + 14, flow.y + 10, text);
    x += width + 20;
  }
  flow.y += 17;
}

const TABLE = { name: LEFT + 8, risk: LEFT + 226, duties: LEFT + 372, date: LEFT + 384, page: RIGHT - 8 };

function tableHead(page, y) {
  const label = (x, text, align) => page.text(x, y + 11, text, { size: 8.5, color: SUBTLE, align });
  label(TABLE.name, 'AI system');
  label(TABLE.risk, 'Risk level');
  label(TABLE.duties, 'Duties', 'right');
  label(TABLE.date, 'Next duties start');
  label(TABLE.page, 'Page', 'right');
  page.line(LEFT, y + 18, RIGHT, y + 18, { color: '#8590A2' });
  return y + 18;
}

/** The front pages: what is in the binder and what it says at a glance. `pageOf` gives the first page of a system. */
function drawCover(pdf, { systems, site, day, signed, digest, missingSources, pageOf, verifyPage }) {
  const flow = createFlow(pdf, 226, () => LEFT);
  const { page } = flow;
  page.box(0, 0, PAGE.width, 200, { fill: NAVY });
  mark(page, LEFT, 32, 30);
  const name = page.text(LEFT + 40, 54, 'ActPath', { size: 17, font: 'bold', color: WHITE });
  page.text(name.left + name.width + 9, 54, 'for Jira and Confluence', { size: 11, color: '#CFD4DB' });
  page.text(LEFT, 122, 'EU AI Act audit binder', { size: 33, font: 'bold', color: WHITE });
  page.text(LEFT, 147, [site, `Report date: ${formatDate(day)}`].filter(Boolean).join('   |   '), { size: 12, color: '#CFD4DB' });
  const jira = systems.filter(({ inJira }) => inJira).length;
  const parts = [jira && plural(jira, 'work item') + ' in Jira', systems.length - jira && plural(systems.length - jira, 'page') + ' in Confluence'];
  page.text(LEFT, 176, `Included systems: ${systems.length}  (${parts.filter(Boolean).join(', ')})`, { size: 12, font: 'bold', color: WHITE });

  if (missingSources.length) {
    notice(flow, `Sources unavailable: ${missingSources.join(', ')}. Its saved results are not in this binder.`, AMBER);
    flow.y += 20;
  }
  flow.heading('Risk levels');
  riskBar(flow, systems);
  flow.y += 14;

  flow.heading('Open points in these records');
  const points = openPoints(systems);
  for (const text of points.length ? points : ['None: every result is current, every review that applies is done, and every decision log confirms its result.']) {
    flow.page.box(LEFT + 2, flow.y + 4.5, 4, 4, { fill: points.length ? GOLD : GREEN.solid, radius: 2 });
    flow.write(text, { x: LEFT + 14, width: INNER - 14 });
    flow.y += 2;
  }
  flow.y += 14;

  flow.heading('AI systems');
  flow.y = tableHead(flow.page, flow.y - 4);
  flow.again = (next) => tableHead(next, LEFT);
  for (const [index, system] of systems.entries()) {
    const lines = wrap(system.name, TABLE.risk - TABLE.name - 14, 10, 'bold', 2);
    const height = lines.length * 13 + 25;
    flow.need(height);
    lines.forEach((line, at) => flow.page.text(TABLE.name, flow.y + 16 + at * 13, line, { font: 'bold' }));
    flow.page.text(TABLE.name, flow.y + 16 + lines.length * 13 - 1, system.place, { size: 8.5, color: SUBTLE });
    const middle = flow.y + height / 2;
    chip(flow.page, TABLE.risk, middle - 7.5, system.risk, system.colors);
    const cell = (x, text, options) => flow.page.text(x, middle + 3.5, text, options);
    cell(TABLE.duties, system.row.Duties == null ? '-' : String(system.row.Duties), { align: 'right' });
    cell(TABLE.date, system.next);
    cell(TABLE.page, String(pageOf(index) + 1), { align: 'right', color: LINK });
    flow.page.line(LEFT, flow.y + height, RIGHT, flow.y + height);
    flow.page.link(LEFT, flow.y, INNER, height, { page: pageOf(index) });
    flow.y += height;
  }
  flow.again = () => LEFT;
  flow.y += 22;

  flow.need(104);
  flow.heading(signed ? 'Signed evidence CSV attached' : 'Unsigned evidence CSV attached');
  flow.write(signed
    ? `The file ${ATTACHMENT} inside this PDF holds every record with its decision log and an Ed25519 signature. Page ${verifyPage + 1} explains how to check it without Jira and without ActPath.`
    : `The file ${ATTACHMENT} inside this PDF holds every record with its decision log. This site has no signing key, so it has no signature. Page ${verifyPage + 1} explains how to check the logs.`,
  { color: SUBTLE });
  flow.y += 8;
  valueBox(flow, [{ label: DIGEST, value: digest }]);
}

/** Facts as tiles, three in a row, as in the panels. */
function facts(flow, items) {
  const gap = 9;
  const width = (INNER - 2 * gap) / 3;
  for (let at = 0; at < items.length; at += 3) {
    const row = items.slice(at, at + 3).map(([label, value]) => ({ label, lines: wrap(value, width - 22, 10.5, 'bold') }));
    const height = Math.max(...row.map(({ lines }) => lines.length)) * 14 + 30;
    flow.need(height);
    row.forEach(({ label, lines }, index) => {
      const x = LEFT + index * (width + gap);
      flow.page.box(x, flow.y, width, height, { stroke: LINE, radius: 6 });
      flow.page.text(x + 11, flow.y + 17, label, { size: 8.5, color: SUBTLE });
      lines.forEach((line, i) => flow.page.text(x + 11, flow.y + 33 + i * 14, line, { size: 10.5, font: 'bold' }));
    });
    flow.y += height + gap;
  }
}

/** The duties of a system in groups by the day they start, or their number per day when only that was saved. */
function dutyTable(flow, { dated = [], counts = [] }, day) {
  const days = [...new Set((dated.length ? dated : counts).map(({ date }) => date))].sort();
  if (!days.length) return;
  flow.heading('Duties by date');
  for (const date of days) {
    const duties = dated.filter((duty) => duty.date === date);
    const count = duties.length || (counts.find((entry) => entry.date === date)?.count ?? 0);
    flow.need(duties.length ? 52 : 24);
    flow.page.box(LEFT, flow.y, INNER, 22, { fill: date <= day ? AMBER.soft : PANEL });
    flow.page.text(LEFT + 10, flow.y + 14.5, `${date <= day ? 'In force since' : 'From'} ${formatDate(date)}`, { font: 'bold' });
    flow.page.text(RIGHT - 10, flow.y + 14, plural(count, 'duty', 'duties'), { size: 9, color: SUBTLE, align: 'right' });
    flow.y += 22;
    for (const { title, article } of duties) {
      // Results saved by earlier versions hold the article of each duty but not its name.
      const lines = wrap(title ?? '', INNER - 130, 10);
      const height = lines.length * 13 + 11;
      flow.need(height);
      lines.forEach((line, index) => flow.page.text(LEFT + 10, flow.y + 15 + index * 13, line));
      const drawn = title ? flow.page.text(RIGHT - 10, flow.y + 15, article ?? '', { size: 9.5, color: LINK, align: 'right' })
        : flow.page.text(LEFT + 10, flow.y + 15, article ?? '', { color: LINK });
      flow.page.link(drawn.left, flow.y + 4, drawn.width, 15, eurlexUrlFor(article));
      flow.page.line(LEFT, flow.y + height, RIGHT, flow.y + height);
      flow.y += height;
    }
    flow.y += 6;
  }
  flow.y += 12;
}

/** The cited provisions, one after the other, each a link to the official text. */
function sources(flow, articles) {
  if (!articles.length) return;
  flow.heading('Cited legal sources');
  let x = LEFT;
  for (const article of articles) {
    const width = widthOf(article, 10);
    if (x > LEFT && x + width > RIGHT) { x = LEFT; flow.y += 16; flow.need(16); }
    for (const line of wrap(article, INNER, 10)) {
      const drawn = flow.page.text(x, flow.y + 10, line, { color: LINK });
      flow.page.link(drawn.left, flow.y, drawn.width, 14, eurlexUrlFor(article));
      if (width > INNER) { flow.y += 14; flow.need(16); }
    }
    x += width > INNER ? 0 : width + 18;
  }
  flow.y += 32;
}

/** The pages of one system: the verdict, its facts, the duties and the fingerprints that tie it to the evidence file. */
function drawSystem(pdf, system, day) {
  const { row, colors } = system;
  const top = (page) => {
    mark(page, LEFT, 32, 18);
    page.text(LEFT + 25, 46, 'EU AI Act audit binder', { size: 9.5, color: SUBTLE });
    page.text(RIGHT, 46, `${system.place}  |  ${system.risk}`, { size: 9.5, color: SUBTLE, align: 'right' });
    page.line(LEFT, 60, RIGHT, 60);
    return 78;
  };
  const flow = createFlow(pdf, 78, top);
  top(flow.page);
  const checked = formatDate(row['Checked on']);
  flow.write(`${system.inJira ? `Jira work item ${system.id}` : system.place}${checked ? `, checked on ${checked}` : ''}`, { color: SUBTLE });
  flow.y += 2;
  flow.write(system.name, { size: 21, font: 'bold', lead: 26, maxLines: 4 });
  flow.y += 4;
  if (row.Link) flow.write(`Open in ${row.Source}`, { color: LINK, link: row.Link });
  if (system.dossier) flow.write('Open the recorded Confluence dossier', { color: LINK, link: system.dossier });
  flow.y += 12;

  const text = [[system.verdict, 'bold'], [system.meaning, 'regular']].filter(([value]) => value)
    .flatMap(([value, font]) => wrap(value, INNER - 36, 10.5, font).map((line) => ({ line, font })));
  const height = 44 + text.length * 15 + 8;
  flow.need(height);
  flow.page.box(LEFT, flow.y, INNER, height, { fill: colors.soft, radius: 6 });
  flow.page.box(LEFT, flow.y, 6, height, { fill: colors.solid });
  flow.page.text(LEFT + 20, flow.y + 31, system.risk, { size: 21, font: 'bold' });
  text.forEach(({ line, font }, index) => flow.page.text(LEFT + 20, flow.y + 53 + index * 15, line, { size: 10.5, font }));
  flow.y += height + 12;
  if (system.edited) {
    const again = row['Re-check of the new text'];
    notice(flow, `The text was edited after this result was saved.${again ? ` An automatic check of the new text gave: ${riskStyle(again).short}.` : ''} The saved result stays the record until someone saves again.`, AMBER);
    flow.y += 12;
  }

  const role = String(row.Role ?? '').replaceAll('_', ' ');
  facts(flow, [
    ['Role', role ? role[0].toUpperCase() + role.slice(1) : 'Not recorded'],
    ['Duties', row.Duties == null ? 'Not recorded' : String(row.Duties)],
    ['Next duties start', system.next],
    ...(row['Annex III points'] ? [['Annex III points', String(row['Annex III points']).replaceAll(',', ', ')]] : []),
    ['Human review', reviewText(row)],
    ['Compliance plan', system.plan],
  ]);
  flow.y += 9;
  dutyTable(flow, system.duties, day);
  sources(flow, Array.isArray(row.Articles) ? row.Articles : row.Articles ? [row.Articles] : []);
  flow.heading('Fingerprints');
  const entries = Number(row['Decision log entries']) || 0;
  valueBox(flow, [
    { label: 'Text that was checked (SHA-256)', value: row['Text fingerprint (SHA-256)'] || 'Not recorded' },
    { label: entries ? `Decision log: ${row['Decision log check']}, ${plural(entries, 'entry', 'entries')}. Its last entry (SHA-256)` : 'Decision log', value: row['Latest log hash'] || 'No entries' },
  ]);
}

const steps = (signed) => [
  ['Take the evidence file out of this PDF', `Open the attachments of this PDF and save ${ATTACHMENT}. Acrobat Reader and Firefox show them.`],
  ['Open the ActPath verifier', 'Save verify.html from the ActPath repository and open it in a browser. It holds the public key, works without a connection and sends nothing.'],
  ['Choose the file and read the result', signed
    ? 'The verifier checks the signature and calculates every decision log again. Any change to a record or a log shows up.'
    : 'The verifier calculates every decision log again, so a change to a log shows up. Without a signature, a change to another field does not.'],
  ['Compare a system with its page', 'The last entry of each decision log in the file is the one printed under Fingerprints in this binder.'],
];

function drawVerify(pdf, { signed, digest }) {
  const flow = createFlow(pdf, 78, () => 60);
  const { page } = flow;
  mark(page, LEFT, 32, 18);
  page.text(LEFT + 25, 46, 'EU AI Act audit binder', { size: 9.5, color: SUBTLE });
  page.line(LEFT, 60, RIGHT, 60);
  flow.write('How to verify', { size: 24, font: 'bold', lead: 32 });
  flow.write('Anyone can check this evidence without access to Jira, Confluence or ActPath.', { size: 11.5, color: SUBTLE });
  flow.y += 20;
  for (const [index, [title, text]] of steps(signed).entries()) {
    flow.page.box(LEFT, flow.y, 26, 26, { fill: NAVY, radius: 13 });
    flow.page.text(LEFT + 13, flow.y + 17.5, String(index + 1), { size: 12, font: 'bold', color: WHITE, align: 'center' });
    flow.y += 3;
    flow.write(title, { x: LEFT + 40, width: INNER - 40, size: 12.5, font: 'bold' });
    flow.write(text, { x: LEFT + 40, width: INNER - 40, color: SUBTLE });
    if (index === 1) flow.write('Open the offline verifier on GitHub', { x: LEFT + 40, color: LINK, link: VERIFY_URL });
    flow.y += 18;
  }
  flow.heading('What the signature covers');
  flow.write(signed
    ? 'The Ed25519 signature covers the attached CSV, byte for byte. It does not cover the layout of this PDF, so use the attachment as the evidence.'
    : 'This binder was made without a signing key. The decision logs can still be checked, but nothing proves who made the file.');
  flow.y += 10;
  valueBox(flow, [{ label: DIGEST, value: digest }]);
  flow.y += 24;
  flow.heading('What this binder is');
  flow.write('A record of what ActPath checked and what people decided. A verdict rests on the description at the time of the check. Legal information, not legal advice.');
}

/**
 * Build the PDF and the signature from the same evidence rows as the CSV export. `duties` has, per work item or page,
 * the saved duties: `dated` ({ title, article, date }) and `counts` ({ date, count }).
 * @param {any[][]} rows @param {{ key: any, issuedOn: string, siteUrl?: string, plans?: Map<string, string>, duties?: Map<string, { dated?: any[], counts?: any[] }>, missingSources?: string[] }} options
 */
export function buildAuditBinder(rows, { key, issuedOn, siteUrl = '', plans = new Map(), duties = new Map(), missingSources = [] }) {
  const csv = toCsv(rows);
  const digest = createHash('sha256').update(csv, 'utf8').digest('hex');
  const systems = rows.map((row) => readSystem(Object.fromEntries(COLUMNS.map((column, index) => [column, row[index]])), { siteUrl, plans, duties, day: issuedOn }))
    .sort((a, b) => riskRank(a.label) - riskRank(b.label));
  const signed = Boolean(key);
  const site = siteUrl.replace(/^https:\/\//, '');
  const about = { title: 'EU AI Act audit binder', subject: [site, issuedOn].filter(Boolean).join(', '), day: issuedOn };

  // The front pages name the page of each system, so everything after them is counted first.
  const count = (draw) => { const draft = createPdf(about); draw(draft); return draft.pages.length; };
  const cover = { systems, site, day: issuedOn, signed, digest, missingSources };
  let next = count((draft) => drawCover(draft, { ...cover, pageOf: () => 0, verifyPage: 0 }));
  const starts = systems.map((system) => { const start = next; next += count((draft) => drawSystem(draft, system, issuedOn)); return start; });

  const pdf = createPdf(about);
  drawCover(pdf, { ...cover, pageOf: (index) => starts[index], verifyPage: next });
  for (const system of systems) drawSystem(pdf, system, issuedOn);
  drawVerify(pdf, { signed, digest });
  pdf.bookmark('Overview', 0);
  systems.forEach((system, index) => pdf.bookmark(`${system.risk}: ${system.name}`, starts[index]));
  pdf.bookmark('How to verify', next);
  for (const [index, page] of pdf.pages.entries()) {
    const y = PAGE.height - 30;
    page.line(LEFT, y - 14, RIGHT, y - 14);
    page.text(LEFT, y, `ActPath audit binder, ${formatDate(issuedOn)}. Legal information, not legal advice.`, { size: 8.5, color: SUBTLE });
    page.text(RIGHT, y, `Page ${index + 1} of ${pdf.pages.length}`, { size: 8.5, color: SUBTLE, align: 'right' });
  }
  return { digest, pdf: pdf.save({
    name: ATTACHMENT, description: 'Verifiable ActPath evidence',
    text: `${csv}${key ? signExport(csv, key) : UNSIGNED_TRAILER}\r\n`,
  }) };
}
