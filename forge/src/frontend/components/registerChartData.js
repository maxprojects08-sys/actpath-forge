import { displayLabel, riskStyle } from './model.js';

const LEVELS = [
  ['PROHIBITED', 'var(--ds-chart-danger, #C9372C)'],
  ['POSSIBLY PROHIBITED', 'var(--ds-chart-danger-bold, #AE2E24)'],
  ['HIGH-RISK', 'var(--ds-chart-warning, #CF9F02)'],
  ['TRANSPARENCY', 'var(--ds-chart-information, #1868DB)'],
  ['GPAI', 'var(--ds-chart-discovery, #6E5DC6)'],
  ['NOT HIGH-RISK', 'var(--ds-chart-success-bold, #216E4E)'],
  ['MINIMAL', 'var(--ds-chart-success, #22A06B)'],
  ['OUT OF SCOPE', 'var(--ds-chart-neutral, #626F86)'],
  ['UNKNOWN', 'var(--ds-chart-gray-bold, #44546F)'],
];

/** @param {{riskLabel?: string, plainLabel?: string}[]} rows */
export function riskChartData(rows = []) {
  const counts = new Map(LEVELS.map(([level]) => [level, 0]));
  for (const row of rows) {
    const label = String(displayLabel(String(row.riskLabel ?? '').toUpperCase(), row.plainLabel) ?? '');
    const key = counts.has(label) ? label : 'UNKNOWN';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return LEVELS.flatMap(([label, color]) => {
    const count = counts.get(label) ?? 0;
    return count ? [{ risk: label === 'UNKNOWN' ? 'No recorded verdict' : riskStyle(label).short, count, color }] : [];
  });
}
