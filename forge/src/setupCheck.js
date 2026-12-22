import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { buildRequest, classify, warmUp } from './actpath.js';
import { asUserJira } from './jira.js';
import { normaliseSettings, SETTINGS_KEY } from './review.js';
import { needsConsent } from './rovo/caller.js';
import { connectionIds } from './twg/findings.js';
import { PERSISTED_QUERIES } from './twg/queries.js';

const DOCS = 'https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/';
const SUPPORT = 'https://github.com/maxprojects08-sys/actpath-forge/blob/main/SUPPORT.md';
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
  } catch (error) {
    // This page can be the first one a new admin opens. Atlassian shows its "Allow access" prompt only when this gets out.
    if (needsConsent(error)) throw error;
    return { ...check, ...fail(fix) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Is this site ready? Each check says what it found and, when something is missing, the next thing to do. `error` and
 * `warning` count as things to fix; `info` is good to know and never counts. `registerUrl` is where to go when all is well.
 */
export async function setupCheck({ accountId, registerUrl = null } = {}, { dependencies = {}, timeoutMs = 8000, now = Date.now } = {}) {
  const probe = { ...defaults, ...dependencies };
  const issue = Promise.resolve().then(probe.jira);
  const checks = [
    [{ id: 'backend', title: 'ActPath service', href: SUPPORT, link: 'Get help', fix: 'The service did not answer. Check again in a minute, or ask the app maintainer.' }, async () => {
      const start = now();
      if (!await probe.backend()) throw new Error('Backend did not respond');
      return ok(`The service answered in ${Math.max(0, now() - start)} ms.`);
    }],
    [{ id: 'classification', title: 'AI Act check', href: DOCS + 'README.md', link: 'How ActPath works', fix: 'A test description got no verdict. Check again, then ask the app maintainer for help.' }, async () => {
      const result = await probe.classification();
      if (result?.status !== 'classified' || !result.verdict?.label) throw new Error('No verdict returned');
      return ok('A test description got a verdict. Nothing was saved. Legal information, not legal advice.');
    }],
    [{ id: 'graph', title: 'Teamwork Graph', href: GRAPH_ADMIN, link: 'Open Atlassian Administration', fix: 'Ask an org admin to check the ActPath findings connector.' }, async () => {
      const { keyConfigured, connected } = await probe.graph();
      if (keyConfigured && connected) return ok('ActPath can read linked pages, and ActPath findings is connected.');
      const connect = 'An org admin connects ActPath findings in Atlassian Administration.';
      // Checks work without the connector: it only brings published results into Atlassian search and Rovo.
      if (keyConfigured) return info(`Optional: published results can also appear in Atlassian search and Rovo. ${connect}`);
      return warn(['ActPath cannot read linked pages yet. Ask the app maintainer to configure the linked-page query key.', ...(connected ? [] : [connect])].join(' '));
    }],
    [{ id: 'jira', title: 'Jira', href: '/issues/', link: 'Open Jira search', fix: 'ActPath could not read Jira for you. Open Jira and check that you can see a project with a work item.' }, async () => {
      if (await issue) return ok('ActPath can read a recent work item you can see.');
      return { ...warn('There is no work item you can see yet. Open the AI Act register and choose Create sample work items.'), ...(registerUrl ? { href: registerUrl, link: 'Open the AI Act register' } : {}) };
    }],
    [{ id: 'confluence', title: 'Confluence', href: '/wiki/', link: 'Open Confluence', fix: 'ActPath could not read Confluence for you. Open Confluence and check that you can see a page.' }, async () => {
      const status = await probe.confluence();
      if (status === 'read') return ok('ActPath can read a page you can see.');
      if (status === 'empty') return warn('There is no page you can see yet. Create one, then check again.');
      return info('ActPath cannot see Confluence from this page. If this site has Confluence, open a page there and choose EU AI Act check under its title.');
    }],
    [{ id: 'review', title: 'Review gate', href: DOCS + 'docs/REVIEW_GATE.md', link: 'How the review gate works', fix: 'ActPath could not read the settings below. Load this page again.' }, async () => {
      const settings = await probe.review();
      if (!settings.gateEnabled) return warn('The gate is off, so nothing waits for a review. Turn on the workflow gate below to try it.');
      if (!settings.requireIndependentReviewer) return ok('The gate is on, and people can review their own results on this site.');
      const sample = await issue.catch(() => null);
      if (accountId && sample?.fields?.reporter?.accountId === accountId) {
        return warn('You reported the latest work item, so you cannot review its result yourself. Ask a second person, or turn off Independent reviewer below if this is a site with one account.');
      }
      return info('Independent review is on: the person who reported the work item or saved the result cannot review it. On a site with one account, turn off Independent reviewer below.');
    }],
    [{ id: 'rovo', title: 'Rovo agent', href: DOCS + 'docs/BONUS-EVIDENCE.md', link: 'What the agent can do', fix: 'Open Ask Rovo and look for the ActPath EU AI Act agent.' }, () =>
      ({ ...info('This app includes the ActPath EU AI Act agent. Find it in Ask Rovo under Agents.'), moduleKey: SETUP_ROVO_AGENT })],
  ];
  const rows = await Promise.all(checks.map(([check, run]) => bounded(check, run, timeoutMs)));
  const fixCount = rows.filter(({ status }) => status === 'warning' || status === 'error').length;
  return { rows, fixCount, registerUrl };
}
