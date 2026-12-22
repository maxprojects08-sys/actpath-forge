import React from 'react';

/** Icons of Lucide (https://lucide.dev, version 1.95.0). Their licence is in icons/LICENSE-lucide.txt and in demo/THIRD-PARTY.txt. */
const PATHS = {
  lock: <><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  'chevron-right': <path d="m9 18 6-6-6-6" />,
  pencil: <><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></>,
};
/** An icon stands next to the words that say the same, so a screen reader skips it. */
export const Icon = ({ name }) => (
  <svg className="icon" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{PATHS[name]}</svg>
);
