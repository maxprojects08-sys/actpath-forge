import { displayLabel, riskStyle } from './model.js';

// Most serious first. The colours are background tokens UI Kit accepts in `xcss`, one family per level, so the bar
// reads like the badges in the table and follows light and dark mode. The two levels of a family differ in strength.
const LEVELS = [
  ['PROHIBITED', 'color.background.accent.red.bolder'],
  ['POSSIBLY PROHIBITED', 'color.background.accent.red.subtle'],
  ['HIGH-RISK', 'color.background.accent.orange.subtle'],
  ['TRANSPARENCY', 'color.background.accent.blue.subtle'],
  ['GPAI', 'color.background.accent.purple.subtle'],
  ['NOT HIGH-RISK', 'color.background.accent.lime.bolder'],
  ['MINIMAL', 'color.background.accent.lime.subtle'],
  ['OUT OF SCOPE', 'color.background.accent.gray.subtle'],
  ['UNKNOWN', 'color.background.accent.gray.subtler'],
];

/**
 * How many systems there are at each risk level, most serious first; levels without a system are left out.
 * @param {{riskLabel?: string, plainLabel?: string}[]} rows
 */
export function riskChartData(rows = []) {
  const counts = new Map(LEVELS.map(([level]) => [level, 0]));
  for (const row of rows) {
    const label = String(displayLabel(String(row.riskLabel ?? '').toUpperCase(), row.plainLabel) ?? '');
    const key = counts.has(label) ? label : 'UNKNOWN';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return LEVELS.flatMap(([level, color]) => {
    const count = counts.get(level) ?? 0;
    return count ? [{ level, risk: level === 'UNKNOWN' ? 'No recorded verdict' : riskStyle(level).short, count, color }] : [];
  });
}
