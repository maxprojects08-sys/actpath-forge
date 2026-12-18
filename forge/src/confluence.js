// Read Confluence pages for classification.
import api, { route } from '@forge/api';
import { storageToText, describe } from './text.js';
import { ActPathError } from './actpath.js';
import { DOSSIER_PREFIX } from './dossier/build.js';

const asUserConfluence = (path, init) => api.asUser().requestConfluence(path, init);

/** The page as the current user sees it; triggers pass an asApp request, since no user is present. */
export async function readPage(pageId, request = asUserConfluence) {
  const id = String(pageId ?? '').trim();
  if (!/^\d+$/.test(id)) throw new ActPathError(`"${pageId ?? ''}" is not a Confluence page ID.`, 400);
  const response = await request(route`/wiki/api/v2/pages/${id}?body-format=storage`, {
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) throw new ActPathError(`Page ${id} was not found, or you do not have permission to see it.`, 404);
  if (!response.ok) throw new ActPathError(`Confluence returned HTTP ${response.status} for page ${id}.`, response.status);
  const page = await response.json();
  const title = page.title ?? '';
  // Rovo, checklists and what-if also read pages, without the panel's guards.
  if (String(title).startsWith(DOSSIER_PREFIX)) {
    throw new ActPathError('This page is an ActPath system dossier. Run the check on its parent design page.', 400, 'dossier_page');
  }
  if (page.status === 'draft') {
    throw new ActPathError('This Confluence page is a draft. Publish it before running the check.', 400);
  }
  // An expand macro's heading and its first paragraph are distinct words.
  const storage = String(page.body?.storage?.value ?? '');
  const body = storageToText(storage.replace(/<\/ac:parameter>\s*<ac:rich-text-body>/gi, '\n'));
  // An attachment or include with no local prose does not describe a system.
  return { id, title, body, spaceId: page.spaceId ?? null, text: body ? describe(title, body) : '' };
}
