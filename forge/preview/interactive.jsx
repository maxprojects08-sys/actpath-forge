import React from 'react';
import { createRoot } from 'react-dom/client';
import { Heading, Stack, Text } from '@forge/react';
import { GuidedTour } from '../src/frontend/components/GuidedTour.jsx';
import { SettingsView } from '../src/frontend/settings.jsx';
import { JiraCoverage } from '../src/frontend/components/JiraCoverage.jsx';
import { VerdictTrace } from '../src/frontend/components/VerdictTrace.jsx';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';
import { actionScreens } from './actions.jsx';
import { featureScreens } from './features.jsx';
import { panelScreens } from './panels.jsx';
import highRisk from '../test/fixtures/classified-high-risk.json';
import roleCheck from '../test/fixtures/needs-input-role.json';

const mount = document.querySelector('main');
const state = mount.dataset.state;
const ok = (fields) => async () => ({ ok: true, ...fields });
const readiness = {
  fixCount: 1,
  rows: [
    { id: 'classification', status: 'ok', title: 'Sample classification', message: 'The engine returned a verdict for the sample. Legal information, not legal advice.', href: '#sample' },
    { id: 'graph', status: 'warning', title: 'Teamwork Graph', message: 'An org admin connects ActPath findings in Atlassian Administration.', href: 'https://admin.atlassian.com/' },
  ],
};
const screens = {
  ...featureScreens,
  ...panelScreens,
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
  settings: <SettingsView settings={{ gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true }} onSave={ok({})} />,
  'setup-check': <SettingsView settings={{ gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true }} onSave={ok({})} checkSetup={ok(readiness)} />,
  'jira-coverage': <JiraCoverage invoke={ok({
    issues: [{ key: 'AI-12', summary: 'Review the customer-support chatbot', url: '/browse/AI-12' }],
    hasMore: true, remainingEstimate: 12, searchUrl: '/issues/', terms: ['AI', 'chatbot', 'KI', 'IA'],
  })} />,
  ...actionScreens,
};

createRoot(mount).render(panelScreens[state] ?? (
  <Stack space="space.200">
    <Heading as="h1" size="medium">{state === 'settings' ? 'ActPath settings' : 'EU AI Act check'}</Heading>
    {screens[state]}
  </Stack>
));
