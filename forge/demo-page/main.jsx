import React from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.js';
import { useClassification } from '../src/frontend/components/useClassification.js';
import { IssueClassification } from '../src/frontend/components/VerdictTrace.jsx';
import { IssueFeatures } from '../src/frontend/features/IssueFeatures.jsx';
import { DateWhatIf } from '../src/frontend/components/DateWhatIf.jsx';
import { openTicket } from './ticket-store.js';
import { TICKETS } from './tickets.js';

function Panel() {
  const state = useClassification('classifyIssue', { warmUp: false });
  const graphSnapshot = state.response?.graph?.snapshot;
  return <>
    <IssueClassification state={state} extraActions={null} features={({ result, evidence }) => (
      <IssueFeatures state={state} result={result} evidence={evidence} saved={null} answers={state.answers} graphSnapshot={graphSnapshot} />
    )} />
    {state.view.kind === 'result' ? <DateWhatIf answers={state.answers} graphSnapshot={graphSnapshot} /> : null}
  </>;
}
openTicket(TICKETS[0]);
createRoot(document.querySelector('#app')).render(<Panel />);
