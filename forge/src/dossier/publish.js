// Create or update the system dossier as a child page of the page that describes the AI system, as the user.
import api, { route } from '@forge/api';
import { ActPathError } from '../actpath.js';
import { json } from '../confluenceSave.js';

const asUser = (path, init) => api.asUser().requestConfluence(path, init);
const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

/**
 * Write the dossier under the source page: a new child page, or a new version of the dossier made before (found by
 * its title in the same space), so generating again updates one page instead of piling up copies.
 * @param {{ id: string, spaceId: string | null }} page the source page
 * @param {{ title: string, storage: string }} dossier
 */
export async function publishDossier(page, dossier, call = asUser) {
  return publishChildPage(page, dossier, { kind: 'dossier', call });
}

export async function publishChildPage(page, draft, { kind, call = asUser, requireSameParent = false }) {
  if (!page.spaceId) throw new ActPathError(`Confluence did not say which space this page is in, so the ${kind} was not created.`, 400);
  const found = await json(await call(
    route`/wiki/api/v2/pages?space-id=${page.spaceId}&title=${draft.title}&status=current&limit=1`,
    { headers: { Accept: 'application/json' } },
  ), `Look for an earlier ${kind}`);
  const existing = found?.results?.[0];
  const body = { representation: 'storage', value: draft.storage };
  let saved;
  if (existing?.id) {
    const current = requireSameParent || !Number.isInteger(existing.version?.number)
      ? await json(await call(route`/wiki/api/v2/pages/${existing.id}`, { headers: { Accept: 'application/json' } }), `Read the earlier ${kind}`)
      : existing;
    if (requireSameParent && String(current?.parentId) !== String(page.id)) {
      throw new ActPathError(`A ${kind} with this title belongs to a different source page. Give this system a distinct title.`, 400);
    }
    saved = await json(await call(route`/wiki/api/v2/pages/${existing.id}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id: existing.id, status: 'current', title: draft.title, body, version: { number: (current?.version?.number ?? 1) + 1, message: 'Updated by ActPath' } }),
    }), `Update the ${kind} page`);
  } else {
    saved = await json(await call(route`/wiki/api/v2/pages`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ spaceId: page.spaceId, status: 'current', title: draft.title, parentId: page.id, body }),
    }), `Create the ${kind} page`);
  }
  const id = String(saved?.id ?? existing?.id ?? '');
  const webui = saved?._links?.webui;
  return { id, created: !existing?.id, url: webui ? `/wiki${webui}` : `/wiki/pages/viewpage.action?pageId=${id}` };
}
