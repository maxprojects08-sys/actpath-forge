import React from 'react';
import { prepare, spread } from './flood.jsx';
import { calm, endAll } from './moving.js';
import { signsBefore, travel } from './travel.js';

/** A click longer ago than this did not cause the change: then the colour spreads from the sign. */
const RECENT_MS = 700;

/**
 * Shows what a change of the page did: the signs go to their new places, and the colour of the verdict spreads. The page
 * itself is in its new state at once, and what moves is only laid over it. So nothing has to wait: a second click ends
 * what still moves and starts from what the visitor saw at that moment.
 */
export class Motion extends React.Component {
  box = React.createRef();

  componentDidMount() { (window.requestIdleCallback ?? setTimeout)(prepare); }

  shouldComponentUpdate(next) { return next.scene !== this.props.scene; }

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
    const { level, ticket } = this.props;
    const moving = this.box.current;
    const stand = moving.parentElement;
    // The page may still scroll to its top before it is drawn.
    queueMicrotask(() => {
      const from = travel(stand, moving, before, { last: last.ticket, next: ticket });
      if (level === last.level) return;
      const sign = (stand.querySelector('.verdict .large') ?? stand).getBoundingClientRect();
      spread(stand, moving, { level: last.level, from: before.click ?? from ?? { x: sign.left + sign.width / 2, y: sign.top + sign.height / 2 } });
    });
  }

  render() { return <div className="moving" ref={this.box} aria-hidden="true" />; }
}
