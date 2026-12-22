// The answers to the example tickets, recorded by record.mjs.
import file from './saved-answers.json';

/** The same request gives the same key, whatever the order of its fields. */
export const requestKey = (value) => JSON.stringify(value, (_, part) => (part && typeof part === 'object' && !Array.isArray(part)
  ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1))) : part));
const answers = new Map(file.answers.map(({ request, response }) => [requestKey(request), response]));

/** The days to the next date were counted when the answer was saved, so count them again from today. */
function forToday(answer, today = new Date().toISOString().slice(0, 10)) {
  const next = answer.next_deadline;
  return next?.date ? { ...answer, next_deadline: { ...next, days: Math.round((Date.parse(next.date) - Date.parse(today)) / 86_400_000) } } : answer;
}

/** Whether a request is about this ticket and nothing more: its text, its linked work, and no answered questions. */
export const isAbout = ({ summary, description, linked }) => ({ request: { description: sent, all_duties: _, ...facts } }) => sent.startsWith(`${summary}\n\n${description}`)
  && (linked ? sent.includes(linked.description) : sent === `${summary}\n\n${description}`) && !Object.keys(facts).length;

export const saved = {
  on: file.on,
  answerTo(request) {
    const answer = answers.get(requestKey(request));
    return answer ? forToday(answer) : null;
  },
  /** The recorded reply to a ticket, { request, response }, or null for a text that is not one of the examples. */
  replyTo(ticket) {
    const found = file.answers.find(isAbout(ticket));
    return found ? { request: found.request, response: forToday(found.response) } : null;
  },
};
