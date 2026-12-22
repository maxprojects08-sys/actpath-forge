// The part of record.mjs that needs the app's code: it runs every example through the app's own Jira resolver.
import '../src/index.js';
import { displayLabel, mergeAnswers, requestPayload } from '../src/frontend/components/model.js';
import { invoke } from './stand-ins/forge-bridge.js';
import { openTicket } from './ticket-store.js';
import { TICKETS } from './tickets.js';

const check = (answers = {}) => invoke('classifyIssue', requestPayload(answers));
const seen = (reply) => {
  const { verdict, question, system, duty_count: duties } = reply.result ?? {};
  if (question) return { label: null, question: question.id };
  return { label: verdict ? displayLabel(verdict.label, verdict.plain_label) : reply.code ?? reply.error, provisions: (verdict?.triggers ?? []).map(({ provision }) => provision), role: system?.role, duties };
};
const matches = (expected, found) => found.label === expected.label && found.question === expected.question
  && (!expected.provision || found.provisions.includes(expected.provision));

/** @returns {Promise<{ name: string, ok: boolean, found: any }[]>} one line for every text and every answer to a question */
export async function runExamples() {
  const lines = [];
  for (const ticket of TICKETS) {
    for (const [name, version] of [['', ticket], [' changed', { ...ticket, ...ticket.change }]]) {
      openTicket({ key: ticket.key, summary: version.summary, description: version.description });
      const reply = await check();
      const found = seen(reply);
      lines.push({ name: ticket.id + name, ok: matches(version.expect, found), found });
      for (const option of reply.result?.question?.options ?? []) {
        const next = seen(await check(mergeAnswers({}, option)));
        const then = version.expect.then;
        lines.push({ name: `${ticket.id}${name}: ${option.label}`, ok: option.value !== then.role || matches(then, next), found: next });
      }
    }
  }
  return lines;
}
