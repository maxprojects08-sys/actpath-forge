import React, { useState } from 'react';
import { Badge, Box, Inline, Spinner, Tab, TabList, TabPanel, Tabs, Text, xcss } from '@forge/react';

const panel = xcss({ width: '100%', paddingBlockStart: 'space.200' });

/**
 * The tabs under a verdict. Each is { id, label, content, count?, waiting? }; `count` is a small number next to the
 * label, in the accent colour when something in there is `waiting` for a person.
 *
 * UI Kit runs the components of every panel at once, also those of the closed tabs (only their drawing waits), so a
 * component that calls a resolver when it mounts would call it on load. A tab with `lazy` is therefore built the first
 * time it is opened, and kept afterwards.
 * @param {{ id?: string, tabs: { id: string, label: string, content: any, count?: number, waiting?: boolean, lazy?: boolean }[], selected?: number, onSelect?: (index: number) => void }} props
 */
export function PanelTabs({ id: name = 'actpath-tabs', tabs, selected = 0, onSelect }) {
  const [opened, setOpened] = useState(() => [tabs[selected]?.id]);
  const open = (index) => {
    const id = tabs[index]?.id;
    setOpened((seen) => (seen.includes(id) ? seen : [...seen, id]));
    onSelect?.(index);
  };
  return (
    // In a box: tabs ask for the full height of their parent, and in a frame with a set height the verdict above would shrink.
    <Box>
      <Tabs id={name} defaultSelected={selected < tabs.length ? selected : 0} onChange={open} testId={name}>
        <TabList>
          {tabs.map((tab) => <Tab key={tab.id}>{tab.count ? <Inline space="space.050" alignBlock="center">{tab.label}<Badge appearance={tab.waiting ? 'primary' : 'default'}>{tab.count}</Badge></Inline> : tab.label}</Tab>)}
        </TabList>
        {tabs.map((tab) => (
          <TabPanel key={tab.id}>
            <Box xcss={panel}>
              {!tab.lazy || opened.includes(tab.id) ? tab.content : (
                <Inline space="space.100" alignBlock="center"><Spinner size="small" label="Opening" /><Text as="span" color="color.text.subtle">Opening…</Text></Inline>
              )}
            </Box>
          </TabPanel>
        ))}
      </Tabs>
    </Box>
  );
}
