// What Jira itself knows about the work around a work item, for when Teamwork Graph does not return it.
//
// Teamwork Graph learns about new work items minutes after Jira has them, and now and then refuses every read for a
// while. A story whose meaning sits in its epic would then be screened without it: the sample hiring story comes out
// as Minimal risk instead of High-risk. So ActPath asks Jira, as the same user and with the read:jira-work scope the
// work item itself is read with. Nodes have the graph's own shape, so context.js reads both the same way.

import { route } from '@forge/api';
import { asUserJira } from '../jira.js';
import { PAGE_SIZE } from './queries.js';

const TIMEOUT_MS = 3000;
/** The same window the graph is asked for (COMMENT_WINDOW in context.js). */
const COMMENT_DAYS = 90;
const SITE = /^https:\/\/[a-z0-9-]+\.atlassian\.net\/?$/i;

/** Jira's answer, or null when it refuses or takes too long: linked context is a bonus and never blocks a check. */
async function read(path, body) {
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, TIMEOUT_MS, null); });
  const init = body ? { method: 'POST', body: JSON.stringify(body), headers: { Accept: 'application/json', 'Content-Type': 'application/json' } }
    : { headers: { Accept: 'application/json' } };
  const answer = asUserJira(path, init).then((response) => (response.ok ? response.json() : null)).catch(() => null);
  try { return await Promise.race([answer, late]); } finally { clearTimeout(timer); }
}

/** The `fallback` readers of gatherWorkItemContext for one work item ({ key, parentKey }). */
export function jiraFallback({ key, parentKey }, siteUrl) {
  const site = SITE.test(siteUrl ?? '') ? siteUrl.replace(/\/$/, '') : null;
  return {
    relatedWorkItems: async () => {
      const [parent, others] = await Promise.all([
        // Read directly: Jira's search can be a few seconds behind for a parent that was just created.
        parentKey ? read(route`/rest/api/3/issue/${parentKey}?fields=summary,description`) : null,
        read(route`/rest/api/3/search/jql`, {
          jql: `issue in linkedIssues("${key}") OR parent = "${key}" ORDER BY created DESC`, fields: ['summary', 'description'], maxResults: PAGE_SIZE,
        }),
      ]);
      return [parent, ...(others?.issues ?? [])].filter((issue) => issue?.key).map((issue) => ({
        key: issue.key, summary: issue.fields?.summary, description: issue.fields?.description, webUrl: site && `${site}/browse/${issue.key}`,
      }));
    },
    comments: async () => {
      const answer = await read(route`/rest/api/3/issue/${key}/comment?orderBy=-created&maxResults=${PAGE_SIZE}`);
      const since = Date.now() - COMMENT_DAYS * 86_400_000;
      // A verdict quotes its evidence and can be saved where everyone reads it, so restricted comments stay out.
      return (answer?.comments ?? []).filter(({ created, visibility, jsdPublic }) => Date.parse(created) >= since && !visibility && jsdPublic !== false)
        .map(({ id, body }) => ({ id, content: body }));
    },
  };
}
