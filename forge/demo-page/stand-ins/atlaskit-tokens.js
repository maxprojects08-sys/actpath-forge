// Stands in for @atlaskit/tokens in the page. The real module carries every theme and a list of 637 names; the page
// loads one theme as CSS (ui/theme.mjs), and a token's CSS variable follows from its name.
/** @param {string} path @param {string} [fallback] */
export function token(path, fallback) {
  const name = `--ds-${path.replace(/^(color|elevation|motion|utility)\./, '').replaceAll('.[default]', '').replaceAll('.', '-')}`;
  return fallback ? `var(${name}, ${fallback})` : `var(${name})`;
}
export default token;
export const CURRENT_SURFACE_CSS_VAR = '--ds-elevation-surface-current';
export const useThemeObserver = () => ({ colorMode: 'light' });
export const getGlobalTheme = () => ({ colorMode: 'light' });
