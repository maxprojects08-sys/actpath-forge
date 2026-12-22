import { dutyCrosswalk } from '../legal/crosswalk.js';
// System dossier: a draft of the technical documentation that Annex IV of the EU AI Act asks for (Article 11(1)),
// as a Confluence page. It holds only what ActPath knows: the page the system is described on, the classification
// result, its duties and dates, and the law version. Every Annex IV point is quoted word for word from the legal
// graph; points ActPath cannot know are marked "To complete", never filled with guesses.
import { createHash } from 'node:crypto';
import { ANNEX_IV } from './annex-iv.js';
import { isSectionBProduct } from '../legal/section-b.js';

/** Every dossier page title starts with this, so the panel can tell a dossier from a design page. */
export const DOSSIER_PREFIX = 'AI Act dossier: ';

export const DOSSIER_DISCLAIMER = 'Legal information, not legal advice. This is a starting draft: the team that builds the system completes it and stays responsible for it.';

const ROLE_TEXT = { provider: 'Provider (builds the system or has it built)', deployer: 'Deployer (uses the system)' };

/** Escape text for Confluence storage format (XHTML). */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const status = (title, colour) => `<ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${colour}</ac:parameter><ac:parameter ac:name="title">${esc(title)}</ac:parameter></ac:structured-macro>`;
const panel = (kind, html) => `<ac:structured-macro ac:name="${kind}"><ac:rich-text-body>${html}</ac:rich-text-body></ac:structured-macro>`;
const link = (href, text) => href ? `<a href="${esc(href)}">${esc(text)}</a>` : esc(text);

/** Articles named in a piece of legal text, e.g. "Article 9", "Article 13(3)" → ["9", "13"]. */
export function articlesIn(text) {
  return [...new Set([...String(text ?? '').matchAll(/Article\s+(\d+)/g)].map((m) => m[1]))];
}

const articleNumber = (article) => /Article\s+(\d+)/.exec(String(article ?? ''))?.[1] ?? null;

/**
 * The SHA-256 fingerprint of the facts and the law version behind a dossier: the same page text, answers and
 * graph give the same fingerprint, so anyone can tell whether a draft still matches the current result.
 */
