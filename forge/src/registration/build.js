import { dossierFingerprint, esc } from '../dossier/build.js';
import { ANNEX_VIII, ARTICLE_49_SECURE } from './annex-viii.js';
import { registrationDuties } from './eligibility.js';

export const REGISTRATION_PREFIX = 'AI Act registration: ';

// Use only values explicitly supplied as facts on the source design page.
const FIELDS = {
  A: {
    1: ['Provider name', 'Provider address', 'Provider contact details'],
    2: ['Submitter name', 'Submitter address', 'Submitter contact details'],
    3: ['Authorised representative name', 'Authorised representative address', 'Authorised representative contact details'],
    4: ['Trade name', 'System reference'],
    5: ['Intended purpose', 'Supported functions'],
    6: ['System inputs', 'Operating logic'],
    7: ['Market status'],
    10: ['Member States'],
    13: ['Additional information URL'],
  },
  C: {
    1: ['Deployer name', 'Deployer address', 'Deployer contact details'],
    2: ['Submitter name', 'Submitter address', 'Submitter contact details'],
    3: ['EU database entry URL'],
    4: ['FRIA findings summary'],
    5: ['DPIA summary'],
  },
};
const SECURE_POINTS = { A: new Set(['1', '2', '3', '4', '5', '7', '10']), C: new Set(['1', '2', '3']) };

function statedFacts(body) {
  const facts = new Map();
  for (const line of String(body ?? '').split('\n')) {
    const match = /^\s*([^:]+):\s*(\S.*)$/.exec(line);
    if (match) facts.set(match[1].trim().toLowerCase(), match[2].trim());
  }
  return facts;
}

export function buildRegistration({ page, request, result }) {
  const duties = registrationDuties(result);
  if (!duties.length) throw new Error('An applicable Article 49 duty is required for a registration draft.');
  const facts = statedFacts(page.body);
  const checkSecureSection = (result.system?.annex_iii_points ?? [])
    .some(({ point_code: code }) => /^(?:1|6|7)(?:\b|\()/.test(code));
  const title = REGISTRATION_PREFIX + String(page.title || 'Page ' + page.id).slice(0, 200);
  const fingerprint = dossierFingerprint({ pageText: page.text, request, result });
  const sections = duties.map(({ section, appliesFrom }) => {
    const law = ANNEX_VIII[section];
    const entries = law.points.map(({ point, text, url }) => {
      const fields = FIELDS[section][point] ?? [];
      const needsScopeReview = checkSecureSection && !SECURE_POINTS[section].has(point);
      const known = (needsScopeReview ? [] : fields).flatMap((label) => {
        const value = facts.get(label.toLowerCase());
        return value ? [`<p><strong>${esc(label)}</strong> ${esc(value)}</p>`] : [];
      });
      if (needsScopeReview) known.push('<p><strong>To complete</strong> Confirm whether Article 49(4) allows this field.</p>');
      else if (!fields.length || known.length < fields.length) known.push('<p><strong>To complete</strong></p>');
      return `<h3><a href="${esc(url)}">Annex VIII Section ${section}, point ${esc(point)}</a></h3>`
        + `<blockquote><p>${esc(text)}</p></blockquote>` + known.join('');
    });
    return [
      `<h2>Annex VIII Section ${section}</h2>`,
      `<p><a href="${esc(law.url)}">${esc(law.article)} on EUR-Lex</a></p>`,
      `<blockquote><p>${esc(law.timing)}</p></blockquote>`,
      `<p>Registration duty applies from ${appliesFrom ? esc(appliesFrom) : 'To complete'}.</p>`,
      ...entries,
    ].join('');
  });
  const storage = [
    '<ac:structured-macro ac:name="info"><ac:rich-text-body><p><strong>EU database registration draft for human review.</strong> Legal information, not legal advice.</p></ac:rich-text-body></ac:structured-macro>',
    `<p>Draft for <a href="/wiki/pages/viewpage.action?pageId=${esc(page.id)}">${esc(page.title || page.id)}</a>.</p>`,
    ...(checkSecureSection ? [
      `<p>Confirm whether the secure section applies. <a href="${esc(ARTICLE_49_SECURE.url)}">Article 49(4) on EUR-Lex</a></p>`,
      `<blockquote><p>${esc(ARTICLE_49_SECURE.text)}</p></blockquote>`,
    ] : []),
    ...sections,
    `<p>Source fingerprint <code>${fingerprint}</code></p>`,
  ].join('');
  return { title, storage, fingerprint };
}
