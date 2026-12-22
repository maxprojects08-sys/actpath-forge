// Who calls a Rovo or MCP action, and on which site.
//
// payload.context is only there "in certain contexts", such as an open work item. An MCP client or the full-page Rovo
// chat may send none, and Teamwork Graph needs the site's cloud ID, so ActPath then takes it from the second
// argument, which every Forge function receives from the platform. Neither comes from the model's inputs.

const SITE = /site\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/i;

/** Cloud ID of the site the action runs on, or undefined. */
export function callerCloudId(payload, context) {
  const installed = context?.installation?.contexts;
  return payload?.context?.cloudId
    ?? (Array.isArray(installed) ? installed.find((site) => site?.cloudId)?.cloudId : undefined)
    ?? SITE.exec(String(context?.installContext ?? ''))?.[1];
}

/** Atlassian account ID of the person using the agent or MCP client, or null. */
export const callerAccountId = (context) => context?.principal?.accountId ?? context?.accountId ?? null;

/**
 * The person has not allowed ActPath to act for them yet. Rovo shows its "Allow access" prompt only when this error
 * leaves the function, so no action may turn it into an ordinary error message.
 */
export const needsConsent = (error) => error?.name === 'NEEDS_AUTHENTICATION_ERR';

/**
 * Whether this Rovo or MCP call runs in the Confluence installation. The app is installed once in Jira and once in
 * Confluence, the agent and its tools can run in either, and Forge storage is not shared between the two
 * (https://developer.atlassian.com/platform/forge/storage-reference/kvs/). So from Confluence ActPath reads and writes
 * the work item itself, but not what it keeps in Jira's storage: the decision log and the confirmed reviews.
 */
export const runsInConfluence = (context) => /^ari:cloud:confluence:/.test(String(context?.installContext ?? ''));
