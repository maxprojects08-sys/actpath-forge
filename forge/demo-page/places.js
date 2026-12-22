import { BACKLOG } from './backlog.js';
import { EPICS, OWN, TICKETS } from './tickets.js';

/** The places that are not a ticket: two features of the app's register. */
export const XRAY = { id: 'xray', feature: true };
export const QUIZ = { id: 'quiz', feature: true };
/** The answer to what the visitor wrote. The text is only kept in this tab, so without it this address leads to the box. */
export const ANSWER = { ...OWN, id: 'answer' };
export const PLACES = [OWN, ANSWER, ...TICKETS, XRAY, QUIZ, ...BACKLOG, ...EPICS];
/** The place that an address such as https://…/#quiz opens. Any other one opens the box for a ticket. */
export const placeAt = (address) => PLACES.find(({ id }) => id === address.split('#')[1]) ?? OWN;
export const inAddress = () => placeAt(typeof window === 'undefined' ? '' : window.location.href);
