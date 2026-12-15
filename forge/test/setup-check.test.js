import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { setupCheck } from '../src/setupCheck.js';
import { importBundled } from './support/bundle.js';

const healthy = {
  backend: async () => true,
  classification: async () => ({ status: 'classified', verdict: { label: 'HIGH-RISK' } }),
  graph: async () => ({ keyConfigured: true, connected: true }),
  jira: async () => ({ fields: { reporter: { accountId: 'reporter' } } }),
  confluence: async () => 'read',
  review: async () => ({ gateEnabled: true, requireIndependentReviewer: true }),
};
const row = (report, id) => report.rows.find((entry) => entry.id === id);

test('healthy dependencies report measured backend time and only claim the Rovo module declared in the manifest', async () => {
  const times = [100, 145];
  const report = await setupCheck({ accountId: 'reviewer' }, { dependencies: healthy, now: () => times.shift() });
  assert.equal(report.fixCount, 0);
  assert.match(row(report, 'backend').message, /45 ms/);
  assert.equal(row(report, 'classification').status, 'ok');
  const manifest = parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'));
  const rovo = row(report, 'rovo');
  assert.equal(rovo.status, 'info');
  assert.ok(manifest.modules['rovo:agent'].some(({ key }) => key === rovo.moduleKey));
  assert.ok(report.rows.every(({ href }) => href.startsWith('/') || href.startsWith('https://')));
});

test('unreachable backend, a sample with no verdict, broken Jira and unknown review settings are reported independently', async () => {
  const unavailable = async () => { throw new Error('upstream response with sensitive details'); };
  const report = await setupCheck({}, { dependencies: {
    ...healthy,
    backend: async () => false,
    classification: async () => ({ status: 'needs_input' }),
    jira: unavailable,
    confluence: async () => 'unavailable',
    review: unavailable,
  } });
  assert.deepEqual(report.rows.filter(({ status }) => status === 'error').map(({ id }) => id),
    ['backend', 'classification', 'jira', 'review']);
  assert.equal(report.fixCount, 4);
  assert.equal(row(report, 'confluence').status, 'info');
  assert.equal(row(report, 'graph').status, 'ok');
  assert.doesNotMatch(JSON.stringify(report), /sensitive details/);
});

test('missing graph key and connection, an empty Jira and Confluence, and the current Jira reporter each get a specific fix', async () => {
  const report = await setupCheck({ accountId: 'reporter' }, { dependencies: {
    ...healthy,
    graph: async () => ({ keyConfigured: false, connected: false }),
    jira: async () => null,
    confluence: async () => 'empty',
  } });
  assert.deepEqual(report.rows.filter(({ status }) => status === 'warning').map(({ id }) => id), ['graph', 'jira', 'confluence']);
  assert.match(row(report, 'graph').message, /query key.*org admin connects ActPath findings/);
  assert.equal(row(report, 'graph').href, 'https://admin.atlassian.com/');

  const authored = await setupCheck({ accountId: 'reporter' }, { dependencies: healthy });
  assert.equal(row(authored, 'review').status, 'warning');
  assert.match(row(authored, 'review').message, /second account.*one-account demo site/);
  const disabled = await setupCheck({ accountId: 'reporter' }, { dependencies: {
    ...healthy, review: async () => ({ gateEnabled: false, requireIndependentReviewer: true }),
  } });
  assert.match(row(disabled, 'review').message, /Turn on the workflow gate/);
});

test('slow dependencies are started in parallel and receive a separate deadline', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const started = [];
  const slow = Object.fromEntries(Object.keys(healthy).map((id) => [id, () => {
    started.push(id);
    return new Promise(() => {});
  }]));
  const checking = setupCheck({}, { dependencies: slow });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(started.sort(), Object.keys(healthy).sort());
  t.mock.timers.tick(8000);
  const report = await checking;
  assert.equal(report.fixCount, 6);
  assert.ok(report.rows.filter(({ id }) => id !== 'rovo')
    .every(({ status, message }) => status === 'error' && message.startsWith('This check timed out.')));
});

test('the setup button displays the result and per-check help link, and the empty register resolves the admin route', async () => {
  const { SettingsView } = await importBundled('src/frontend/settings.jsx');
  const { RegisterView } = await importBundled('src/frontend/register.jsx');
  const report = await setupCheck({}, { dependencies: healthy });
  const calls = [];
  let view;
  await act(async () => {
    view = TestRenderer.create(React.createElement(SettingsView, {
      settings: { gateEnabled: true, requireIndependentReviewer: true },
      onSave: async () => { throw new Error('The setup check must not save settings.'); },
      checkSetup: async (key) => { calls.push(key); return { ok: true, ...report }; },
    }));
  });
  const setupButton = view.root.findAllByType('Button').find(({ children }) => children.includes('Check my setup'));
  await act(async () => setupButton.props.onClick());
  assert.deepEqual(calls, ['setupCheck']);
  assert.match(JSON.stringify(view.toJSON()), /Ready for the 3-click judge path/);
  assert.ok(view.root.findAllByType('Link').some(({ props }) => props.href === 'https://admin.atlassian.com/'));

  const url = 'https://demo.atlassian.net/jira/settings/apps/actpath';
  globalThis.__moduleUrl = (location) => {
    assert.deepEqual(location, { target: 'module', moduleKey: 'actpath-settings' });
    return new URL(url);
  };
  let register;
  try {
    await act(async () => {
      register = TestRenderer.create(React.createElement(RegisterView, {
        loading: false, risk: null, data: { ok: true, home: 'jira', jira: { ok: true, issues: [] } },
      }));
    });
    assert.ok(register.root.findAllByType('Link').some(({ props, children }) =>
      props.href === url && children.includes('New here? Check your setup')));
  } finally {
    delete globalThis.__moduleUrl;
  }
});
