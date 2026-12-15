import { displayLabel, riskStyle } from './model.js';

const LEVELS = [
  ['PROHIBITED', 'var(--ds-chart-danger)'],
  ['POSSIBLY PROHIBITED', 'var(--ds-chart-danger-bold)'],
  ['HIGH-RISK', 'var(--ds-chart-warning)'],
  ['TRANSPARENCY', 'var(--ds-chart-information)'],
  ['GPAI', 'var(--ds-chart-discovery)'],
  ['NOT HIGH-RISK', 'var(--ds-chart-success-bold)'],
  ['MINIMAL', 'var(--ds-chart-success)'],
  ['OUT OF SCOPE', 'var(--ds-chart-neutral)'],
  ['UNKNOWN', 'var(--ds-chart-gray-bold)'],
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
