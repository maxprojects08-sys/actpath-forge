// How the browser runner reaches each preview screen: { action?: button to press, ready: text to wait for, wide?: register width }.
export const states = {
  'route-prohibited': { ready: 'Is it one of the practices the AI Act bans?' },
  'route-high-risk': { ready: 'Is the use on the AI Act’s high-risk list, such as hiring, education or credit?' },
  'route-passed-station': { action: /^Banned/, ready: 'ActPath found nothing in the text that points to a banned practice.' },
  'route-duties': { action: /^High-risk 8 duties/, ready: 'Can ship once 8 duties are met.' },
  'route-minimal': { ready: 'No station stopped the route. Can ship, only general duties apply.' },
  'route-transparency': { ready: 'Must people be told that AI is involved?' },
  'route-product': { ready: 'Is it a safety part of a product that EU law already regulates, such as a lift or a toy?' },
  'route-exception': { ready: 'Does the narrow exception take it out of high-risk?' },
  'route-model': { ready: 'Do you provide a general-purpose AI model to others?' },
  'route-out-of-scope': { ready: 'Does the AI Act cover this use, or is it excluded?' },
  'route-linked-work': { ready: 'Teamwork Graph: Comments' },
  'route-closest-example': { ready: 'No single phrase. By its meaning, the text is closest to this example:' },
  'route-version': { ready: 'Back to the real route' },
  'route-version-question': { ready: 'Does a person make the final decision after reviewing the AI output?' },
  // Drawn by itself in a second and a half: ready once the line has reached the verdict and its duties.
  'route-drawing': { ready: 'as deployer' },
  'route-lines': { ready: 'One line per work item' },
};
