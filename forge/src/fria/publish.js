import { ActPathError, buildRequest, classifySaved } from '../actpath.js';
import { readPage } from '../confluence.js';
import { readSavedPageResult } from '../confluenceSave.js';
import { publishChildPage } from '../dossier/publish.js';
import { fingerprint, isStale } from '../integrity.js';
import { FRIA_PREFIX, buildFria } from './build.js';
import { canCreateFria, resultHasFria } from './eligibility.js';

export function refuseFriaPage(page) {
  if (String(page.title ?? '').startsWith(FRIA_PREFIX)) {
    throw new ActPathError('This page is an ActPath FRIA draft. Run the check on its parent design page.', 400, 'fria_page');
  }
}

export async function readFriaSourcePage(pageId) {
  const page = await readPage(pageId);
  refuseFriaPage(page);
  return page;
}

export async function createFria(pageId, readSource = readFriaSourcePage) {
  if (!pageId) throw new ActPathError('Open a Confluence page to create a FRIA draft.', 400);
  const page = await readSource(pageId);
  const saved = await readSavedPageResult(page.id);
  if (!canCreateFria(saved) || isStale(saved, fingerprint(page.text))) {
    throw new ActPathError('Save a current high-risk deployer result with an Article 27 duty before creating a FRIA draft.', 400);
  }
  const facts = saved.request ?? {};
  const request = buildRequest({
    description: page.text, role: facts.role, annexIiiPoints: facts.annex_iii_points,
    answers: facts.answers, asOf: saved.evaluatedAsOf ?? saved.classifiedOn,
  });
  const result = await classifySaved({ ...request, all_duties: true });
  if (!resultHasFria(result)) {
    throw new ActPathError('The current check has no Article 27 duty for this deployer. Check the source page again and save its result.', 400);
  }
  const draft = buildFria({ page, request, result });
  const written = await publishChildPage(page, draft, { kind: 'FRIA draft', requireSameParent: true });
  return { ...written, title: draft.title, fingerprint: draft.fingerprint };
}
