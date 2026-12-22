// The first ticket is part of the page's HTML. An address such as /#loan opens another one, which only app.js can draw.
// Until then, this keeps the first one out of sight and shows the colour of the ticket that was asked for. It stands in the
// head of the page, so it runs before anything is drawn. `LEVELS` comes from build.mjs.
const id = window.location.hash.slice(1);
const { dataset } = document.documentElement;
if (Object.hasOwn(LEVELS, id)) {
  dataset.level = LEVELS[id];
  dataset.opening = '';
  // When app.js does not come, the first ticket is better than nothing.
  setTimeout(() => { delete dataset.opening; }, 8000);
}
