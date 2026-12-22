// Extra features of the Jira issue panel, shown right under the verdict and above its actions. Each feature lives in
// its own file in this folder; add it here so the panel itself does not have to change.
import React, { useState } from 'react';
import { Stack } from '@forge/react';
import { GraphImpact } from './GraphImpact.jsx';
import { RouteMap } from './RouteMap.jsx';
import { ShipVersion } from './ShipVersion.jsx';

/**
 * `result` is the classified answer on screen; `evidence` is the text it was read from ({ text?, linkedText?, hasLinkedWork }).
 * @param {{ state: any, result: any, evidence: any, saved: any, answers: any, graphSnapshot?: string }} props
 */
export function IssueFeatures(props) {
  // A new answer or new linked context is a new verdict: nothing chosen or computed for the old one may stay on screen.
  return <Features key={JSON.stringify([props.answers, props.graphSnapshot])} {...props} />;
}

/** @param {{ state: any, result: any, evidence: any, saved: any, answers: any, graphSnapshot?: string }} props */
function Features({ state, result, evidence, saved, answers, graphSnapshot }) {
  const [version, setVersion] = useState(null);
  // Linked work that Teamwork Graph did not have yet was read from Jira itself, so the graph gets no credit for it.
  const fromJira = (state?.response?.graph?.context?.used ?? []).some(({ via }) => via === 'jira');
  const shared = { state, result, evidence: evidence && { ...evidence, fromJira }, answers };
  return (
    <Stack space="space.200">
      <RouteMap {...shared} kind="issue" version={version} onClearVersion={() => setVersion(null)} />
      <ShipVersion {...shared} kind="issue" saved={saved} graphSnapshot={graphSnapshot} version={version} onVersion={setVersion} />
      <GraphImpact {...shared} graphSnapshot={graphSnapshot} fromJira={fromJira} />
    </Stack>
  );
}
