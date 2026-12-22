import { useEffect, useRef } from 'react';

// Saving, reviewing and writing a dossier each add an entry to the item's decision log. The cards live in different
// places of the panel, so the card that writes says so here and an open log reads itself again.
const listeners = new Set();

/** Call after a decision was recorded for the open work item or page. */
export function recordChanged() {
  for (const listener of [...listeners]) listener();
}

/** Run `onChange` whenever another card records a decision. */
export function useRecordChanges(onChange) {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    const listener = () => latest.current();
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
}
