// UI resolvers of the extra features (src/frontend/features). `helpers` are the same building blocks the panels'
// own resolvers use, so a feature reads, classifies and reports errors exactly like the rest of the app.

/**
 * @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver
 * @param {{ classify: Function, buildRequest: Function, userInputs: Function, readIssue: Function, readPage: Function,
 *   panelIssueText: Function, refusePlanItem: Function, loadRegister: Function, panelFailure: Function }} helpers
 */
// eslint-disable-next-line no-unused-vars
export function defineFeatureResolvers(resolver, helpers) {}
