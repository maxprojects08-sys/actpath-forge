import React, { useState } from 'react';
import { Button, Inline, Stack } from '@forge/react';

/**
 * A quiet button that opens and closes something next to it. UI Kit buttons take no aria-expanded, so the words say it.
 * @param {{ open: boolean, onToggle: () => void, show: string, hide: string }} props
 */
export function Toggle({ open, onToggle, show, hide }) {
  return (
    <Inline>
      <Button appearance="subtle" spacing="compact" iconBefore={open ? 'chevron-down' : 'chevron-right'} onClick={onToggle}>{open ? hide : show}</Button>
    </Inline>
  );
}

/**
 * Content behind such a button, closed at first. It is built when it is opened, so nothing in it runs before.
 * @param {{ show: string, hide: string, children: any }} props
 */
export function Fold({ show, hide, children }) {
  const [open, setOpen] = useState(false);
  return (
    <Stack space="space.200">
      <Toggle open={open} onToggle={() => setOpen(!open)} show={show} hide={hide} />
      {open ? children : null}
    </Stack>
  );
}
