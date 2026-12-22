// UI resolvers of the extra features (src/frontend/features). `helpers` are the same building blocks the panels'
// own resolvers use, so a feature reads, classifies and reports errors exactly like the rest of the app.
import { defineGraphImpactResolvers } from '../graphimpact/resolvers.js';
import { defineQuizResolvers } from '../quiz/resolvers.js';
import { defineShipVersionResolvers } from '../shipversion/resolvers.js';
import { defineXrayResolvers } from '../xray/resolvers.js';

/**
 * @param {{ define: (key: string, handler: (request: any) => Promise<any>) => any }} resolver
 * @param {{ classify: Function, buildRequest: Function, userInputs: Function, readIssue: Function, readPage: Function,
 *   panelIssueText: Function, refusePlanItem: Function, loadRegister: Function, panelFailure: Function }} helpers
 */
export function defineFeatureResolvers(resolver, helpers) {
  defineShipVersionResolvers(resolver, helpers);
  defineGraphImpactResolvers(resolver, helpers);
  defineXrayResolvers(resolver, helpers);
  defineQuizResolvers(resolver, helpers);
}
