// The documents ActPath drafts in Confluence: one call per click, the link first, and nothing left over from an earlier result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { later, show, textOf } from './support/show-card.js';

// One bundle for the cards that talk to each other: the dossier tells an open decision log to read itself again.
const { DecisionLog, DossierButton } = await importBundled('src/frontend/components/index.js');
const { FriaButton } = await importBundled('src/frontend/components/FriaButton.jsx');
const { RegistrationButton } = await importBundled('src/frontend/components/RegistrationButton.jsx');

const DOSSIER = { ok: true, created: true, url: '/wiki/spaces/HR/pages/5', title: 'AI Act dossier: CV ranking', fingerprint: 'ab'.repeat(32), required: true, points: 23, prefilled: 1, related: 6, toComplete: 16 };
const saved = { riskLabel: 'HIGH-RISK', role: 'deployer', annexIiiPoints: '5(b)', friaEligible: true };

test('a double click creates one dossier, and the first thing after it is the link to the page', async () => {
  const reply = later();
  const card = await show(DossierButton, { answers: { role: 'provider' } }, { createDossier: () => reply.promise });
  const button = card.find('Create system dossier');
  await act(async () => { button.props.onClick(); button.props.onClick(); });
  assert.deepEqual(card.calls, [{ key: 'createDossier', payload: { role: 'provider' } }]);
  assert.equal(card.find('Create system dossier').props.isLoading, true, 'the label stays, so the button keeps its width');
  await act(async () => { reply.resolve(DOSSIER); });
  assert.match(card.text(), /System dossier created AI Act dossier: CV ranking 23 Annex IV points: 1 pre-filled, 6 linked to your duties, 16 for the team to complete\./);
  assert.match(card.text(), /Fingerprint abababababababab \. It changes when/);
  assert.match(card.text(), /If you create it again on another visit, ActPath updates this page\. The page history keeps the earlier version\./);
  await card.update({ answers: { role: 'deployer' } });
  assert.doesNotMatch(card.text(), /System dossier created/, 'the dossier was for the earlier answers');
  assert.ok(card.find('Create system dossier'));
});

test('a refusal keeps the button and says whom to ask; a call that never came back does not claim that nothing was written', async () => {
  const refused = await show(DossierButton, { answers: {} }, { createDossier: { ok: false, code: 'forbidden', error: 'You do not have permission to add a page in this space.' } });
  await refused.press('Create system dossier');
  assert.match(refused.text(), /Create system dossier Dossier not created You do not have permission to add a page in this space\. Ask a Jira or Confluence admin for access, then try again\./);
  const lost = await show(FriaButton, { saved }, { createFria: () => { throw new Error('Function timed out'); } });
  await lost.press('Create FRIA draft');
  assert.match(lost.text(), /Forge did not confirm the FRIA draft was saved\. Try again: if the page was already created, it is updated\./);
  assert.ok(lost.find('Create FRIA draft'));
});

test('the FRIA card names its article and next step, and a new saved result starts clean', async () => {
  const card = await show(FriaButton, { saved }, { createFria: { ok: true, created: false, url: '/wiki/spaces/HR/pages/6', title: 'AI Act FRIA: Credit assessment' } });
  assert.match(card.text(), /Fundamental rights impact assessment Article 27/);
  await card.press('Create FRIA draft');
  assert.match(card.text(), /FRIA draft updated AI Act FRIA: Credit assessment/);
  assert.ok(card.links().includes('/wiki/spaces/HR/pages/6'));
  await card.update({ saved: { ...saved, savedAt: '2026-12-20T10:00:00Z' } });
  assert.doesNotMatch(card.text(), /FRIA draft updated/);
  await card.update({ saved: { ...saved, riskLabel: 'MINIMAL' } });
  assert.equal(card.renderer.toJSON(), null, 'no card, and no heading, when the duty does not apply');
});

test('the registration draft comes from the answers on screen or from the saved result, and never claims a submission', async () => {
  const reply = { createRegistrationDraft: { ok: true, title: 'EU database draft', url: '/wiki/spaces/HR/pages/7' } };
  const live = await show(RegistrationButton, { answers: { role: 'provider' } }, reply);
  await live.press('Create EU database registration draft');
  assert.deepEqual(live.calls, [{ key: 'createRegistrationDraft', payload: { role: 'provider' } }]);
  assert.match(live.text(), /ActPath does not submit it\..*EU database registration draft ready EU database draft Your team completes the draft and enters it in the EU database separately\./);
  const fromSaved = await show(RegistrationButton, {}, reply);
  await fromSaved.press('Create EU database registration draft');
  assert.deepEqual(fromSaved.calls, [{ key: 'createRegistrationDraft', payload: { fromSaved: true } }]);
});

test('each card links the article it works from, as the legal graph has it', async () => {
  const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const url = (id) => nodes.find((n) => n.id === id).source_url;
  const first = async (Card, props) => (await show(Card, props, {})).links()[0];
  assert.equal(await first(DossierButton, { answers: {} }), url('technical_documentation'));
  assert.equal(await first(FriaButton, { saved }), url('deployer_fundamental_rights_assessment'));
  assert.equal(await first(RegistrationButton, { answers: {} }), url('provider_registration'));
});

test('a new dossier is a new entry, so an open decision log checks itself again', async () => {
  const entry = { seq: 1, at: '2026-12-14T09:12:04Z', action: 'saved', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk', hash: 'a'.repeat(64) };
  const log = await show(DecisionLog, {}, { verifyDecisions: { ok: true, status: 'intact', count: 1, entries: [entry], findings: ['The entry is unchanged.'] } });
  await log.press('Verify decision log');
  assert.equal(log.calls.length, 1);
  const card = await show(DossierButton, { answers: {} }, { createDossier: DOSSIER });
  await card.press('Create system dossier');
  assert.equal(log.calls.length, 2);
  assert.ok(textOf(log.renderer.toJSON()).length);
});
