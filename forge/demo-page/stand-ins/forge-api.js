// What the app's server code gets from @forge/api on the web page: the open ticket and the example backlog instead of
// Jira, the browser's fetch for the ActPath service, and a Teamwork Graph that knows the example's own linked work item.
// Every other address answers "not found".
import { BACKLOG } from '../backlog.js';
import { jiraIssue, linkedWork, searchWork } from '../ticket-store.js';
import { askService } from '../service.js';

const GRAPH_FIELDS = ['jiraWorkItemComments', 'jiraWorkItemGoals', 'jiraWorkItemDevelopmentArtifacts', 'customQuery'];
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const route = (strings, ...values) => strings.reduce((path, part, i) => path + part + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
export const fetch = askService;

async function requestJira(path, { method = 'GET', body } = {}) {
  if (method === 'POST' && path === '/rest/api/3/search/jql') return reply(200, { issues: searchWork(JSON.parse(body).jql) });
  if (method === 'POST' && path === '/rest/api/3/search/approximate-count') return reply(200, { count: BACKLOG.length });
  const key = method === 'GET' ? /^\/rest\/api\/3\/issue\/([^/?]+)(?:\?|$)/.exec(path)?.[1] : null;
  const issue = key ? jiraIssue(key) : null;
  return issue ? reply(200, issue) : reply(404, { errorMessages: ['This page has no Jira site.'] });
}
const requestConfluence = async () => reply(404, { message: 'This page has no Confluence site.' });
const requestTeamworkGraph = async () => ({
  data: {
    ...Object.fromEntries(GRAPH_FIELDS.map((field) => [field, { edges: [] }])),
    jiraWorkItemHierarchy: { edges: linkedWork().map(({ key, summary, description }) => ({ node: { __typename: 'JiraWorkItem', id: key, key, summary, description } })) },
  },
});

const requests = { requestJira, requestConfluence, requestTeamworkGraph };
export default { asUser: () => requests, asApp: () => requests };
