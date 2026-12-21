import { ActPathError, buildRequest, classifySaved } from '../actpath.js';
import { readSavedPageResult } from '../confluenceSave.js';
import { publishChildPage } from '../dossier/publish.js';
import { fingerprint, isStale } from '../integrity.js';
import { buildRegistration, REGISTRATION_PREFIX } from './build.js';
import { registrationDuties, savedRegistrationEligible } from './eligibility.js';

export function isRegistrationPage(page) {
  return String(page.title ?? '').startsWith(REGISTRATION_PREFIX);
}

export function refuseRegistrationPage(page) {
  if (isRegistrationPage(page)) {
    throw new ActPathError('This page is an ActPath registration draft. Run the check on its parent design page.', 400, 'registration_page');
  }
}

export async function publishRegistration(page, inputs) {
  refuseRegistrationPage(page);
  if (!inputs) {
    const saved = await readSavedPageResult(page.id);
    if (!savedRegistrationEligible(saved) || isStale(saved, fingerprint(page.text))) {
      throw new ActPathError('Check the current source page to create its registration draft.', 400);
    }
    const facts = saved.request ?? {};
    inputs = {
      role: facts.role, annexIiiPoints: facts.annex_iii_points, answers: facts.answers,
      asOf: saved.evaluatedAsOf ?? saved.classifiedOn,
    };
  }
  const request = buildRequest({ ...inputs, description: page.text });
  const result = await classifySaved({ ...request, all_duties: true });
  if (!registrationDuties(result).length) {
    throw new ActPathError('The current check has no applicable Article 49 registration duty.', 400);
  }
  const draft = buildRegistration({ page, request, result });
  const written = await publishChildPage(page, draft, { kind: 'registration draft', requireSameParent: true });
  return { ...written, title: draft.title, fingerprint: draft.fingerprint };
}
