// Extra features of the AI Act register (Jira and Confluence global pages), shown at the very top, also while the
// register is still empty. Each feature lives in its own file in this folder; add it here so the register itself does
// not have to change.
import React from 'react';
import { Stack } from '@forge/react';
import { BeatTheLaw } from './BeatTheLaw.jsx';
import { Xray } from './Xray.jsx';

/**
 * `data` is the loaded register ({ home, jira, confluence, gateSettings }); `onReload` loads it again.
 * @param {{ data: any, risk: string | null, onReload: () => void }} props
 */
export function RegisterFeatures({ data, risk, onReload }) {
  // A filtered register is a focused view: only the list matters there.
  if (risk) return null;
  return (
    <Stack space="space.200">
      {data?.home === 'confluence' ? null : <Xray data={data} onReload={onReload} />}
      <BeatTheLaw data={data} />
    </Stack>
  );
}
