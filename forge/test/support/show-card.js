// Render one card of the panel with the UI Kit test doubles and resolver replies by name.
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

export const textOf = (node) => (node == null ? '' : typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join(' ') : textOf(node.children));

/** A reply the test sends when it wants to. */
export const later = () => { let resolve; let reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

/** `replies` maps a resolver to its reply: a value, a promise or a function of the payload. */
export async function show(Card, props, replies) {
  const calls = [];
  const invoke = async (key, payload) => {
    calls.push({ key, payload });
    const reply = replies[key];
    return typeof reply === 'function' ? reply(payload) : reply;
  };
  let renderer;
  const element = (extra) => React.createElement(Card, { invoke, ...props, ...extra });
  await act(async () => { renderer = TestRenderer.create(element()); });
  const find = (label, type = 'Button') => renderer.root.findAll((n) => n.type === type && textOf(n.children) === label)[0];
  return {
    calls,
    renderer,
    find,
    text: () => textOf(renderer.toJSON()).replace(/\s+/g, ' '),
    keys: () => calls.map((c) => c.key),
    links: () => renderer.root.findAll((n) => n.type === 'Link').map((n) => n.props.href),
    update: (extra) => act(async () => { renderer.update(element(extra)); }),
    press: async (label, type) => {
      const target = find(label, type);
      assert.ok(target, `"${label}" is on screen`);
      await act(async () => { target.props.onClick(); });
    },
  };
}
