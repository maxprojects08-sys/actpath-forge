// Extra features of the AI Act register (Jira and Confluence global pages), shown at the very top, also while the
// register is still empty. Each feature lives in its own file in this folder; add it here so the register itself does
// not have to change.

/**
 * `data` is the loaded register ({ home, jira, confluence, gateSettings }); `onReload` loads it again.
 * @param {{ data: any, risk: string | null, onReload: () => void }} props
 */
// eslint-disable-next-line no-unused-vars
export function RegisterFeatures({ data, risk, onReload }) {
  return null;
}
