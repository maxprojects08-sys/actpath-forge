// The settings page: nothing to save until something changed, and a change is never lost or saved by accident.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { DEFAULT_SETTINGS } from '../src/review.js';
import { gatePolicyFor } from '../src/gatePolicy.js';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { Settings, SettingsView } = await importBundled('src/frontend/settings.jsx');
const textOf = (n) => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children);

async function open({ settings = { ...DEFAULT_SETTINGS }, onSave = async (next) => ({ ok: true, settings: next }), ...props } = {}) {
  const saves = [];
  const checks = [];
  let tree;
  await act(async () => {
    tree = TestRenderer.create(React.createElement(SettingsView, {
      settings, onSave: async (next) => { saves.push(next); return onSave(next); },
      checkSetup: async (key) => { checks.push(key); return { ok: true, rows: [], fixCount: 0 }; }, ...props,
    }));
  });
  const button = (label) => tree.root.findAll((n) => ['Button', 'LoadingButton'].includes(n.type) && n.props.children === label)[0];
  const toggle = (label) => tree.root.findAll((n) => n.type === 'Toggle' && n.props.label === label)[0];
  return {
    tree, saves, checks, button, toggle, text: () => textOf(tree.toJSON()),
    flip: (label) => act(async () => toggle(label).props.onChange()),
    press: (label) => act(async () => { await button(label).props.onClick(); }),
  };
}

test('Save is off until something changed, and changing it back turns it off again', async () => {
  const page = await open();
  assert.match(page.text(), /No changes to save/);
  assert.equal(page.button('Save settings').props.isDisabled, true);
  assert.equal(page.button('Discard'), undefined);
  await page.flip('Independent reviewer');
  assert.match(page.text(), /Unsaved changes/);
  assert.equal(page.button('Save settings').props.isDisabled, false);
  await page.flip('Independent reviewer');
  assert.match(page.text(), /No changes to save/);
  assert.equal(page.button('Save settings').props.isDisabled, true);
  await page.flip('Audit binder export');
  await page.flip('EU database registration drafts');
  await page.press('Discard');
  assert.equal(page.toggle('Audit binder export').props.isChecked, false);
  assert.match(page.text(), /No changes to save/);
  assert.deepEqual(page.saves, []);
});

test('saving sends every setting once, says so, and runs the setup check again', async () => {
  const page = await open({ settings: { ...DEFAULT_SETTINGS, policyUpdatedBy: 'someone' } });
  assert.deepEqual(page.checks, ['setupCheck']);
  await page.flip('Independent reviewer');
  await page.flip('Audit binder export');
  await page.press('Save settings');
  assert.deepEqual(page.saves, [{ ...DEFAULT_SETTINGS, policyUpdatedBy: 'someone', requireIndependentReviewer: false, auditBinderEnabled: true }]);
  assert.match(page.text(), /Saved\. The settings are active now\./);
  assert.equal(page.button('Save settings').props.isDisabled, true);
  assert.deepEqual(page.checks, ['setupCheck', 'setupCheck']);
  await page.flip('Workflow gate');
  assert.match(page.text(), /Unsaved changes/);
  assert.doesNotMatch(page.text(), /Saved\./);
});

test('while it saves nothing can be changed, and a failed save keeps the changes and offers a retry', async () => {
  let answer;
  const page = await open({ onSave: () => new Promise((resolve) => { answer = resolve; }) });
  await page.flip('Workflow gate');
  let saving;
  await act(async () => { saving = page.button('Save settings').props.onClick(); });
  assert.equal(page.button('Save settings').props.isLoading, true);
  assert.ok(page.tree.root.findAll((n) => n.type === 'Toggle').every((n) => n.props.isDisabled));
  await act(async () => { answer({ ok: false, code: 'api_server', error: 'HTTP 503\n at internal' }); await saving; });
  assert.equal(page.toggle('Workflow gate').props.isChecked, false, 'the change is still there');
  assert.match(page.text(), /Unsaved changes.*The settings were not saved.*Try again/);
  assert.doesNotMatch(page.text(), /HTTP 503|at internal/);
  await act(async () => { saving = page.button('Try again').props.onClick(); });
  await act(async () => { answer({ ok: true }); await saving; });
  assert.equal(page.saves.length, 2);
  assert.deepEqual(page.saves[0], page.saves[1]);
  assert.match(page.text(), /Saved\./);
});

