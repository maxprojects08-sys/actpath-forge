// The first ticket is part of the page's HTML. An address such as /#loan opens another one, which only app.js can draw.
// Until then, this keeps the first one out of sight and shows the colour of the ticket that was asked for, on the page and
// in the browser's own bars. It stands in the head of the page, so it runs before anything is drawn. `LEVELS` and
// `COLOURS` come from build.mjs.
const id = window.location.hash.slice(1);
const { dataset } = document.documentElement;
const first = dataset.level;
const show = (level) => { dataset.level = level; document.querySelector('meta[name="theme-color"]').content = COLOURS[level]; };
if (Object.hasOwn(LEVELS, id)) {
  show(LEVELS[id]);
  dataset.opening = '';
  // When app.js does not come, the first ticket is better than nothing.
  setTimeout(() => { if ('opening' in dataset) { delete dataset.opening; show(first); } }, 8000);
}
