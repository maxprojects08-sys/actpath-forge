import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Heading, Stack, Text } from '@forge/react';
import { GuidedTour } from '../src/frontend/components/GuidedTour.jsx';
import { ReviewBox } from '../src/frontend/components/ReviewBox.jsx';
import { IncidentClock } from '../src/frontend/components/IncidentClock.jsx';
import { CompliancePlan } from '../src/frontend/components/CompliancePlan.jsx';
import { DossierButton } from '../src/frontend/components/DossierButton.jsx';
import { FriaButton } from '../src/frontend/components/FriaButton.jsx';
import { DecisionLog } from '../src/frontend/components/DecisionLog.jsx';
import { SettingsView } from '../src/frontend/settings.jsx';
import { GraphContext } from '../src/frontend/components/GraphContext.jsx';
import { JiraCoverage } from '../src/frontend/components/JiraCoverage.jsx';
import { VerdictTrace } from '../src/frontend/components/VerdictTrace.jsx';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';
import { featureScreens } from './features.jsx';
import { registerScreens } from './register.jsx';
import highRisk from '../test/fixtures/classified-high-risk.json';
import roleCheck from '../test/fixtures/needs-input-role.json';

const mount = document.querySelector('main');
const state = mount.dataset.state;
const ok = (fields) => async () => ({ ok: true, ...fields });
const review = (status, fields = {}) => (
  <ReviewBox invoke={ok({ status, gated: true, ...fields })} />
);
const incidentSaved = { riskLabel: 'HIGH-RISK', role: 'provider' };
const readiness = {
  fixCount: 1,
  rows: [
    { id: 'classification', status: 'ok', title: 'Sample classification', message: 'The engine returned a verdict for the sample. Legal information, not legal advice.', href: '#sample' },
    { id: 'graph', status: 'warning', title: 'Teamwork Graph', message: 'An org admin connects ActPath findings in Atlassian Administration.', href: 'https://admin.atlassian.com/' },
  ],
};
function GraphPartialPreview() {
  const [complete, setComplete] = useState(false);
  return <GraphContext canPublish={false} inCheck initial={{
    status: 'ok',
    summary: complete ? 'Used 1 related work item and 1 linked Confluence page from Teamwork Graph.' : 'Used 1 related work item from Teamwork Graph.',
    used: [{ id: 'relatedWorkItems' }],
    sources: [
      { id: 'relatedWorkItems', label: 'Related work items', status: 'ok' },
      { id: 'linkedConfluencePages', label: 'Linked Confluence pages', status: complete ? 'ok' : 'error' },
    ],
  }} onRecheck={() => setComplete(true)} />;
}
const screens = {
  ...featureScreens,
  ...registerScreens,
  'verdict-trace': (
    <Stack space="space.150">
      <Text weight="medium">{highRisk.system.title}</Text>
      <Text>{highRisk.verdict.plain_label}</Text>
      <VerdictTrace result={highRisk}
        history={[{ question: roleCheck.question.question, option: roleCheck.question.options.find((item) => item.value === highRisk.system.role) }]}
        graph={{ context: { used: [{ label: 'Comments', count: 1 }] } }}
        description={`Ranking service\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: ${highRisk.verdict.triggers[0].quote}`} />
      <Text size="small">{highRisk.disclaimer}</Text>
    </Stack>
  ),
  'guided-tour': <GuidedTour invoke={ok({ dismissed: false, step: 0 })} />,
  'graph-partial': <GraphPartialPreview />,
  stale: review({ state: 'stale', reason: 'The work item changed after the review.' }),
  reviewed: review({ state: 'reviewed' }, { review: { reviewer: 'demo', reviewedAt: '2026-12-14', independent: true } }),
  'review-blocked': review({ state: 'unreviewed' }, { problem: { message: 'Someone else must review this result.' } }),
  'plan-preview': <CompliancePlan answers={{}} invoke={ok({ plan: { toCreate: 1, items: [{ dutyId: 'human_oversight', summary: 'Plan human oversight' }] } })} />,
  dossier: <DossierButton answers={{}} invoke={ok({ created: true, url: '#dossier', title: 'System dossier draft', points: 1, prefilled: 0, related: 0, toComplete: 1, fingerprint: 'demo' })} />,
  fria: <FriaButton saved={{ riskLabel: 'HIGH-RISK', role: 'deployer', annexIiiPoints: '5(b)', friaEligible: true }} invoke={ok({ created: true, url: '#fria', title: 'AI Act FRIA: Credit assessment' })} />,
  'decision-log-verified': <DecisionLog invoke={ok({ status: 'intact', findings: ['The saved result matches the decision log.'] })} />,
  'decision-log-broken': <DecisionLog invoke={ok({ status: 'broken', findings: ['An entry differs from its stored hash.'] })} />,
  settings: <SettingsView settings={{ gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true }} onSave={ok({})} />,
  'setup-check': <SettingsView settings={{ gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true }} onSave={ok({})} checkSetup={ok(readiness)} />,
  'incident-clock': <IncidentClock saved={incidentSaved} invoke={ok({ today: '2026-12-16', appliesFrom: '2027-12-02', reports: [
    { key: 'PLAT-33550', dueDate: '2026-12-25', practice: true, done: false },
    { key: 'PLAT-33551', dueDate: '2026-12-15', practice: true, done: false },
    { key: 'PLAT-33552', dueDate: '2026-12-14', practice: true, done: true },
  ] })} />,
  'jira-coverage': <JiraCoverage invoke={ok({
    issues: [{ key: 'AI-12', summary: 'Review the customer-support chatbot', url: '/browse/AI-12' }],
    hasMore: true, remainingEstimate: 12, searchUrl: '/issues/', terms: ['AI', 'chatbot', 'KI', 'IA'],
  })} />,
};

createRoot(mount).render(
  <Stack space="space.200">
    <Heading as="h1" size="medium">{state === 'settings' ? 'ActPath settings' : state.startsWith('register') ? 'AI Act register' : 'EU AI Act check'}</Heading>
    {screens[state]}
  </Stack>,
);
