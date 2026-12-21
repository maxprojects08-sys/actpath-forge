// The AI Act register in every load state, by preview name: the props of `RegisterView`. The systems are invented.
import { bridgeErrorResponse } from '../src/frontend/components/model.js';

const timedOut = bridgeErrorResponse(new Error('Function timed out'));
const settings = { gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true };
const JQL = 'aiActRisk IS NOT EMPTY ORDER BY aiActNextDeadline ASC, updated DESC';
const CQL = 'type = page AND label IN ("aiact-prohibited", "aiact-high-risk", "aiact-transparency", "aiact-minimal") ORDER BY lastmodified DESC';
const HIGH = [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 8 }];
const CHAT = [{ date: '2025-02-02', count: 1 }, { date: '2026-08-02', count: 2 }];
const MODEL = [{ date: '2025-02-02', count: 1 }, { date: '2025-08-02', count: 6 }];
const PRODUCT = [{ date: '2025-02-02', count: 1 }, { date: '2028-08-02', count: 12 }];

const issues = [
  { key: 'HR-12', summary: 'Rank incoming CVs for recruiters', status: 'In Progress', riskLabel: 'HIGH-RISK', role: 'deployer', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14', dutyDates: HIGH, review: { state: 'unreviewed' } },
  { key: 'CS-40', summary: 'Customer support chatbot on the help centre', status: 'In Review', riskLabel: 'TRANSPARENCY', role: 'provider', nextDeadline: null, classifiedOn: '2026-12-14', dutyDates: CHAT,
    stale: true, recheck: { status: 'classified', riskLabel: 'HIGH-RISK', changed: true }, review: { state: 'unreviewed' } },
  { key: 'OPS-7', summary: 'Spam filter for the shared inbox', status: 'Done', riskLabel: 'MINIMAL', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-13', dutyDates: [{ date: '2025-02-02', count: 1 }], review: { state: 'unreviewed' } },
];
const pages = [
  { id: '4128769', title: 'Agent wellbeing monitor', url: '#', riskLabel: 'PROHIBITED', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-14', dutyDates: [{ date: '2025-02-02', count: 2 }] },
  { id: '4063233', title: 'Candidate ranking service', url: '#', riskLabel: 'HIGH-RISK', role: 'deployer', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14', dutyDates: HIGH },
  { id: '4161537', title: 'Loan pre-approval scoring', url: '#', riskLabel: 'HIGH-RISK', role: 'provider', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14', dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 14 }] },
  { id: '4096001', title: 'Customer support assistant', url: '#', riskLabel: 'TRANSPARENCY', role: 'provider', nextDeadline: null, classifiedOn: '2026-12-14', dutyDates: CHAT },
  { id: '4030487', title: 'Meeting notes summariser', url: '#', riskLabel: 'MINIMAL', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-14', dutyDates: [{ date: '2025-02-02', count: 1 }] },
];
const register = (jira, confluence, more = {}) => ({
  ok: true, home: 'jira', gateSettings: settings,
  jira: Array.isArray(jira) ? { ok: true, jql: JQL, issues: jira } : jira,
  confluence: Array.isArray(confluence) ? { ok: true, cql: CQL, pages: confluence } : confluence,
  ...more,
});

// Many systems: most risk levels, long names, an edited text, a date that has passed, results from before the timeline, every kind of date.
const LEVELS = ['HIGH-RISK', 'TRANSPARENCY', 'MINIMAL', 'HIGH-RISK', 'NOT HIGH-RISK', 'MINIMAL', 'GPAI', 'MINIMAL'];
const NAMES = [
  'Rank incoming applications for warehouse shifts and flag the ones a recruiter should read first, with a short reason for every score that the candidate can ask for',
  'Answer returns questions in the shop', 'Route support tickets', 'Predict which tenants may fall behind with rent',
  'Turn free-text CVs into one standard form', 'Suggest reply templates', 'Shared text model for the product teams', 'Forecast demand for spare parts',
];
const SPECIAL = { 4: 'Read how agents feel from their voice on calls', 8: 'Safety sensor that stops the lift doors' };
const many = (count, make) => Array.from({ length: count }, (_, n) => {
  const riskLabel = n === 4 ? 'PROHIBITED' : LEVELS[n % LEVELS.length];
  const high = riskLabel === 'HIGH-RISK';
  return {
    riskLabel, plainLabel: n === 4 ? 'Potentially prohibited practice' : null, role: ['deployer', 'provider', null][n % 3],
    nextDeadline: n === 3 ? '2026-12-02' : n === 8 ? '2028-08-02' : high ? '2027-12-02' : null, classifiedOn: `2026-12-${String(1 + (n % 20)).padStart(2, '0')}`,
    dutyDates: n % 5 === 0 ? undefined : n === 8 ? PRODUCT : high ? HIGH : riskLabel === 'TRANSPARENCY' ? CHAT : riskLabel === 'GPAI' ? MODEL : [{ date: '2025-02-02', count: 1 }],
    stale: n % 13 === 6, recheck: n % 13 === 6 ? { status: 'classified', riskLabel, changed: false } : null, ...make(n, SPECIAL[n] ?? NAMES[n % NAMES.length]),
  };
});
const manyIssues = (count) => many(count, (n, summary) => ({
  key: `PLAT-${33500 + n}`, summary, status: ['To Do', 'In Progress', 'Done'][n % 3],
  review: { state: n % 13 === 6 ? 'stale' : ['unreviewed', 'reviewed', 'stale'][n % 3] },
}));
const manyPages = (count) => many(count, (n, title) => ({ id: String(5000000 + n), title: `${title} (${n + 1})`, url: '#' }));

export const registerStates = {
  register: { data: register(issues, pages, { home: 'confluence' }), loading: false },
  'register-jira': { data: register(issues, pages), loading: false },
  'register-filtered': { data: register(issues, pages), loading: false, openOn: 'action' },
  'register-one': { data: register(issues.slice(0, 1), []), loading: false },
  'register-many': { data: register(manyIssues(27), manyPages(13), { gateSettings: { ...settings, auditBinderEnabled: true } }), loading: false },
  // Cut at the limit of 25 pages. The browser test presses Tab through every link, so the other product stays short.
  'register-cut': { data: register(issues, manyPages(25)), loading: false },
  'register-empty': { data: register([], []), loading: false },
  'register-empty-confluence': { data: register([], [], { home: 'confluence' }), loading: false },
  'register-loading': { data: null, loading: true },
  'register-updating': { data: register(issues, pages), loading: true },
  'register-source-failed': { data: register(issues, { ok: false, code: 'site_error', retryable: true, error: 'HTTP 503' }), loading: false },
  'register-other-product': { data: register({ ok: false, code: 'other_product', link: '#', error: 'Open the AI Act register in Jira to see these.' }, pages, { home: 'confluence' }), loading: false },
  'register-not-refreshed': { data: register(issues, pages), loading: false, problem: timedOut },
  'register-failed': { data: timedOut, loading: false },
};

/** The register's parts that answer a click: how the browser runner reaches each one. The screens are in register.jsx. */
export const registerInteractive = {
  'register-export': { action: 'Export evidence (CSV)', ready: 'Evidence file ready' },
  'register-binder': { action: 'Download audit binder (PDF)', ready: 'Audit binder ready' },
  'register-timeline': { action: '2 Dec 2027', ready: '30 more than today' },
};
