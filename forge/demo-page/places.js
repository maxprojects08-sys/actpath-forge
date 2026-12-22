import { BACKLOG } from './backlog.js';
import { EPICS, OWN, TICKETS } from './tickets.js';

/** The places that are not a ticket: two features of the app's register. */
export const XRAY = { id: 'xray', feature: true };
export const QUIZ = { id: 'quiz', feature: true };
export const PLACES = [...TICKETS, OWN, XRAY, QUIZ, ...BACKLOG, ...EPICS];
/** The place that an address such as https://…/#quiz opens. */
export const placeAt = (address) => PLACES.find(({ id }) => id === address.split('#')[1]) ?? TICKETS[0];
export const inAddress = () => placeAt(typeof window === 'undefined' ? '' : window.location.href);
