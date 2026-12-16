import { createHash } from 'node:crypto';
import { COLUMNS, toCsv } from '../evidence.js';
import { eurlexUrlFor } from '../frontend/components/model.js';
import { signExport, UNSIGNED_TRAILER } from '../signing.js';
import { renderBinderPdf } from './pdf.js';

export const VERIFY_URL = 'https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/verify/verify.html';
const valueOr = (value, fallback = 'Not recorded') => Array.isArray(value) ? (value.join(', ') || fallback) : value || fallback;

const entry = (text, options) => ({ text, ...options });
const heading = (text, size = 17) => entry(text, { size, bold: true, gap: 12 });
const detail = (label, value, fallback) => entry(`${label}: ${valueOr(value, fallback)}`);
const DRAFT_PAGE = /(?:^|, )page (\d+)$/;

function dossierUrl(row, siteUrl) {
  if (row.Source !== 'Confluence' || row['Decision log check'] === 'Log altered') return null;
  const serializedLog = row['Decision log (JSON)'];
  if (!serializedLog) return null;
  const events = JSON.parse(serializedLog).entries;
  const event = events.findLast(({ action }) => action === 'dossier');
  const pageId = DRAFT_PAGE.exec(event?.note ?? '')?.[1];
  return pageId ? `${siteUrl}/wiki/pages/viewpage.action?pageId=${pageId}` : null;
}

function systemSection(row, plan, siteUrl, datedDuties) {
  const source = row.Source;
  const dossier = dossierUrl(row, siteUrl);
  const sideData = row['Next duties start'] || (row.Duties === 0 ? 'None recorded' : 'No upcoming date recorded');
  const lines = [
    heading(`${source}  |  ${row['Key or page id']}`),
    heading(valueOr(row.Name, 'Saved AI Act result'), 14),
    ...(row.Link ? [entry('Open the source in ' + source, { href: row.Link, gap: 14 })] : []),
    detail('Risk', row['Risk level']),
    detail('Verdict', row.Verdict),
    detail('Role', row.Role),
    detail('Annex III points', row['Annex III points']),
    detail('Duties', row.Duties == null ? null : String(row.Duties)),
    detail('Next duties start', sideData),
    ...(Array.isArray(row.Articles) && row.Articles.length
      ? [entry('Cited legal sources'), ...row.Articles.map((article) => entry(article, { href: eurlexUrlFor(article) }))]
      : [detail('Cited legal sources', row.Articles)]),
    ...(datedDuties?.length ? [entry('Dated duties from the saved check'), ...datedDuties.map(({ title, article, date }) =>
      entry([title, article, date].filter(Boolean).join(' | '), { href: eurlexUrlFor(article) }))] : []),
    detail('Checked on', row['Checked on']),
    detail('Edited since saved', row['Edited since saved']),
    ...(row['Re-check of the new text'] ? [detail('Re-check of the new text', row['Re-check of the new text'])] : []),
    detail('Human review', row['Human review']),
    ...(row['Reviewed on'] ? [detail('Reviewed on', row['Reviewed on'])] : []),
    ...(row['Independent reviewer'] ? [detail('Independent reviewer', row['Independent reviewer'])] : []),
    detail('Compliance plan', plan, source === 'Confluence' ? 'Tracked in Jira when available' : 'Status unavailable'),
    dossier ? entry('Open the recorded Confluence dossier', { href: dossier }) : detail('Confluence dossier', null),
    detail('Text fingerprint (SHA-256)', row['Text fingerprint (SHA-256)']),
    detail('Decision log check', row['Decision log check']),
    detail('Decision log head (SHA-256)', row['Latest log hash']),
  ];
  return lines;
}

/** Build the PDF and signature from the same evidence rows as the existing CSV export. */
export function buildAuditBinder(rows, { key, issuedOn, siteUrl = '', plans = new Map(), datedDuties = new Map(), missingSources = [] }) {
  const csv = toCsv(rows);
  const attachment = csv + (key ? signExport(csv, key) : UNSIGNED_TRAILER) + '\r\n';
  const digest = createHash('sha256').update(csv, 'utf8').digest('hex');
  const data = rows.map((row) => Object.fromEntries(COLUMNS.map((column, index) => [column, row[index]])));
  const cover = [
    heading('EU AI Act audit binder', 25),
    entry('ActPath register evidence', { size: 15, bold: true, gap: 30 }),
    detail('Report date', issuedOn),
    detail('Included systems', String(rows.length)),
    detail('Ed25519 status', key ? 'Signed evidence CSV attached' : 'Unsigned evidence CSV attached'),
    detail('Evidence CSV SHA-256', digest),
    ...(missingSources.length ? [detail('Sources unavailable', missingSources)] : []),
    entry('Legal information, not legal advice.', { gap: 14 }),
  ];
  const verify = [
    heading('How to verify', 22),
    entry('1. Save actpath-evidence.csv from this PDF’s attachments. A PDF reader with attachment support can extract it.'),
    entry('2. Get the ActPath verifier and public key from the repository. Open verify.html in a browser and select the extracted CSV.'),
    entry('Open the ActPath offline verifier source', { href: VERIFY_URL, gap: 12 }),
    entry('3. Compare the decision-log head shown for each system with the CSV and review the verifier’s signature and log results.'),
    entry('The Ed25519 signature covers the attached CSV. Use the original attachment when validating the evidence.'),
    detail('Evidence CSV SHA-256', digest),
  ];
  const systems = data.map((row) => {
    const id = row['Key or page id'];
    return systemSection(row, plans.get(id), siteUrl, datedDuties.get(id));
  });
  return { pdf: renderBinderPdf([cover, ...systems, verify], attachment), digest };
}
