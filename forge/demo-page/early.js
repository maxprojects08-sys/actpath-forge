// The first screen is part of the page's HTML. An address such as /#loan opens another one, which only app.js can draw.
// Until then, this keeps the first one out of sight. It stands in the head of the page, so it runs before anything is
// drawn. `LEVELS` comes from build.mjs.
const { dataset } = document.documentElement;
if (Object.hasOwn(LEVELS, window.location.hash.slice(1))) {
  dataset.opening = '';
  // When app.js does not come, the first screen is better than nothing.
  setTimeout(() => { delete dataset.opening; }, 8000);
}
// Until app.js is there, the browser itself would try to send the form. The page forbids that, but the attempt alone stops
// app.js from loading, and then no button works. main.jsx does what was asked for as soon as it runs.
window.addEventListener('submit', (event) => { event.preventDefault(); dataset.asked = ''; });
