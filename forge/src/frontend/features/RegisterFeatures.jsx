// Extra features of the AI Act register (Jira and Confluence global pages), shown at the very top, also while the
// register is still empty. Each feature lives in its own file in this folder; add it here so the register itself does
// not have to change.
import React from 'react';
import { BeatTheLaw } from './BeatTheLaw.jsx';
import { Xray } from './Xray.jsx';

/**
 * `data` is the loaded register ({ home, jira, confluence, gateSettings }); `onReload` loads it again; `startHere` says
 * that the page offers sample work items below. A register filtered by risk is a focused view, so the features hide. They
 * stay mounted: a run of the X-ray or a round of the quiz is still there when the filter goes.
 * @param {{ data: any, risk: string | null, startHere?: boolean, onReload: () => void }} props
 */
export function RegisterFeatures({ data, risk, startHere = false, onReload }) {
  const hidden = Boolean(risk);
  return (
    <>
      {data?.home === 'confluence' ? null : <Xray data={data} hidden={hidden} startHere={startHere} onReload={onReload} />}
      <BeatTheLaw data={data} hidden={hidden} />
    </>
  );
}
