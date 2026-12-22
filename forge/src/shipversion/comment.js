// The Jira comment behind "Add this version to the work item", as ADF.
// Teamwork Graph hands the comments of a work item to the next check, where every word counts like the description's.
// So the comment holds the new wording, the verdicts and links to the articles, and nothing that would bring the old
// verdict back: not the sentences that go, not what the rule is about, not the titles of the duties ("Help your staff
// understand the AI they use" alone reads as a use at work). The live test of the library checks this on the engine.
import { verdictLine } from '../frontend/features/lines.js';
import { eurlexUrlFor, plural } from '../frontend/components/model.js';

/** A longer description is not copied whole into the comment: only the new sentence is. */
const WHOLE_TEXT = 1500;

const text = (value, ...marks) => ({ type: 'text', text: String(value), ...(marks.length ? { marks } : {}) });
const strong = { type: 'strong' };
const paragraph = (...content) => ({ type: 'paragraph', content });
const article = (name, url = eurlexUrlFor(name)) => (url ? text(name, { type: 'link', attrs: { href: url } }) : text(name));
const verdict = (result) => `${verdictLine(result)?.short}, ${plural(result.duty_count ?? 0, 'duty', 'duties')}`;

/** "(Article 4(1), Article 50(3))", each a link to EUR-Lex. */
const articles = (items) => (items.length ? [text(' ('), ...items.flatMap(({ name, url }, index) => [...(index ? [text(', ')] : []), article(name, url)]), text(')')] : []);

/**
 * @param {{ before: any, main: string, version: any, linked?: any }} input `main` is the provision that decided the verdict
 *   before, `version` one entry of `findVersions().versions`, `linked` what linked work does to it (`findVersions().linked`).
 */
export function versionCommentAdf({ before, main, version, linked }) {
  const whole = version.text.length <= WHOLE_TEXT;
  const shown = whole ? version.text.split(/\n+/).filter((line) => line.trim()) : version.parts.filter(({ kind }) => kind === 'added').map((part) => part.text);
  const removed = version.parts.filter(({ kind }) => kind === 'removed').length;
  const left = new Map((version.result.duties ?? []).map((duty) => [duty.article, { name: duty.article, url: duty.eurlex_url ?? undefined }]));
  return {
    type: 'doc', version: 1, content: [
      paragraph(text('EU AI Act check (ActPath): ', strong), text(`a version you can ship. ${whole ? 'New wording:' : 'New sentences:'}`)),
      { type: 'blockquote', content: shown.map((line) => paragraph(text(line, ...(line === version.summary ? [strong] : [])))) },
      ...(whole ? [] : [paragraph(text(removed ? `They replace ${plural(removed, 'sentence')}. The rest of the text stays as it is.` : 'The rest of the text stays as it is.'))]),
      paragraph(text('Before: ', strong), text(verdict(before)), ...articles([{ name: main }])),
      paragraph(text('After: ', strong), text(verdict(version.result)), ...articles([...(version.task ? [{ name: 'Article 6(3)' }] : []), ...left.values()])),
      // Not which words: they would bring the old verdict back with this comment too.
      ...(linked?.status === 'conflict' ? [paragraph(text('Linked work or another comment still describes the old design. Edit that text too.', strong))] : []),
      paragraph(text('This is a proposal. The saved result stays as it is until the text is changed and checked again. Legal information, not legal advice.', { type: 'em' })),
    ],
  };
}
