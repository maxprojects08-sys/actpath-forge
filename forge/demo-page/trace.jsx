import React, { useLayoutEffect, useState } from 'react';

/**
 * The line from the marked words to the verdict, in the space beside the ticket: a node for every marked line, one path,
 * and a node on the answer. It is the shape of ActPath's own icon.
 */
export function Trace({ area, answer }) {
  const [drawing, setDrawing] = useState(null);
  useLayoutEffect(() => {
    const host = area.current;
    const measure = () => setDrawing(host && answer?.verdict ? trace(host) : null);
    measure();
    if (!host) return undefined;
    const observer = new ResizeObserver(measure);
    for (const element of [host, ...host.querySelectorAll('.ticket, .panel')]) observer.observe(element);
    window.addEventListener('scroll', measure, { passive: true });
    document.fonts?.ready.then(measure);
    return () => { observer.disconnect(); window.removeEventListener('scroll', measure); };
  }, [answer]);
  if (!drawing) return null;
  const { width, height, paths, from, to } = drawing;
  return (
    <svg className="trace" aria-hidden="true" width={width} height={height}>
      {paths.map((path, i) => <path key={i} d={path} pathLength="1" />)}
      {from.map(({ x, y }) => <circle key={y} cx={x} cy={y} r="4" className="word" />)}
      <circle cx={to.x} cy={to.y} r="5" className="verdict" />
    </svg>
  );
}

function trace(host) {
  const marks = [...host.querySelectorAll('.ticket mark')];
  const badge = host.querySelector('[data-testid="actpath-risk-badge"]');
  const panel = host.querySelector('.panel');
  const ticket = host.querySelector('.ticket');
  if (!marks.length || !badge || !panel || !ticket) return null;
  const area = host.getBoundingClientRect();
  const left = (x) => Math.round(x - area.left) + 0.5;
  const top = (y) => Math.round(y - area.top) + 0.5;
  const middle = (box) => top(box.top + box.height / 2);
  const [t, p] = [ticket.getBoundingClientRect(), panel.getBoundingClientRect()];
  const beside = p.left > t.right;
  const rows = [...new Set(marks.map((mark) => middle((mark.querySelector('b') ?? mark).getClientRects()[0])))].sort((a, b) => a - b);
  const to = { x: left(p.left), y: middle(badge.getBoundingClientRect()) };
  // Side by side, the line runs in the gap between the columns. One above the other, it runs down the left edge.
  const x = beside ? left(t.right) + 16 : left(t.left) - 10;
  const from = rows.map((y) => ({ x, y }));
  // From the farthest marked line above the verdict down to it, and the same from below.
  const paths = [[rows[0], 1], [rows.at(-1), -1]].filter(([start, turn]) => (to.y - start) * turn > 0).map(([start, turn]) => {
    const r = Math.min(10, Math.abs(to.y - start), to.x - x);
    return `M${x} ${start}V${to.y - turn * r}Q${x} ${to.y} ${x + r} ${to.y}H${to.x}`;
  });
  return { width: host.clientWidth, height: host.clientHeight, paths, from, to };
}
