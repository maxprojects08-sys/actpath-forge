// Extra features of the Jira issue panel, shown right under the verdict and above its actions. Each feature lives in
// its own file in this folder; add it here so the panel itself does not have to change.

/**
 * `result` is the classified answer on screen; `evidence` is the text it was read from ({ text?, linkedText?, hasLinkedWork }).
 * @param {{ state: any, result: any, evidence: any, saved: any, answers: any, graphSnapshot?: string }} props
 */
// eslint-disable-next-line no-unused-vars
export function IssueFeatures({ state, result, evidence, saved, answers, graphSnapshot }) {
  return null;
}
