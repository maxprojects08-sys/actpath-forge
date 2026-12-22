import React from 'react';
import { highlight, markedLines, spread } from './flood.jsx';
import { calm, endAll, soon } from './moving.js';
import { signsBefore, travel } from './travel.js';

/** A click longer ago than this did not cause the change: then the colour spreads from the sign. */
const RECENT_MS = 700;
/** The highlighter is quick after a click. A visitor who had to wait for the answer may watch it. In pixels per millisecond, and at most so many milliseconds. */
const [QUICK_PEN, SLOW_PEN] = [{ speed: 1.8, atMost: 280 }, { speed: 0.6, atMost: 650 }];

/**
 * Shows what a change of the page did: the signs go to their new places, and the colour of the verdict spreads. The page
 * itself is in its new state at once, and what moves is only laid over it. So nothing has to wait: a second click ends
 * what still moves and starts from what the visitor saw at that moment.
 */
export class Motion extends React.Component {
  box = React.createRef();

  /** A try that nobody sees, because it ends before anything is drawn. So the first click finds the style rules ready. */
  componentDidMount() {
    (window.requestIdleCallback ?? setTimeout)(() => {
      const moving = this.box.current;
      if (calm() || !moving || moving.firstChild) return;
      const stand = moving.parentElement;
      spread(stand, moving, { area: stand.getBoundingClientRect(), level: this.props.level, from: { x: 0, y: 0 } });
      endAll();
    });
  }

  shouldComponentUpdate(next) { return ['ticket', 'level', 'sign', 'text'].some((part) => next[part] !== this.props[part]); }

  getSnapshotBeforeUpdate() {
    if (calm()) return null;
    const { clicked, ticket } = this.props;
    const click = performance.now() - (clicked.current?.at ?? -Infinity) < RECENT_MS ? clicked.current : null;
    clicked.current = null;
    return { click, ...signsBefore(this.box.current.parentElement, { next: ticket, clicked: click?.sign }) };
  }

  componentDidUpdate(last, _, before) {
    endAll();
    if (!before) return;
    const { level, text, ticket } = this.props;
    const moving = this.box.current;
    const stand = moving.parentElement;
    // The page may still scroll to its top before it is drawn.
    queueMicrotask(() => {
      // Everything is measured before anything is laid over the page, so the browser arranges it only once.
      const area = stand.getBoundingClientRect();
      const sign = (stand.querySelector('.verdict .large') ?? stand).getBoundingClientRect();
      const lines = ticket === last.ticket && text && text !== last.text ? markedLines(stand) : [];
      const from = travel(stand, moving, before, { area, last: last.ticket, next: ticket });
      if (level !== last.level) spread(stand, moving, { area, level: last.level, plain: lines.length > 0, from: before.click ?? from ?? before.large ?? { x: sign.left + sign.width / 2, y: sign.top + sign.height / 2 } });
      if (!lines.length) return;
      const mark = () => highlight(stand, moving, { area, level, lines, ...(before.click ? QUICK_PEN : SLOW_PEN) });
      // The picture in the old colour has no marks either, and it covers the ticket until the pen is there.
      if (level === last.level) mark(); else soon(mark);
    });
  }

  render() { return <div className="moving" ref={this.box} aria-hidden="true" />; }
}
