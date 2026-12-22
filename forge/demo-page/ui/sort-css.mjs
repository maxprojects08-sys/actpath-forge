// The Atlaskit packages ship atomic CSS (one declaration per class). Within one element the last rule wins, so the
// rules of all packages must be put in one order: shorthands before longhands, then pseudo states, then at-rules.
// This is the order Compiled uses in the products.
const DEPTH = {
  all: 0, animation: 1, 'animation-range': 1, background: 1, border: 1, 'border-color': 2, 'border-style': 2, 'border-width': 2,
  'border-block': 3, 'border-inline': 3, 'border-top': 4, 'border-right': 4, 'border-bottom': 4, 'border-left': 4,
  'border-block-start': 5, 'border-block-end': 5, 'border-inline-start': 5, 'border-inline-end': 5, 'border-image': 1, 'border-radius': 1,
  'column-rule': 1, columns: 1, 'contain-intrinsic-size': 1, container: 1, flex: 1, 'flex-flow': 1, font: 1, 'font-synthesis': 1,
  'font-variant': 2, gap: 1, grid: 1, 'grid-area': 1, 'grid-column': 2, 'grid-row': 2, 'grid-template': 2, inset: 1, 'inset-block': 2,
  'inset-inline': 2, 'list-style': 1, margin: 1, 'margin-block': 2, 'margin-inline': 2, mask: 1, 'mask-border': 1, offset: 1, outline: 1,
  overflow: 1, 'overscroll-behavior': 1, padding: 1, 'padding-block': 2, 'padding-inline': 2, 'place-content': 1, 'place-items': 1,
  'place-self': 1, 'position-try': 1, 'scroll-margin': 1, 'scroll-margin-block': 2, 'scroll-margin-inline': 2, 'scroll-padding': 1,
  'scroll-padding-block': 2, 'scroll-padding-inline': 2, 'scroll-timeline': 1, 'text-decoration': 1, 'text-emphasis': 1, 'text-wrap': 1,
  transition: 1, 'view-timeline': 1,
};
const PSEUDO = [':link', ':visited', ':focus-within', ':focus', ':focus-visible', ':hover', ':active'];

/** Splits a style sheet into its top-level rules. Comments are dropped. */
export function topLevelRules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let depth = 0; let start = 0; let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { rules.push(text.slice(start, i + 1).trim()); start = i + 1; } }
    else if (c === ';' && depth === 0) { rules.push(text.slice(start, i + 1).trim()); start = i + 1; }
  }
  return rules.filter(Boolean);
}
const bucket = (rule) => {
  if (rule.startsWith('@')) return 100;
  const selector = rule.slice(0, rule.indexOf('{')).trim();
  const pseudo = PSEUDO.findIndex((name) => selector.endsWith(name));
  if (pseudo >= 0) return 10 + pseudo;
  const property = rule.slice(rule.indexOf('{') + 1).split(':')[0].trim();
  return DEPTH[property] ?? 6;
};
export function sortAtomicCss(css) {
  const seen = new Set();
  return topLevelRules(css)
    .filter((rule) => (seen.has(rule) ? false : seen.add(rule)))
    .map((rule, index) => ({ rule, index, order: bucket(rule) }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map((entry) => entry.rule).join('\n');
}
