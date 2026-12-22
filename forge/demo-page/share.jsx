// What Slack, Jira and others show beside a link to the page: its question, and a sign for each verdict. share.mjs draws it.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BLUE, GREEN, INK, RED, Sign, WHITE, YELLOW } from './signs.jsx';
import { Mark } from './top.jsx';

const BANDS = [['prohibited', 'mood', RED], ['high', 'ranking', YELLOW], ['transparency', 'chatbot', BLUE], ['minimal', 'summary', GREEN]];
const STYLES = `
  body { display: grid; grid-template: 312px 318px / repeat(4, 300px); margin: 0; background: ${INK}; color: ${WHITE}; font-family: "Sofia Sans Semi Condensed"; }
  h1, p { grid-area: 1 / 1 / 2 / 5; margin: 0; font-weight: 800; }
  h1 { padding: 31px 0 0 52px; font-size: 126px; line-height: .94; letter-spacing: -.014em; white-space: nowrap; }
  p { place-self: end; padding: 0 58px 61px 0; font-size: 46px; line-height: 1; }
  p svg { width: 41px; height: 41px; margin-right: 8px; vertical-align: -5px; }
  span { display: block; margin-top: 6px; font-size: 29px; font-weight: 500; }
  div { display: grid; place-items: center; }
  .sign { width: 274px; }`;

/** @param {string} font the page's typeface, as a data address */
export const html = (font) => `<!doctype html>${renderToStaticMarkup(
  <>
    <style dangerouslySetInnerHTML={{ __html: `@font-face { font-family: "Sofia Sans Semi Condensed"; font-weight: 1 1000; src: url(${font}); }${STYLES}` }} />
    <h1>Is the AI in this ticket<br />legal in the EU?</h1>
    <p><Mark />ActPath<span>for Jira and Confluence</span></p>
    {BANDS.map(([level, picture, colour]) => <div key={level} style={{ background: colour }}><Sign level={level} picture={picture} className="large" /></div>)}
  </>,
)}`;
