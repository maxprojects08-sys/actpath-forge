// The whole Jira and Confluence panels, as the products show them: the real panel code with recorded engine answers
// behind a mock bridge. By the names in panel-states.js. "Save" and "Mark reviewed" work, so the header can be seen
// to follow them.
import React, { useEffect } from 'react';
import { IssuePanel } from '../src/frontend/issue-panel.jsx';
import { PagePanel } from '../src/frontend/page-panel.jsx';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';
import highRisk from '../test/fixtures/classified-high-risk.json';
import roleCheck from '../test/fixtures/needs-input-role.json';
import { cases } from '../engine/native-oracle.json';
import { answers } from '../demo-page/saved-answers.json';

const recorded = (id) => {
  const { body, result } = cases.find((item) => item.id === id);
  return { text: body.description, result: result.body ?? result };
};
// A provider's answer with every duty, as the panel asks for it, recorded for the demo page.
const provider = answers.map(({ request, response }) => ({ text: request.description, result: response }))
  .find(({ result }) => result.verdict?.label === 'HIGH-RISK' && result.system.role === 'provider');
const ranking = {
  title: 'Candidate ranking service',
  text: 'Candidate ranking service\n\nWe use an AI service that ranks job applicants and filters CVs for our HR team, so recruiters see the strongest CVs first.',
  result: highRisk,
};
const dutyDates = (result) => {
  const dates = new Map();
  for (const duty of result.duties) dates.set(duty.applies_from, (dates.get(duty.applies_from) ?? 0) + 1);
  return result.deadlines?.map((group) => ({ date: group.date, count: group.duty_count })) ?? [...dates].map(([date, count]) => ({ date, count }));
};
const property = (result, fields = {}) => ({
  riskLabel: result.verdict.label, plainLabel: result.verdict.plain_label, role: result.system.role, classifiedOn: '2026-12-14',
  evaluatedAsOf: result.provenance.as_of, nextDeadline: result.next_deadline?.date ?? null,
  dutyCount: result.duty_count, dutyDates: dutyDates(result), annexIiiPoints: result.system.annex_iii_points.map((point) => point.point_code).join(', ') || null,
  articles: result.duties.map((duty) => duty.article), reviewState: /HIGH|PROHIBITED/.test(result.verdict.label) ? 'needed' : 'not-required', ...fields,
});
const context = {
  status: 'ok', summary: 'Used 1 comment and 1 linked Confluence page from Teamwork Graph.',
  used: [{ id: 'comments', label: 'Comments', count: 1, refs: ['10001'] }, { id: 'linkedConfluencePages', label: 'Linked Confluence pages', count: 1, refs: ['Candidate ranking model spec'] }],
  sources: [{ id: 'comments', label: 'Comments', status: 'ok' }, { id: 'linkedConfluencePages', label: 'Linked Confluence pages', status: 'ok' }, { id: 'goals', label: 'Goals', status: 'empty' }],
};
const withContext = (text) => `${text}\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: HR makes the final decision on every candidate.\n- Linked Confluence pages: Candidate ranking model spec`;
const planItems = (result) => result.duties.map((duty) => ({
  dutyId: duty.id, summary: `AI Act: ${duty.title} (${duty.article})`, title: duty.title, article: duty.article, url: duty.eurlex_url,
  appliesFrom: duty.applies_from, alreadyApplies: duty.in_force, existingKey: null,
}));

/**
 * Answers the resolver calls of one panel. `screen` is { text, result, title?, saved?, freshness?, graph?, checking? };
 * `checking` replaces the answer to the check.
 */
