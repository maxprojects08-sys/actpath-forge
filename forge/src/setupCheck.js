import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { buildRequest, classify, warmUp } from './actpath.js';
import { asUserJira } from './jira.js';
import { normaliseSettings, SETTINGS_KEY } from './review.js';
import { connectionIds } from './twg/findings.js';
import { PERSISTED_QUERIES } from './twg/queries.js';

const DOCS = 'https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/';
const GRAPH_ADMIN = 'https://admin.atlassian.com/';
export const SETUP_ROVO_AGENT = 'actpath-agent';
const SAMPLE = {
  description: 'We use a vendor AI to score the creditworthiness of loan applicants.',
  role: 'deployer',
  annexIiiPoints: ['5(b)'],
};

async function sampleIssue() {
  const jql = 'updated >= -365d ORDER BY updated DESC';
  const response = await asUserJira(route`/rest/api/3/search/jql?jql=${jql}&fields=reporter&maxResults=1`);
  if (!response.ok) throw new Error('Jira issue search returned ' + response.status);
  return (await response.json()).issues?.[0] ?? null;
}

async function samplePage() {
  try {
    const response = await api.asUser().requestConfluence(route`/wiki/api/v2/pages?limit=1`);
    if ([401, 403, 404].includes(response.status)) return 'unavailable';
    if (!response.ok) throw new Error('Confluence page read returned ' + response.status);
    return (await response.json()).results?.length ? 'read' : 'empty';
  } catch (error) {
    if (error?.name === 'NEEDS_AUTHENTICATION_ERR') return 'unavailable';
    throw error;
  }
}

const defaults = {
  backend: warmUp,
  classification: () => classify(buildRequest(SAMPLE), { fresh: true }),
  graph: async () => ({
    keyConfigured: PERSISTED_QUERIES.every(({ envVar }) => Boolean(process.env[envVar]?.trim())),
    connected: (await connectionIds(kvs)).length > 0,
  }),
  jira: sampleIssue,
  confluence: samplePage,
  review: async () => normaliseSettings(await kvs.get(SETTINGS_KEY)),
};

const ok = (message) => ({ status: 'ok', message });
const warn = (message) => ({ status: 'warning', message });
const fail = (message) => ({ status: 'error', message });
const info = (message) => ({ status: 'info', message });

async function bounded({ fix, ...check }, probe, timeoutMs) {
  let timer;
  try {
    const outcome = await Promise.race([
      Promise.resolve().then(probe),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(fail('This check timed out. ' + fix)), timeoutMs);
      }),
    ]);
    return { ...check, ...outcome };
  } catch {
    return { ...check, ...fail(fix) };
  } finally {
    clearTimeout(timer);
  }
}

export async function setupCheck({ accountId } = {}, { dependencies = {}, timeoutMs = 8000, now = Date.now } = {}) {
  const probe = { ...defaults, ...dependencies };
  const issue = Promise.resolve().then(probe.jira);
  const checks = [
    [{ id: 'backend', title: 'ActPath backend', href: DOCS + 'RUNBOOK.md', fix: 'Try again, or ask the app maintainer to check the backend health.' }, async () => {
      const start = now();
      if (!await probe.backend()) throw new Error('Backend did not respond');
      return ok(`The health endpoint responded in ${Math.max(0, now() - start)} ms.`);
    }],
    [{ id: 'classification', title: 'Sample classification', href: DOCS + 'README.md', fix: 'Retry the sample. Ask the app maintainer for help if it still gives no verdict.' }, async () => {
      const result = await probe.classification();
      if (result?.status !== 'classified' || !result.verdict?.label) throw new Error('No verdict returned');
      return ok('The engine returned a verdict for the sample. Legal information, not legal advice.');
    }],
    [{ id: 'graph', title: 'Teamwork Graph', href: GRAPH_ADMIN, fix: 'Ask an org admin to check the ActPath findings connector.' }, async () => {
      const { keyConfigured, connected } = await probe.graph();
      if (keyConfigured && connected) return ok('The linked-page query key is set and ActPath findings is connected.');
      const issues = [];
      if (!keyConfigured) issues.push('Ask the app maintainer to configure the linked-page query key.');
      if (!connected) issues.push('An org admin connects ActPath findings in Atlassian Administration.');
      return warn(issues.join(' '));
    }],
    [{ id: 'jira', title: 'Jira access', href: '/issues/', fix: 'Open Jira and confirm you can browse a project with a work item.' }, async () => {
      return await issue ? ok('ActPath can read a recent work item you can see.')
        : warn('Create a sample work item in a project you can browse, then check again.');
    }],
    [{ id: 'confluence', title: 'Confluence access', href: '/wiki/', fix: 'Open Confluence and confirm you can view a page.' }, async () => {
      const status = await probe.confluence();
      if (status === 'read') return ok('ActPath can read a page you can see.');
      if (status === 'empty') return warn('Create or open a page you can see, then check again.');
      return info('Confluence is unavailable from this Jira page. Check it in Confluence if that product is installed.');
    }],
    [{ id: 'review', title: 'Review gate', href: DOCS + 'docs/REVIEW_GATE.md', fix: 'Open ActPath settings and check whether independent review is enabled.' }, async () => {
      const settings = await probe.review();
      if (!settings.gateEnabled) return warn('Turn on the workflow gate in ActPath settings to try the review step.');
      if (!settings.requireIndependentReviewer) return ok('A signed-in team member can review their own result on this site.');
      const sample = await issue.catch(() => null);
      if (accountId && sample?.fields?.reporter?.accountId === accountId) {
        return warn('You reported the sample work item. Ask a second account to review it. On a one-account demo site, a Jira admin can turn off Independent reviewer for the demo.');
      }
      return info('Independent review is on. Use an account other than the reporter or the person who saves the result. For a one-account demo, an admin can turn off Independent reviewer.');
    }],
    [{ id: 'rovo', title: 'Rovo agent', href: DOCS + 'docs/BONUS-EVIDENCE.md', fix: 'Open Ask Rovo and look for the ActPath EU AI Act agent.' }, () =>
      ({ ...info('This build includes the ActPath EU AI Act agent. Find it in Ask Rovo under Agents.'), moduleKey: SETUP_ROVO_AGENT })],
  ];
  const rows = await Promise.all(checks.map(([check, run]) => bounded(check, run, timeoutMs)));
  const fixCount = rows.filter(({ status }) => status === 'warning' || status === 'error').length;
  return { rows, fixCount };
}
