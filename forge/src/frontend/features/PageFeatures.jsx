// Extra features of the Confluence page panel, shown right under the verdict and above its actions. Each feature lives
// in its own file in this folder; add it here so the panel itself does not have to change.
import React, { useState } from 'react';
import { Stack } from '@forge/react';
import { RouteMap } from './RouteMap.jsx';
import { ShipVersion } from './ShipVersion.jsx';

/**
 * `result` is the classified answer on screen; `evidence` is the text it was read from ({ text?, linkedText?, hasLinkedWork }).
 * @param {{ state: any, result: any, evidence: any, saved: any, answers: any }} props
 */
export function PageFeatures(props) {
  return <Features key={JSON.stringify(props.answers)} {...props} />;
}

function Features({ state, result, evidence, saved, answers }) {
  const [version, setVersion] = useState(null);
  const shared = { state, result, evidence, answers };
  return (
    <Stack space="space.200">
      <RouteMap {...shared} kind="page" version={version} onClearVersion={() => setVersion(null)} />
      <ShipVersion {...shared} kind="page" saved={saved} version={version} onVersion={setVersion} />
    </Stack>
  );
}
