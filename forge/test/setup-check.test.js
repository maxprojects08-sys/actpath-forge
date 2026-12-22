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

test('an admin who has not allowed access yet gets the prompt of Atlassian, not a broken Jira', async () => {
  // Settings is often the first page of a new install, so this can be the first call ActPath makes as this person.
  const denied = async () => { throw Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR', status: 401 }); };
  await assert.rejects(setupCheck({}, { dependencies: { ...healthy, jira: denied } }), { name: 'NEEDS_AUTHENTICATION_ERR' });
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
  assert.match(row(report, 'jira').message, /AI Act register and choose Create sample work items/);
  assert.equal(row(report, 'jira').href, '/issues/');
  const linked = await setupCheck({ registerUrl: '/jira/apps/a/e' }, { dependencies: { ...healthy, jira: async () => null } });
  assert.deepEqual([row(linked, 'jira').href, row(linked, 'jira').link, linked.registerUrl], ['/jira/apps/a/e', 'Open the AI Act register', '/jira/apps/a/e']);

  const authored = await setupCheck({ accountId: 'reporter' }, { dependencies: healthy });
  assert.equal(row(authored, 'review').status, 'warning');
  assert.match(row(authored, 'review').message, /cannot review its result yourself.*second person.*turn off Independent reviewer below.*one account/);
  const disabled = await setupCheck({ accountId: 'reporter' }, { dependencies: {
    ...healthy, review: async () => ({ gateEnabled: false, requireIndependentReviewer: true }),
  } });
  assert.match(row(disabled, 'review').message, /Turn on the workflow gate/);
});

test('the findings connector is an extra: without it the site is still ready, and the row says what it adds', async () => {
  const report = await setupCheck({}, { dependencies: { ...healthy, graph: async () => ({ keyConfigured: true, connected: false }) } });
  assert.equal(row(report, 'graph').status, 'info');
  assert.match(row(report, 'graph').message, /^Optional: .*org admin connects ActPath findings/);
  assert.equal(report.fixCount, 0);
  const noKey = await setupCheck({}, { dependencies: { ...healthy, graph: async () => ({ keyConfigured: false, connected: true }) } });
  assert.equal(row(noKey, 'graph').status, 'warning');
  assert.doesNotMatch(row(noKey, 'graph').message, /org admin/);
});

test('every check names its link by where it goes, and never tells a person to read a status code', async () => {
  const report = await setupCheck({}, { dependencies: healthy });
  const links = report.rows.map(({ link }) => link);
  assert.ok(links.every(Boolean));
  assert.equal(new Set(links).size, links.length);
  assert.doesNotMatch(JSON.stringify(report.rows), /HTTP|endpoint|backend health/);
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

const textOf = (n) => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children);
const reply = (dependencies, context = {}) => setupCheck(context, { dependencies: { ...healthy, ...dependencies } }).then((report) => ({ ok: true, ...report }));
async function openSettings(checkSetup) {
  const { SettingsView } = await importBundled('src/frontend/settings.jsx');
  let view;
  await act(async () => {
    view = TestRenderer.create(React.createElement(SettingsView, {
      settings: { gateEnabled: true, requireIndependentReviewer: true },
      onSave: async () => { throw new Error('The setup check must not save settings.'); },
      checkSetup,
    }));
  });
  const setup = () => view.root.findAll((n) => typeof n.type === 'string' && n.props.testId === 'actpath-setup')[0];
  return {
    setup, text: () => textOf(view.toJSON()),
    button: (label) => setup().findAll((n) => ['Button', 'LoadingButton'].includes(n.type) && textOf(n.children.map((c) => (typeof c === 'string' ? c : c.children))) === label)[0],
    rows: () => setup().findAll((n) => typeof n.type === 'string' && /^actpath-setup-/.test(n.props.testId ?? '')).map((n) => n.props.testId.slice('actpath-setup-'.length)),
    unmount: () => act(async () => view.unmount()),
  };
}

test('the setup check runs by itself, says Ready when nothing is missing and folds the checks that passed', async () => {
  const calls = [];
  const page = await openSettings(async (key) => { calls.push(key); return reply({}, { registerUrl: '/jira/apps/a/e' }); });
  assert.deepEqual(calls, ['setupCheck']);
  assert.match(page.text(), /Ready 5 checks passed\. ActPath works on this site\./);
  assert.deepEqual(page.rows(), []);
  assert.ok(page.setup().findAllByType('LinkButton').some(({ props }) => props.href === '/jira/apps/a/e'));
  await act(async () => page.button('Show all checks').props.onClick());
  assert.deepEqual(page.rows(), ['review', 'rovo', 'backend', 'classification', 'graph', 'jira', 'confluence']);
  assert.ok(page.setup().findAllByType('Link').some(({ props }) => props.href === 'https://admin.atlassian.com/'));
  await act(async () => page.button('Check again').props.onClick());
  assert.deepEqual(calls, ['setupCheck', 'setupCheck']);
  await page.unmount();
});

test('problems come first with their fix, the rest waits behind one click', async () => {
  const page = await openSettings(async () => reply({ backend: async () => false, jira: async () => null }));
  assert.match(page.text(), /2 things to fix 3 other checks passed\./);
  assert.deepEqual(page.rows(), ['backend', 'jira']);
  await act(async () => page.button('Show the other checks').props.onClick());
  assert.equal(page.rows().length, 7);
  await page.unmount();
});

test('a setup check that fails or never answers does not block the settings', async () => {
  const failed = await openSettings(async () => { throw new Error('HTTP 503 at internal'); });
  assert.match(failed.text(), /The setup check did not finish.*settings below still work/);
  assert.doesNotMatch(failed.text(), /HTTP|internal/);
  assert.ok(failed.button('Check again'));
  await failed.unmount();
  const waiting = await openSettings(() => new Promise(() => {}));
  assert.match(waiting.text(), /Checking your setup….*Save settings.*Workflow gate/);
  await waiting.unmount();
});

test('the empty register links to the setup check through the admin page', async () => {
  const { RegisterView } = await importBundled('src/frontend/register.jsx');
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
