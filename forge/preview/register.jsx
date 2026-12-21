// Preview screens of the register's parts that answer a click, by the names in register-states.js.
import React from 'react';
import { AuditBinder } from '../src/frontend/components/AuditBinder.jsx';
import { ExportEvidence } from '../src/frontend/components/ExportEvidence.jsx';
import { LawTimeline } from '../src/frontend/components/LawTimeline.jsx';
import { registerRows } from '../src/frontend/components/registerModel.js';
import { registerStates } from './register-states.js';

const { data } = registerStates['register-jira'];
const today = new Date().toISOString().slice(0, 10);
const answer = (fields) => async () => ({ ok: true, minutes: 10, ...fields });
const stay = () => {};

export const registerScreens = {
  'register-export': (
    <ExportEvidence scope="all 8 systems" open={stay} binder={<AuditBinder jira={data.jira} confluence={data.confluence} />}
      invoke={answer({ rows: 8, url: '#evidence', filename: 'actpath-ai-act-evidence-2026-12-14.csv' })} />
  ),
  'register-binder': <AuditBinder jira={data.jira} confluence={data.confluence} open={stay} invoke={answer({ url: '#binder', filename: 'actpath-audit-binder-2026-12-14.pdf' })} />,
  'register-timeline': <LawTimeline rows={registerRows(data, today)} today={today} />,
};
