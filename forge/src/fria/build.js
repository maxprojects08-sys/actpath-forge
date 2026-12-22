import { dossierFingerprint, esc } from '../dossier/build.js';
import { ARTICLE_27 } from './article-27.js';
import { article27Duty, resultHasFria } from './eligibility.js';

export const FRIA_PREFIX = 'AI Act FRIA: ';

const fields = {
  '1(a)': 'Describe the deployer’s processes and how the system will be used in them.',
  '1(b)': 'Record the planned period and frequency of use.',
  '1(c)': 'Confirm the categories of people and groups likely to be affected.',
  '1(d)': 'Identify specific harms using the provider’s Article 13 information.',
  '1(e)': 'Describe how the team will implement oversight under the instructions for use.',
  '1(f)': 'Record the response measures, governance and complaint mechanisms.',
};

function statedFact(text, label) {
  return String(text ?? '').split('\n').map((line) => line.trim())
    .find((line) => label.test(line))?.replace(label, '').trim();
}

export function buildFria({ page, request, result }) {
  if (!resultHasFria(result)) throw new Error('An Article 27 duty is required for a FRIA draft.');
  const duty = article27Duty(result);
  const fingerprint = dossierFingerprint({ pageText: page.text, request, result });
  const title = FRIA_PREFIX + String(page.title || 'Page ' + page.id).slice(0, 200);
  const points = result.system.annex_iii_points.map(({ point_code, title }) => [point_code, title].filter(Boolean).join(' '));
  const purpose = statedFact(page.body, /^intended purpose\s*:\s*/i);
  const persons = statedFact(page.body, /^affected (?:persons|people|groups)\s*:\s*/i);
  const oversight = (result.duties ?? []).filter(({ article }) => /^(Article 14\b|Article 26\(2\))/.test(article))
    .map(({ article, title }) => [article, title].filter(Boolean).join(' · '));
  const facts = {
    '1(a)': [
      ['Annex III use', points.join(', ')],
      [purpose ? 'Stated intended purpose' : 'Source description', purpose || page.body],
    ],
    '1(c)': [['Affected persons or groups named on the source page', persons]],
    '1(e)': [['Oversight duties in the saved check', oversight.join(', ')]],
  };
  const sections = ARTICLE_27.filter(({ point }) => point in fields).map(({ point, text, url }) => {
    const known = (facts[point] ?? []).filter(([, value]) => value)
      .map(([label, value]) => '<p><strong>' + esc(label) + ':</strong> ' + esc(value) + '</p>').join('');
    return '<h2>' + esc(text) + '</h2><p><a href="' + esc(url) + '">Article 27' + point.replace('1', '(1)') + ' on EUR-Lex</a></p>'
      + known + '<p><strong>To complete:</strong> ' + esc(fields[point]) + '</p>';
  });
  const also = ARTICLE_27.filter(({ point }) => !(point in fields)).map(({ point, text, url }) =>
    '<li><a href="' + esc(url) + '">Article 27(' + point + ')</a><blockquote><p>' + esc(text) + '</p></blockquote></li>');
  const date = duty?.applies_from;
  const asOf = result.provenance?.as_of;
  const storage = [
    '<ac:structured-macro ac:name="info"><ac:rich-text-body><p><strong>Fundamental rights impact assessment (Article 27): draft for human review.</strong> Legal information, not legal advice.</p></ac:rich-text-body></ac:structured-macro>',
    '<p>Draft for <a href="/wiki/pages/viewpage.action?pageId=' + esc(page.id) + '">' + esc(page.title || page.id) + '</a>.</p>',
    ...sections,
    '<h2>Also in Article 27</h2><ul>' + also.join('') + '</ul>',
    '<p>Article 27 duty applies from: ' + (date ? esc(date) : 'To complete. The engine did not return a date.')
      + (asOf ? ' (rules evaluated as of ' + esc(asOf) + ')' : '') + '</p>',
    '<h2>Fingerprint</h2><p>SHA-256 of the source description, answers, verdict and law version: <code>' + fingerprint + '</code></p>',
  ].join('');
  return { title, storage, fingerprint };
}
