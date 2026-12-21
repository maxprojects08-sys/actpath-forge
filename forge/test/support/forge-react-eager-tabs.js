// @forge/react as the app really runs it. There, `Tabs` is a plain host element: the components in every panel are
// built when the tabs are, also those of the closed tabs, and only their drawing waits for the click. So an effect in
// a closed tab runs on load. The normal test double draws like the product does and would hide that.
import React from 'react';

export * from './forge-react-mock.js';
export { default } from './forge-react-mock.js';

const host = (name) => (props) => React.createElement(name, props, props.children);
export const Tabs = host('Tabs');
export const TabList = host('TabList');
export const Tab = host('Tab');
export const TabPanel = host('TabPanel');
