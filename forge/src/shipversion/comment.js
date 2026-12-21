// The Jira comment behind "Add this version to the work item", as ADF.
// It never repeats the sentences that go: Teamwork Graph hands the comments of a work item to the next check, and
// the old words would bring the old verdict back. For the same reason it gives the articles, not their wording.
import { verdictLine } from '../frontend/features/lines.js';
import { eurlexUrlFor, plural } from '../frontend/components/model.js';

/** A longer description is not copied whole into the comment: only the new sentence is. */
const WHOLE_TEXT = 1500;
const MAX_DUTIES = 10;

const text = (value, ...marks) => ({ type: 'text', text: String(value), ...(marks.length ? { marks } : {}) });
const strong = { type: 'strong' };
const paragraph = (...content) => ({ type: 'paragraph', content });
const article = (name, url = eurlexUrlFor(name)) => (url ? text(name, { type: 'link', attrs: { href: url } }) : text(name));
const verdict = (result) => `${verdictLine(result)?.short}, ${plural(result.duty_count ?? 0, 'duty', 'duties')}`;

/**
 * @param {{ before: any, main: string, version: any, hasTitle?: boolean }} input `main` is the provision that decided the
 *   verdict before; `version` one entry of `findVersions().versions`; `hasTitle` when its text starts with the summary.
 */
export function versionCommentAdf({ before, main, version, hasTitle = true }) {
  const lines = version.text.split(/\n+/).filter((line) => line.trim());
  const added = version.parts.filter(({ kind }) => kind === 'added').map((part) => part.text);
  const whole = version.text.length <= WHOLE_TEXT;
  const removed = version.parts.filter(({ kind }) => kind === 'removed').length;
  const duties = version.result.duties ?? [];
  const more = (version.result.duty_count ?? duties.length) - Math.min(duties.length, MAX_DUTIES);
  return {
    type: 'doc', version: 1, content: [
      paragraph(text('EU AI Act check (ActPath): ', strong), text(`a version you can ship. ${version.title}.`)),
      paragraph(text(whole ? 'New wording' : 'New sentence', strong)),
      { type: 'blockquote', content: (whole ? lines : added).map((line, index) => paragraph(text(line, ...(whole && hasTitle && index === 0 ? [strong] : [])))) },
      ...(whole ? [] : [paragraph(text(`It replaces the ${plural(removed, 'sentence')} about the old design. The rest of the description stays as it is.`))]),
      paragraph(text('Before: ', strong), text(`${verdict(before)} (`), article(main), text(')')),
      paragraph(text('After: ', strong), text(`${verdict(version.result)}${version.task ? ' (' : ''}`), ...(version.task ? [article('Article 6(3)'), text(')')] : [])),
      ...(version.givesUp ? [paragraph(text('Trade-off: ', strong), text(version.givesUp))] : []),
      ...(duties.length ? [
        paragraph(text('What is left to do', strong)),
        { type: 'bulletList', content: duties.slice(0, MAX_DUTIES).map((duty) => ({ type: 'listItem', content: [paragraph(text(`${duty.title} `), article(duty.article, duty.eurlex_url ?? undefined))] })) },
        ...(more > 0 ? [paragraph(text(`and ${plural(more, 'more duty', 'more duties')}.`))] : []),
      ] : []),
      paragraph(text('This is a proposal. The saved result stays as it is until the description is changed and checked again. Legal information, not legal advice.', { type: 'em' })),
    ],
  };
}