test('the policy table turns each requirement on per risk level, and a second reviewer needs a first one', async () => {
  const page = await open();
  assert.equal(page.toggle('Require human review for High-risk').props.isChecked, true);
  assert.equal(page.toggle('Require a compliance plan for High-risk').props.isChecked, true);
  assert.equal(page.toggle('Require a second reviewer for Transparency duties').props.isDisabled, true);
  await page.flip('Require human review for Transparency duties');
  assert.equal(page.toggle('Require a second reviewer for Transparency duties').props.isDisabled, false);
  await page.flip('Require a second reviewer for High-risk');
  await page.flip('Require a compliance plan for High-risk');
  await page.press('Save settings');
  const [sent] = page.saves;
  assert.deepEqual(gatePolicyFor(sent, 'HIGH-RISK'), { review: true, reviewers: 2, plan: false, independent: true });
  assert.deepEqual(gatePolicyFor(sent, 'TRANSPARENCY'), { review: true, reviewers: 1, plan: false, independent: true });
  assert.deepEqual(gatePolicyFor(sent, 'PROHIBITED'), gatePolicyFor(DEFAULT_SETTINGS, 'PROHIBITED'));
  // Without a first review there is no second one: turning it off and on again starts from one reviewer.
  await page.flip('Require human review for High-risk');
  assert.equal(page.toggle('Require a second reviewer for High-risk').props.isChecked, false);
  await page.flip('Require human review for High-risk');
  assert.equal(page.toggle('Require a second reviewer for High-risk').props.isChecked, false);
});

test('every switch has a name and a visible label or column, and no box is left without a title', async () => {
  const page = await open();
  const toggles = page.tree.root.findAll((n) => n.type === 'Toggle');
  assert.equal(new Set(toggles.map((n) => n.props.label)).size, toggles.length);
  assert.equal(new Set(toggles.map((n) => n.props.id)).size, toggles.length);
  assert.ok(page.tree.root.findAll((n) => n.type === 'SectionMessage').every((n) => n.props.title));
  const primary = page.tree.root.findAll((n) => ['Button', 'LoadingButton'].includes(n.type) && n.props.appearance === 'primary');
  assert.deepEqual([...new Set(primary.map((n) => textOf(n.props.children)))].filter(Boolean), ['Save settings']);
});

test('the page keeps showing the saved settings after the first save', async () => {
  let stored = { ...DEFAULT_SETTINGS };
  globalThis.__invoke = async (key, payload) => {
    if (key === 'getSettings') return { ok: true, configured: false, settings: stored };
    if (key === 'saveSettings') { stored = { ...payload.settings, policyUpdatedBy: 'admin' }; return { ok: true, settings: stored }; }
    return { ok: true, rows: [], fixCount: 0 };
  };
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(Settings)); });
  assert.match(textOf(tree.toJSON()), /Default settings are active/);
  const find = (types, match) => tree.root.findAll((n) => types.includes(n.type) && match(n.props))[0];
  await act(async () => find(['Toggle'], (p) => p.label === 'Independent reviewer').props.onChange());
  await act(async () => { await find(['Button', 'LoadingButton'], (p) => p.children === 'Save settings').props.onClick(); });
  assert.equal(stored.requireIndependentReviewer, false);
  assert.equal(find(['Toggle'], (p) => p.label === 'Independent reviewer').props.isChecked, false);
  assert.doesNotMatch(textOf(tree.toJSON()), /Default settings are active/);
  assert.match(textOf(tree.toJSON()), /Saved\. The settings are active now\./);
});
