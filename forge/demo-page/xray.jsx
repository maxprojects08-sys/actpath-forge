import React from 'react';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { BACKLOG } from './backlog.js';
import { BacklogWall } from './backlog-wall.jsx';

export function XrayStand({ heard }) {
  return (
    <>
      <h1>What AI is hiding in this backlog?</h1>
      <p className="lead">{BACKLOG.length} work items of a made-up web shop. Which ones need a sign?</p>
      <BacklogWall heard={heard} />
      {/* On a small screen, where the names of the work items have no room */}
      <p className="key">{Object.keys(heard.results).length ? 'Each sign opens its ticket.' : 'Each dot is a work item.'}</p>
    </>
  );
}
/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
export function BacklogXray({ hidden, invoke }) {
  return (
    <section className="feature xray" aria-label="Backlog X-ray" hidden={hidden}>
      <Xray invoke={invoke} onReload={() => {}} canSave={false} />
      <p className="note">The answers are live. In the installed app, the X-ray is at the top of the AI Act register. It searches every work item you can see and can add what it finds to the register.</p>
    </section>
  );
}