export function dossierFingerprint({ pageText, request, result }) {
  const canonical = JSON.stringify({
    pageText: String(pageText ?? '').replace(/\s+/g, ' ').trim(),
    role: request?.role ?? null,
    annexIiiPoints: [...(request?.annex_iii_points ?? [])].sort(),
    answers: Object.fromEntries(Object.entries(request?.answers ?? {}).sort(([a], [b]) => a.localeCompare(b))),
    verdict: result?.verdict?.label ?? null,
    dutyIds: [...(result?.duty_ids ?? (result?.duties ?? []).map((d) => d.id))].map(String).sort(),
    graphVersion: result?.provenance?.graph_version ?? null,
    storeSha256: result?.provenance?.store_sha256 ?? null,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

/** Section headings for points 1 and 2, whose text lists the sub-points: keep only the lead-in. */
function leadIn(text) {
  const cut = String(text).split(/:\s*\(a\)/)[0];
  return cut.length < String(text).length ? `${cut}:` : text;
}

/**
 * Build the dossier page. Pure, for tests.
 * @param {{ page: { id: string, title: string, body?: string, text?: string }, request: any, result: any, today?: string, pageUrl?: string | null }} input
 * @returns {{ title: string, storage: string, fingerprint: string, points: number, prefilled: number, related: number, toComplete: number, required: boolean }}
 */
export function buildDossier({ page, request, result, today = new Date().toISOString().slice(0, 10), pageUrl = null }) {
  if (result?.status !== 'classified') throw new Error('A dossier needs a classified result.');
  const verdict = result.verdict ?? {};
  const role = result.system?.role ?? request?.role ?? null;
  // Article 2(2): for a product of Annex I, Section B, Article 11 does not apply directly.
  const sectionB = isSectionBProduct(verdict.plain_label);
  const required = verdict.label === 'HIGH-RISK' && role === 'provider' && !sectionB;
  const duties = result.duties ?? [];
  const fingerprint = dossierFingerprint({ pageText: page.text ?? page.body, request, result });
  const title = `${DOSSIER_PREFIX}${String(page.title || `Page ${page.id}`).slice(0, 200)}`;
  const points = (result.system?.annex_iii_points ?? []).map((p) => `${p.point_code}${p.title ? ` ${p.title}` : ''}`);

  // What ActPath knows for a point: only facts from the result or the source page, never invented content.
  const known = {
    '1(a)': [
      `Intended purpose, as described on the source page: ${page.title ? `“${page.title}”` : 'the linked page'}.`,
      points.length ? `Annex III use: ${points.join('; ')}.` : null,
      'Provider name and version: not on the source page.',
    ].filter(Boolean),
  };

  const out = [];
  out.push(panel('info', `<p><strong>Annex IV technical documentation (Draft for human review, not legal advice)</strong> for ${link(pageUrl, page.title || `page ${page.id}`)}, generated by ActPath on ${esc(today)}.</p><p>${esc(DOSSIER_DISCLAIMER)}</p>`));
  out.push(required
    ? panel('note', `<p>Result: <strong>${esc(verdict.label)}</strong>, role provider. Article 11(1) requires this technical documentation to be drawn up before the system is placed on the market or put into service, and kept up to date.</p>`)
    : sectionB
      ? panel('note', `<p>Result: <strong>${esc(verdict.label)}</strong>, a product regulated through Section B of Annex I. Article 2(2) leaves Article 11(1) out for these products, so the AI Act does not require this page. The product's own law says which technical documentation it needs; keep this page as the system's record.</p>`)
      : panel('note', `<p>Result: <strong>${esc(verdict.label ?? 'no verdict')}</strong>${role ? `, role ${esc(role)}` : ''}. Annex IV documentation is required for high-risk AI systems by their provider (Article 11(1)). For this result it is not required; keep this page as the system's record.</p>`));

  out.push('<h2>Classification</h2><table><tbody>');
  const row = (k, v) => out.push(`<tr><th>${esc(k)}</th><td>${v}</td></tr>`);
  row('AI system', link(pageUrl, page.title || `Page ${page.id}`));
  row('Role', esc(ROLE_TEXT[role] ?? 'Not confirmed'));
  row('Annex III use', esc(points.join('; ') || 'None found'));
  row('Result', `<strong>${esc(verdict.label ?? '')}</strong>${verdict.plain_label ? ` · ${esc(verdict.plain_label)}` : ''}`);
  if (verdict.why) row('Why', esc(verdict.why));
  if (verdict.legal_basis?.length) row('Legal basis', esc(verdict.legal_basis.slice(0, 5).join('; ')));
  if (result.next_deadline?.date) row('Next duties start', esc(`${result.next_deadline.date} (${result.next_deadline.duty_count ?? ''} duties)`));
  row('Law version', esc(`ActPath legal graph ${result.provenance?.graph_version ?? 'unknown'}${result.provenance?.as_of ? `, evaluated as of ${result.provenance.as_of}` : ''}`));
  out.push('</tbody></table>');

  const route = result.product_route;
  if (route) {
    // Article 6(1) results: the Annex I product law and its conformity route, quoted from the legal graph.
    out.push(`<h2>${esc(`Product route (Annex I, Section ${route.section})`)}</h2>`);
    const quote = (part) => part ? `<p><strong>${esc(part.article)}</strong>${part.summary ? `: ${esc(part.summary)}` : ''}</p><blockquote><p>${esc(part.quote)} ${link(part.eurlex_url, 'EUR-Lex')}</p></blockquote>` : '';
    if (route.act) out.push(`<p><strong>Product law</strong>: ${link(route.act.eurlex_url, `Annex I, Section ${route.act.section}, point ${route.act.point}`)}: ${esc(route.act.title)}</p>`);
    for (const candidate of route.candidates ?? []) out.push(`<p>${esc(`May apply: Annex I, point ${candidate.point}: ${candidate.title}`)}</p>`);
    if (route.note) out.push(`<p><em>${esc(route.note)}</em></p>`);
    if (route.application_date?.date) out.push(`<p><strong>Applies from</strong>: ${esc(`${route.application_date.date} (${route.application_date.article})`)}</p>`);
    out.push(route.section === 'B' ? quote(route.scope) : `${quote(route.conformity)}${quote(route.documentation)}`);
  }

  let prefilled = 0;
  let related = 0;
  let toComplete = 0;
  out.push('<h2>Annex IV, point by point</h2>');
  out.push('<p>Each point is quoted from the official text. ActPath fills in only what it knows and links the duties from your result that the point refers to. Everything else is marked To complete.</p>');
  for (const point of ANNEX_IV) {
    const isHeading = point.point === '1' || point.point === '2';
    if (isHeading) {
      out.push(`<h3>${esc(`Point ${point.point}`)}</h3><blockquote><p>${esc(leadIn(point.text))} ${link(point.url, 'EUR-Lex')}</p></blockquote>`);
      continue;
    }
    const facts = known[point.point] ?? [];
    const cited = articlesIn(point.text);
    const linked = duties.filter((d) => cited.includes(articleNumber(d.article)));
    const state = facts.length ? ['Partly pre-filled', 'Yellow'] : linked.length ? ['Duties linked', 'Blue'] : ['To complete', 'Red'];
    if (facts.length) prefilled += 1; else if (linked.length) related += 1; else toComplete += 1;
    out.push(`<h3>${esc(`Point ${point.point}`)} ${status(state[0], state[1])}</h3>`);
    out.push(`<blockquote><p>${esc(point.text)} ${link(point.url, 'EUR-Lex')}</p></blockquote>`);
    if (facts.length) out.push(`<p><strong>What ActPath knows</strong></p><ul>${facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`);
    if (linked.length) {
      out.push(`<p><strong>Duties from your result that this point refers to</strong></p><ul>${linked.map((d) => `<li>${link(d.eurlex_url, d.article)}: ${esc(d.title)}${d.applies_from ? ` (applies from ${esc(d.applies_from)})` : ''}</li>`).join('')}</ul>`);
    }
    out.push(`<p><em>${esc(facts.length ? 'Check the above and complete the rest.' : 'To complete by the team: describe this for your system.')}</em></p>`);
  }

  out.push('<h2>Duties for this result</h2>');
  if (duties.length) {
    out.push('<table><tbody><tr><th>Duty</th><th>Article</th><th>Applies from</th><th>Related references to review</th></tr>');
    for (const d of duties) {
      const references = dutyCrosswalk(d.id).map((tag) => link(tag.source, `${tag.label} · ${tag.title}`));
      out.push(`<tr><td>${esc(d.title)}</td><td>${link(d.eurlex_url, d.article)}</td><td>${esc(d.applies_from ?? 'Not set')}${d.in_force ? ' (in force)' : ''}</td><td>${references.join('<br/>')}</td></tr>`);
    }
    out.push('</tbody></table>');
    if ((result.duty_count ?? duties.length) > duties.length) out.push(`<p>${esc(`And ${result.duty_count - duties.length} more: open the EU AI Act check on the source page for the full list.`)}</p>`);
  } else out.push('<p>No duties for this result.</p>');

  out.push('<h2>Fingerprint</h2>');
  out.push(`<p>SHA-256 of the source page text, the confirmed answers, the result and the law version: <code>${esc(fingerprint)}</code></p>`);
  out.push(`<p>${esc(`Generate the dossier again after a change: if the fingerprint differs, the description, the answers or the law changed since this draft. Coverage: ${prefilled} point pre-filled, ${related} with linked duties, ${toComplete} to complete, of ${prefilled + related + toComplete}.`)}</p>`);
  out.push(`<p><em>${esc(DOSSIER_DISCLAIMER)}</em></p>`);

  return { title, storage: out.join(''), fingerprint, points: prefilled + related + toComplete, prefilled, related, toComplete, required };
}
