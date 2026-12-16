import { ActPathError } from './actpath.js';
import { INCIDENT_LABEL } from './legal/incident-clock.js';

/** Incident reports are linked process records, not descriptions of AI systems. */
export function refuseIncidentItem(issue) {
  if ((issue?.labels ?? []).includes(INCIDENT_LABEL)) {
    throw new ActPathError('This work item is an ActPath serious incident report. Run the AI Act check on the linked system instead.', 400, 'incident_item');
  }
}
