// Extra features of the Jira issue panel, shown under the verdict and its actions. Each feature lives in
// its own file in this folder; add it here so the panel itself does not have to change.
import React, { useState } from 'react';
import { Stack } from '@forge/react';
import { GraphImpact } from './GraphImpact.jsx';
import { RouteMap } from './RouteMap.jsx';
import { ShipVersion } from './ShipVersion.jsx';

/**
 * `result` is the classified answer on screen; `evidence` is the text it was read from ({ text?, linkedText?, hasLinkedWork }).
 * `canComment` is false where nothing can be posted to the work item (the demo page). `onVersion` hears which version is
 * chosen, or null.
 * @param {{ state: any, result: any, evidence: any, saved: any, answers: any, graphSnapshot?: string, canComment?: boolean, onVersion?: (version: any) => void }} props
 */
export function IssueFeatures(props) {
  // A new answer or new linked context is a new verdict: nothing chosen or computed for the old one may stay on screen.
  return <Features key={JSON.stringify([props.answers, props.graphSnapshot])} {...props} />;
}

/** @param {{ state: any, result: any, evidence: any, saved: any, answers: any, graphSnapshot?: string, canComment?: boolean, onVersion?: (version: any) => void }} props */
function Features({ state, result, evidence, saved, answers, graphSnapshot, canComment, onVersion }) {
  const [version, setVersion] = useState(null);
  const choose = (next) => { setVersion(next); onVersion?.(next); };
  // Linked work that Teamwork Graph did not have yet was read from Jira itself, so the graph gets no credit for it.
  const fromJira = (state?.response?.graph?.context?.used ?? []).some(({ via }) => via === 'jira');
  const shared = { state, result, evidence: evidence && { ...evidence, fromJira }, answers };
  return (
    <Stack space="space.200">
      <RouteMap {...shared} kind="issue" version={version} onClearVersion={() => choose(null)} />
      <ShipVersion {...shared} kind="issue" saved={saved} graphSnapshot={graphSnapshot} version={version} onVersion={choose} canComment={canComment} />
      <GraphImpact {...shared} graphSnapshot={graphSnapshot} fromJira={fromJira} />
    </Stack>
  );
}
