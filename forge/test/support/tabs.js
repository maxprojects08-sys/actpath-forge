// Opens a tab of a rendered panel the way a user does: a click on the tab with this label (a count in the label does
// not matter). Returns the text of the panel that is open afterwards.
import { act } from 'react-test-renderer';

const textOf = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(textOf).join(' '));

export const tabLabels = (root) => root.findAll((node) => node.type === 'Tab').map((node) => textOf(node).trim());

export async function openTab(root, label) {
  const tab = root.findAll((node) => node.type === 'Tab').find((node) => textOf(node).trim().replace(/ \d+$/, '') === label);
  if (!tab) throw new Error(`No tab "${label}" among: ${tabLabels(root).join(', ')}`);
  await act(async () => { await tab.props.onClick(); });
  return openPanel(root);
}

/** The text of the open tab only. */
export const openPanel = (root) => root.findAll((node) => node.type === 'TabPanel' && !node.props.hidden).map(textOf).join(' ');