function bridge({ text, result, title, saved = null, freshness = null, graph = false, checking }) {
  let stored = saved;
  let reviewed = false;
  const check = () => checking ?? ({ ok: true, title, pageId: '4063233', issueKey: 'HR-12', result, notices: [], request: { description: graph ? withContext(text) : text },
    graph: graph ? { used: 2, snapshot: 'preview', context } : undefined });
  const save = (label) => { stored = property(result, { classifiedOn: '2026-12-22' }); return { ok: true, result, saved: { label, property: stored, commentId: '10001' } }; };
  const replies = {
    warmUp: () => ({ ok: true }),
    tourState: () => ({ ok: true, dismissed: true }),
    classifyIssue: check,
    classifyPage: check,
    issueState: () => ({ ok: true, issueKey: 'HR-12', saved: stored, freshness }),
    pageState: () => ({ ok: true, pageId: '4063233', saved: stored, freshness }),
    saveIssue: () => save('aiact-high-risk'),
    savePage: () => save('aiact-high-risk'),
    planPreview: ({ onlyExisting } = {}) => ({ ok: true, plan: onlyExisting ? null : { items: planItems(result), toCreate: result.duties.length, alreadyPlanned: 0 } }),
    planCreate: () => ({ ok: true, plan: { items: planItems(result), toCreate: 0, alreadyPlanned: 0, created: result.duties.map((duty, index) => ({ key: `HR-${20 + index}`, dutyId: duty.id })) } }),
    reviewState: () => ({ ok: true, gated: true, status: { state: reviewed ? 'reviewed' : 'unreviewed' }, review: reviewed ? { reviewer: 'demo', reviewedAt: '2026-12-22', independent: true } : null }),
    markReviewed: () => { reviewed = true; return { ok: true, status: { state: 'reviewed' } }; },
    incidentState: () => ({ ok: true, today: '2026-12-22', appliesFrom: '2027-12-02', reports: [] }),
    verifyDecisions: () => ({ ok: true, status: 'intact', findings: ['The saved result matches the decision log.'] }),
    graphContext: () => context,
    publishFinding: () => ({ status: 'ok', publication: { published: false, reason: 'not_connected', connections: 0 } }),
    createDossier: () => ({ ok: true, created: true, url: '#dossier', title: `AI Act dossier: ${title}`, required: true, points: 23, prefilled: 1, related: 6, toComplete: 16, fingerprint: 'preview' }),
    createFria: () => ({ ok: true, created: true, url: '#fria', title: `AI Act FRIA: ${title}` }),
  };
  return async (key, payload) => (replies[key] ? replies[key](payload) : { ok: false, code: 'invalid_request', error: `No preview answer for ${key}` });
}

/** One panel with its bridge. `tab` opens that tab once it is there, the way a user does: with a click. */
function Screen({ panel: Panel, tab, ...screen }) {
  // Before the panel's first call, and only once: the mock bridge remembers what was saved.
  React.useState(() => { globalThis.__invoke = bridge(screen); globalThis.__rovo = () => {}; });
  useEffect(() => {
    if (!tab) return undefined;
    const timer = setInterval(() => {
      const found = [...document.querySelectorAll('[role=tab]')].find((node) => node.textContent.trim().startsWith(tab));
      if (found) { clearInterval(timer); found.click(); }
    }, 50);
    return () => clearInterval(timer);
  }, [tab]);
  return <Panel />;
}

const saved = property(highRisk);
export const panelScreens = {
  'jira-panel': <Screen panel={IssuePanel} {...ranking} graph />,
  'jira-panel-opening': <Screen panel={IssuePanel} {...ranking} saved={saved} checking={new Promise(() => {})} />,
  'jira-panel-saved': <Screen panel={IssuePanel} {...ranking} graph saved={saved} />,
  'jira-panel-after-save': <Screen panel={IssuePanel} {...ranking} graph />,
  'jira-panel-plan': <Screen panel={IssuePanel} {...ranking} graph />,
  'jira-panel-changed': <Screen panel={IssuePanel} {...ranking} saved={{ ...saved, riskLabel: 'MINIMAL', plainLabel: null, classifiedOn: '2026-12-01', reviewState: 'not-required' }} />,
  'jira-panel-stale': <Screen panel={IssuePanel} {...ranking} saved={{ ...saved, reviewState: 'stale' }} freshness={{ stale: true, recheck: { status: 'classified', changed: false, riskLabel: 'HIGH-RISK' } }} />,
  'jira-panel-provider': <Screen panel={IssuePanel} {...provider} />,
  'jira-panel-prohibited': <Screen panel={IssuePanel} {...recorded('spike-5')} saved={property(recorded('spike-5').result)} />,
  'jira-panel-offline': <Screen panel={IssuePanel} {...ranking} saved={saved} checking={{ ok: false, code: 'api_server', retryable: true, error: 'The ActPath API did not answer in time.' }} />,
  'jira-panel-question': <Screen panel={IssuePanel} text={ranking.text} result={roleCheck} graph />,
  'jira-panel-prohibited-why': <Screen panel={IssuePanel} tab="Why" {...recorded('spike-5')} />,
  'jira-panel-why': <Screen panel={IssuePanel} tab="Why" {...ranking} graph />,
  'jira-panel-review': <Screen panel={IssuePanel} tab="Review" {...ranking} saved={saved} />,
  'jira-panel-linked': <Screen panel={IssuePanel} tab="Linked work" {...ranking} graph saved={saved} />,
  'confluence-panel': <Screen panel={PagePanel} {...ranking} />,
  'confluence-panel-saved': <Screen panel={PagePanel} {...ranking} saved={saved} />,
  'confluence-panel-documents': <Screen panel={PagePanel} tab="Documents" {...ranking} saved={{ ...saved, friaEligible: true }} />,
  'confluence-panel-log': <Screen panel={PagePanel} tab="Log" {...ranking} saved={saved} />,
};
