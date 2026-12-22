import { useEffect } from 'react';
import { BLUE, GREEN, INK, RED, WHITE, YELLOW } from './signs.jsx';

/** The signs at the size of a browser tab, 16 px, where only shape and colour can be read. So they have no picture. */
const ICONS = {
  prohibited: `<circle cx="16" cy="16" r="16" fill="${WHITE}"/><circle cx="16" cy="16" r="12.5" fill="none" stroke="${RED}" stroke-width="5"/><path d="m8 8 16 16" stroke="${RED}" stroke-width="4"/>`,
  high: `<path d="M16 4.5 28.8 27H3.2z" fill="${YELLOW}" stroke="${WHITE}" stroke-width="6.4" stroke-linejoin="round"/><path d="M16 4.5 28.8 27H3.2z" fill="${YELLOW}" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>`,
  transparency: `<circle cx="16" cy="16" r="16" fill="${WHITE}"/><circle cx="16" cy="16" r="14.6" fill="${BLUE}"/>`,
  minimal: `<rect width="32" height="32" rx="5" fill="${WHITE}"/><rect x="1.4" y="1.4" width="29.2" height="29.2" rx="4" fill="${GREEN}"/>`,
  stop: `<circle cx="16" cy="16" r="16" fill="${WHITE}"/><circle cx="16" cy="16" r="14.6" fill="${RED}"/><rect x="6.5" y="13" width="19" height="6" fill="${WHITE}"/>`,
  open: `<circle cx="16" cy="16" r="16" fill="${WHITE}"/><circle cx="16" cy="16" r="12.9" fill="none" stroke="${INK}" stroke-width="3.8" stroke-dasharray="6.2 3.93"/>`,
};

/** Puts the sign of the ticket on screen into the browser tab, so that several open tabs show their verdicts. */
export function useTabIcon(level) {
  useEffect(() => {
    if (!ICONS[level]) return undefined;
    const link = document.querySelector('link[rel="icon"]');
    const own = link.href;
    link.href = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${ICONS[level]}</svg>`)}`;
    return () => { link.href = own; };
  }, [level]);
}
