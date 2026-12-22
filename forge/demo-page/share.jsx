// What Slack, Jira and others show beside a link to the page: its question, and the four answers. share.mjs draws it.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sign } from './signs.jsx';
import { Mark } from './top.jsx';

const ANSWERS = [['prohibited', 'mood', 'Possibly prohibited'], ['high', 'ranking', 'High-risk'], ['transparency', 'chatbot', 'Transparency duties'], ['minimal', 'summary', 'Minimal risk']];
// Chats show it about 400 px wide, a third of its size, so its smallest words are 35 px.
const STYLES = `
  body { box-sizing: border-box; width: 1200px; height: 630px; margin: 0; padding: 58px 40px 0; background: #fff; color: #1a2130; font-family: Inter; text-align: center; }
  p { display: flex; align-items: center; justify-content: center; gap: 13px; margin: 0; font-size: 42px; font-weight: 700; line-height: 1; letter-spacing: -.02em; }
  p svg { width: 54px; height: 54px; color: #1868db; }
  h1 { margin: 34px 0 0; font-size: 90px; font-weight: 700; line-height: 1.1; letter-spacing: -.042em; white-space: nowrap; }
  ul { display: grid; grid-template-columns: repeat(4, 1fr); margin: 50px 0 0; padding: 0; list-style: none; }
  li { font-size: 35px; font-weight: 600; line-height: 1.14; letter-spacing: -.022em; }
  .sign { display: block; width: 168px; margin: 0 auto 20px; }`;

/** @param {string} font the page's typeface, as a data address */
export const html = (font) => `<!doctype html>${renderToStaticMarkup(
  <>
    <style dangerouslySetInnerHTML={{ __html: `@font-face { font-family: Inter; font-weight: 100 900; src: url(${font}); }${STYLES}` }} />
    <p><Mark />ActPath</p>
    <h1>Is your AI legal in the EU?</h1>
    <ul>{ANSWERS.map(([level, picture, name]) => <li key={level}><Sign level={level} picture={picture} />{name}</li>)}</ul>
  </>,
)}`;
