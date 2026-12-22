// Look-alikes of the UI Kit charts (the real ones are not in node_modules): same props, same default palette and the
// same parts, that is a bordered card with title, subtitle, axes with grid lines, and a legend.
import React from 'react';

const PALETTE = ['--ds-chart-categorical-1', '--ds-chart-categorical-2', '--ds-chart-categorical-3', '--ds-chart-categorical-4', '--ds-chart-categorical-5', '--ds-chart-categorical-6', '--ds-chart-categorical-7', '--ds-chart-categorical-8'].map((name) => `var(${name})`);
const colour = (palette, key, index) => {
  if (Array.isArray(palette) && palette.length) {
    const named = palette.find((entry) => entry && typeof entry === 'object' && String(entry.key) === String(key));
    if (named) return named.value;
    const plain = palette[index % palette.length];
    if (typeof plain === 'string') return plain;
  }
  return PALETTE[index % PALETTE.length];
};
const useWidth = (fixed) => {
  const ref = React.useRef(null);
  const [width, setWidth] = React.useState(fixed ?? 0);
  React.useLayoutEffect(() => {
    if (fixed || !ref.current) return undefined;
    const measure = () => setWidth(ref.current?.clientWidth ?? 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [fixed]);
  return [ref, fixed ?? width];
};
const Legend = ({ entries }) => (entries.length ? <ul className="uikit-chart-legend">{entries.map((entry) => <li key={entry.label}><span style={{ background: entry.color }} />{entry.label}</li>)}</ul> : null);
function Card({ title, subtitle, showBorder = true, width, height = 400, children, legend, plotRef }) {
  return (
    <figure className="uikit-chart" data-border={showBorder ? 'true' : undefined} style={{ width: width ?? '100%', height }} role="img" aria-label={title}>
      {title ? <figcaption className="uikit-chart-title">{title}</figcaption> : null}
      {subtitle ? <div className="uikit-chart-subtitle">{subtitle}</div> : null}
      <div className="uikit-chart-plot" ref={plotRef}>{children}</div>
      <Legend entries={legend} />
    </figure>
  );
}
const useBox = () => {
  const ref = React.useRef(null);
  const [box, setBox] = React.useState({ width: 0, height: 0 });
  React.useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const measure = () => { const { clientWidth, clientHeight } = ref.current ?? {}; setBox({ width: clientWidth ?? 0, height: clientHeight ?? 0 }); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, box];
};
const niceTicks = (max) => {
  const rough = Math.max(max, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max([1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? power * 10, Number.isInteger(max) ? 1 : 0);
  const ticks = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
};
function Bars({ horizontal, line, data = [], xAccessor, yAccessor, colorAccessor, colorPalette, stacked, ...card }) {
  const [ref, box] = useBox();
  const rows = data.map((row) => ({ x: String(row[xAccessor]), y: Number(row[yAccessor]) || 0, group: colorAccessor === undefined ? undefined : String(row[colorAccessor]) }));
  const categories = [...new Set(rows.map((row) => row.x))];
  const groups = [...new Set(rows.map((row) => row.group).filter((g) => g !== undefined))];
  const fill = (row) => (row.group === undefined ? colour(colorPalette, row.x, 0) : colour(colorPalette, row.group, groups.indexOf(row.group)));
  const totals = categories.map((x) => { const own = rows.filter((row) => row.x === x).map((row) => row.y); return stacked ? own.reduce((a, b) => a + b, 0) : Math.max(0, ...own); });
  const ticks = niceTicks(Math.max(0, ...totals));
  const top = ticks[ticks.length - 1] || 1;
  const labelWidth = horizontal ? Math.min(160, 12 + Math.max(0, ...categories.map((c) => c.length)) * 6.6) : 36;
  const plot = { x: labelWidth, y: 8, w: Math.max(0, box.width - labelWidth - 12), h: Math.max(0, box.height - 32) };
  const band = (horizontal ? plot.h : plot.w) / Math.max(1, categories.length);
  const scale = (v) => (v / top) * (horizontal ? plot.w : plot.h);
  const marks = categories.flatMap((x, i) => {
    const own = rows.filter((row) => row.x === x);
    const thick = Math.min(band * 0.7, 64);
    const from = (horizontal ? plot.y : plot.x) + i * band + (band - thick) / 2;
    let run = 0;
    return own.map((row, j) => {
      const size = scale(row.y);
      const slot = stacked || own.length === 1 ? { at: from, by: thick, base: stacked ? run : 0 } : { at: from + (j * thick) / own.length, by: thick / own.length, base: 0 };
      run += size;
      return horizontal
        ? <rect key={`${x}-${j}`} x={plot.x + slot.base} y={slot.at} width={size} height={slot.by} fill={fill(row)} rx="2" />
        : <rect key={`${x}-${j}`} x={slot.at} y={plot.y + plot.h - slot.base - size} width={slot.by} height={size} fill={fill(row)} rx="2" />;
    });
  });
  const lines = (groups.length ? groups : [undefined]).map((group, g) => {
    const points = rows.filter((row) => row.group === group).map((row) => [plot.x + (categories.indexOf(row.x) + 0.5) * band, plot.y + plot.h - scale(row.y)]);
    return <polyline key={String(group)} points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke={colour(colorPalette, group, g)} strokeWidth="2" />;
  });
  return (
    <Card {...card} plotRef={ref} legend={groups.map((group, i) => ({ label: group, color: colour(colorPalette, group, i) }))}>
      <svg width={box.width} height={box.height} aria-hidden="true">
        {ticks.map((tick) => (horizontal
          ? <g key={tick}><line x1={plot.x + scale(tick)} x2={plot.x + scale(tick)} y1={plot.y} y2={plot.y + plot.h} className="uikit-chart-grid" /><text x={plot.x + scale(tick)} y={plot.y + plot.h + 18} textAnchor="middle">{tick}</text></g>
          : <g key={tick}><line x1={plot.x} x2={plot.x + plot.w} y1={plot.y + plot.h - scale(tick)} y2={plot.y + plot.h - scale(tick)} className="uikit-chart-grid" /><text x={plot.x - 8} y={plot.y + plot.h - scale(tick) + 4} textAnchor="end">{tick}</text></g>))}
        {line ? lines : marks}
        {categories.map((x, i) => (horizontal
          ? <text key={x} x={plot.x - 8} y={plot.y + (i + 0.5) * band + 4} textAnchor="end">{x.length > 24 ? `${x.slice(0, 23)}…` : x}</text>
          : <text key={x} x={plot.x + (i + 0.5) * band} y={plot.y + plot.h + 18} textAnchor="middle">{x.length * 6.4 > band ? `${x.slice(0, Math.max(3, Math.floor(band / 6.8)))}…` : x}</text>))}
      </svg>
    </Card>
  );
}
function Slices({ data = [], colorAccessor, valueAccessor, labelAccessor, colorPalette, showMarkLabels, innerRadius, outerRadius, donut, ...card }) {
  const [ref, box] = useBox();
  const rows = data.map((row) => ({ key: String(row[colorAccessor]), value: Number(row[valueAccessor]) || 0, label: String(row[labelAccessor] ?? row[colorAccessor]) }));
  const total = rows.reduce((sum, row) => sum + row.value, 0) || 1;
  const R = outerRadius ?? Math.max(0, Math.min(box.width, box.height) / 2 - 4);
  const r = donut ? innerRadius ?? R * 0.6 : 0;
  const cx = box.width / 2; const cy = box.height / 2;
  const at = (angle, radius) => [cx + radius * Math.sin(angle), cy - radius * Math.cos(angle)];
  let turn = 0;
  const slices = rows.map((row, i) => {
    const from = turn; turn += (row.value / total) * Math.PI * 2;
    const to = rows.length === 1 || row.value === total ? from + Math.PI * 2 - 0.0001 : turn;
    const big = to - from > Math.PI ? 1 : 0;
    const [x1, y1] = at(from, R); const [x2, y2] = at(to, R); const [x3, y3] = at(to, r); const [x4, y4] = at(from, r);
    const [lx, ly] = at((from + to) / 2, donut ? (R + r) / 2 : R * 0.65);
    return (
      <g key={row.key + i}>
        <path d={`M${x1} ${y1}A${R} ${R} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}${r ? `A${r} ${r} 0 ${big} 0 ${x4} ${y4}` : ''}Z`} fill={colour(colorPalette, row.key, i)} stroke="var(--ds-surface)" strokeWidth="1" />
        {showMarkLabels && row.value ? <text x={lx} y={ly + 4} textAnchor="middle" className="uikit-chart-mark">{row.value}</text> : null}
      </g>
    );
  });
  return (
    <Card {...card} plotRef={ref} legend={rows.map((row, i) => ({ label: row.label, color: colour(colorPalette, row.key, i) }))}>
      <svg width={box.width} height={box.height} aria-hidden="true">{R > 0 ? slices : null}</svg>
    </Card>
  );
}
export const BarChart = (props) => <Bars {...props} />;
export const StackBarChart = (props) => <Bars {...props} stacked />;
export const HorizontalBarChart = (props) => <Bars {...props} horizontal />;
export const HorizontalStackBarChart = (props) => <Bars {...props} horizontal stacked />;
export const LineChart = (props) => <Bars {...props} line />;
export const PieChart = (props) => <Slices {...props} />;
export const DonutChart = (props) => <Slices {...props} donut />;
