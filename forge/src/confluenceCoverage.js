import api, { route } from '@forge/api';
import { ActPathError } from './actpath.js';
import { classifiedPagesCql, json } from './confluenceSave.js';

export function coverageCql(rawSpace) {
  const space = String(rawSpace ?? '').trim();
  if (!space || space.length > 255 || /[\u0000-\u001f]/.test(space)) {
    throw new ActPathError('Enter a Confluence space key.', 400);
  }
  const escaped = space.replace(/[\\"]/g, '\\$&');
  const total = `type = page AND space = "${escaped}"`;
  const labels = /label IN (\([^)]*\))/.exec(classifiedPagesCql())[1];
  return { space, total, unchecked: `${total} AND label NOT IN ${labels} ORDER BY lastmodified DESC` };
}

export function mergeCoverage(total, unchecked) {
  const pages = Array.isArray(unchecked?.results) ? unchecked.results : [];
  const all = total?.totalSize;
  const open = unchecked?.totalSize;
  if (!Number.isInteger(all) || !Number.isInteger(open) || all < 0 || open < 0 || open > all) {
    throw new ActPathError('Confluence did not return consistent page totals. Try again.', 502);
  }
  const checked = all - open;
  return { total: all, checked, percent: all ? Math.round(100 * checked / all) : 0, unchecked: pages.slice(0, 25)
    .filter(({ content }) => content?.id)
    .map(({ content, title, lastModified, url }) => {
      const href = content._links?.webui ?? url;
      return {
        id: String(content.id),
        title: content.title ?? title,
        modified: lastModified ?? null,
        url: typeof href === 'string' && /^\/(?!\/)/.test(href) ? (href.startsWith('/wiki/') ? href : `/wiki${href}`) : null,
      };
    }) };
}

export async function confluenceCoverage(space, request = (path, init) => api.asUser().requestConfluence(path, init)) {
  const queries = coverageCql(space);
  const search = async (cql, limit) => json(await request(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`, {
    headers: { Accept: 'application/json' },
  }), `Search Confluence space ${queries.space}`);
  const [total, unchecked] = await Promise.all([search(queries.total, 1), search(queries.unchecked, 25)]);
  return { space: queries.space, ...mergeCoverage(total, unchecked) };
}
