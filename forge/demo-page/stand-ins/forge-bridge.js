// @forge/bridge on the web page: a panel's invoke() runs the app's own resolver in this tab, with the context that
// Jira would send for the open ticket. There is no user account and no site behind it.
import { resolvers } from './forge-resolver.js';
import { openTicketKey } from '../ticket-store.js';

const CONTEXT = { accountId: 'web-page-visitor', cloudId: '00000000-0000-4000-8000-000000000000', siteUrl: 'https://web-page.invalid', moduleKey: 'actpath-issue-panel' };

export async function invoke(key, payload) {
  const resolver = resolvers.get(key);
  if (!resolver) throw new Error(`The app has no resolver "${key}".`);
  return resolver({ payload: payload ?? {}, context: { ...CONTEXT, extension: { issue: { key: openTicketKey() } } } });
}
export const router = { open: async (url) => { window.open(url, '_blank', 'noopener'); }, getUrl: async () => null };
// There is no Rovo behind this page, so the panel does not offer it.
export const rovo = { isEnabled: async () => false, open: async () => {} };
