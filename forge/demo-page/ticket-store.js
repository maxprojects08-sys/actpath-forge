// The work items this page has: the ticket on screen, for some examples the work item it is linked to, and the example
// backlog. The app's own code reads them through stand-ins/forge-api.js in the shape Jira and Teamwork Graph would send.
import { BACKLOG } from './backlog.js';
import { EPICS } from './tickets.js';

let ticket = { key: 'DEMO-1', summary: '', description: '' };

export const openTicket = (next) => { ticket = next; };
export const openTicketKey = () => ticket.key;

const paragraph = (text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] });
const doc = (text) => ({ type: 'doc', version: 1, content: text.split('\n').map(paragraph) });

/** Jira's answer for GET /rest/api/3/issue/<key>, or null for any other key. */
export function jiraIssue(key) {
  if (key !== ticket.key) return null;
  return {
    id: '10001',
    key: ticket.key,
    fields: {
      summary: ticket.summary,
      description: doc(ticket.description),
      labels: [],
      issuetype: { name: 'Task', subtask: false },
      project: { key: 'DEMO' },
      ...(ticket.linked ? { parent: { key: ticket.linked.key } } : {}),
    },
  };
}

/** Where this page opens the work item behind a Jira path such as /browse/HR-78, or null when it does not have it. */
export function opensHere(path) {
  const item = [...BACKLOG, ...EPICS].find(({ key }) => path === `/browse/${key}`);
  return item ? `#${item.id}` : null;
}

/** The open ticket's linked work, as a list: { key, type, summary, description }. */
export const linkedWork = () => (ticket.linked ? [ticket.linked] : []);

/**
 * The work items that Jira's search would find: the ones whose keys it asks for, or the example backlog for the search by
 * words of the X-ray (src/xray/search.js). The X-ray reads every text again itself, so it does not need fewer.
 */
export function searchWork(jql) {
  const keys = /\bkey in \(([^)]*)\)/i.exec(jql)?.[1].split(/,\s*/);
  const found = keys ? [...linkedWork(), ...BACKLOG].filter(({ key }) => keys.includes(key)) : jql.includes('text ~') ? BACKLOG : [];
  return found.map(({ key, type = 'Task', summary, description }) => ({ key, fields: { summary, description: doc(description), labels: [], issuetype: { name: type } } }));
}
