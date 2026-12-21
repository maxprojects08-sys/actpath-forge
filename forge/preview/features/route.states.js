// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'route-prohibited': { ready: 'Words of the law' },
  'route-high-risk': { ready: 'Words of the law' },
  'route-passed-station': { action: /Banned practice/, ready: 'ActPath found nothing in the text that points to a banned practice.' },
  'route-minimal': { ready: 'No station stopped the route' },
  'route-transparency': { ready: 'Words of the law' },
  'route-product': { ready: 'Words of the law' },
  'route-exception': { ready: 'Words of the law' },
  'route-out-of-scope': { ready: 'Your answer' },
  'route-version': { ready: 'Back to the real route' },
  'route-linked-work': { ready: 'Teamwork Graph: Comments' },
  'route-drawing': { ready: 'Words of the law' },
};
