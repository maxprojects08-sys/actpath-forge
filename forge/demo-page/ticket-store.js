// The only work item this page has: the ticket on screen. The app's own code reads it through stand-ins/forge-api.js
// in the shape Jira would send.
let ticket = { key: 'DEMO-1', summary: '', description: '' };

export const openTicket = (next) => { ticket = next; };
export const openTicketKey = () => ticket.key;

/** Whether the app's request is about the ticket on screen, and not a "what if" of one of the panel's features. */
export const asksAboutOpenTicket = ({ description, as_of: asOf }) => !asOf && description === `${ticket.summary}\n\n${ticket.description}`.trim();

const paragraph = (text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] });

/** Jira's answer for GET /rest/api/3/issue/<key>, or null for any other key. */
export function jiraIssue(key) {
  if (key !== ticket.key) return null;
  return {
    id: '10001',
    key: ticket.key,
    fields: {
      summary: ticket.summary,
      description: { type: 'doc', version: 1, content: ticket.description.split('\n').map(paragraph) },
      labels: [],
      issuetype: { name: 'Task', subtask: false },
      project: { key: 'DEMO' },
    },
  };
}
