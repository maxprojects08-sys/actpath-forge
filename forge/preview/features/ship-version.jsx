// Preview screens of "Find a version you can ship". The search itself runs here for real, on answers of the ActPath
// engine recorded for these texts (test/fixtures/ship-version-*.json); only the network is left out.
import React, { useEffect, useState } from 'react';
import { Inline, Stack, Text } from '@forge/react';
import { ShipVersion } from '../../src/frontend/features/ShipVersion.jsx';
import { ShipVerdict } from '../../src/frontend/features/ShipCard.jsx';
import { verdictLine } from '../../src/frontend/features/lines.js';
import { findVersions } from '../../src/shipversion/search.js';
import hiring from '../../test/fixtures/ship-version-hiring.json';
import cvRanking from '../../test/fixtures/ship-version-cv-ranking.json';
import webcam from '../../test/fixtures/ship-version-webcam.json';

const replay = (recorded) => async (request) => {
  const answer = recorded.answers.find((one) => JSON.stringify(one.request) === JSON.stringify(request));
  if (!answer) throw new Error(`No recorded answer for ${JSON.stringify(request)}`);
  return answer.result;
};
const search = async (recorded, changed = (found) => found) => ({ ok: true, before: recorded.result, ...changed(await findVersions({
  title: recorded.title, description: recorded.request.description, result: recorded.result, request: recorded.request, run: replay(recorded),
})) });

/** The work item the panel stands on, then the feature. `started` presses the first button, for screens that begin after the search. */
function Screen({ recorded, invoke = () => search(recorded), started = false }) {
  const [version, setVersion] = useState(null);
  const line = verdictLine(recorded.result);
  useEffect(() => { if (started) [...document.querySelectorAll('button')].find((button) => button.textContent === 'Find a version you can ship')?.click(); }, [started]);
  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Text weight="medium">{recorded.title}</Text>
        <Text>{recorded.body}</Text>
        <Inline><ShipVerdict line={line} /></Inline>
      </Stack>
      <ShipVersion kind="issue" result={recorded.result} evidence={{ text: recorded.request.description }} answers={{ role: recorded.request.role }}
        version={version} onVersion={setVersion} invoke={invoke} />
    </Stack>
  );
}

const saved = async (key) => (key === 'shipVersions' ? search(webcam) : { ok: true, commentId: '10042', issueKey: 'AI-7', already: false });

export const screens = {
  'ship-version-closed-banned': <Screen recorded={webcam} />,
  'ship-version-closed-high-risk': <Screen recorded={cvRanking} />,
  'ship-version-checking': <Screen recorded={webcam} invoke={() => new Promise(() => {})} />,
  'ship-version-found': <Screen recorded={webcam} />,
  'ship-version-found-high-risk': <Screen recorded={cvRanking} />,
  'ship-version-found-builder': <Screen recorded={hiring} />,
  'ship-version-what-does-not-help': <Screen recorded={cvRanking} started />,
  'ship-version-nothing-found': <Screen recorded={webcam} invoke={() => search(webcam, ({ versions, ...found }) => ({ ...found, status: 'nothing', versions: [], noBetter: versions }))} />,
  'ship-version-linked': <Screen recorded={webcam} invoke={async () => ({ ok: true, before: webcam.result, status: 'linked', source: { label: 'Parent epic', quote: 'how engaged, bored or stressed they look' }, versions: [], noHelp: [] })} />,
  'ship-version-saved': <Screen recorded={webcam} invoke={saved} started />,
};
