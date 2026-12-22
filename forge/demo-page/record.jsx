// The part of record.mjs that needs the app's code: it runs every example through the app's own Jira resolvers.
import '../src/index.js';
import { displayLabel, mergeAnswers, requestPayload } from '../src/frontend/components/model.js';
import { BACKLOG } from './backlog.js';
import { invoke } from './stand-ins/forge-bridge.js';
import { openTicket } from './ticket-store.js';
import { changed, EPICS, IDEAS, OWN, TICKETS } from './tickets.js';

const check = (answers = {}) => invoke('classifyIssue', requestPayload(answers));
const seen = (reply) => {
  const { verdict, question, system, duty_count: duties } = reply.result ?? {};
  if (question) return { label: null, question: question.id };
  return { label: verdict ? displayLabel(verdict.label, verdict.plain_label) : reply.code ?? reply.error, provisions: (verdict?.triggers ?? []).map(({ provision }) => provision), role: system?.role, duties };
};
const matches = (expected, found) => found.label === expected.label && found.question === expected.question
  && (!expected.provision || found.provisions.includes(expected.provision));

/** One line for every answer to the question that the open ticket got. */
async function answersTo(reply, { expect: { then } }, name) {
  const lines = [];
  for (const option of reply.result?.question?.options ?? []) {
    const found = seen(await check(mergeAnswers({}, option)));
    lines.push({ name: `${name}: ${option.label}`, ok: option.value !== then.role || matches(then, found), found });
  }
  return lines;
}

/** @returns {Promise<{ name: string, ok: boolean, found: any }[]>} one line for every text and every answer to a question */
export async function runExamples() {
  const lines = [];
  for (const ticket of TICKETS) {
    for (const [name, version] of [['', ticket], [' changed', changed(ticket)]]) {
      openTicket(version);
      const reply = await check();
      const found = seen(reply);
      lines.push({ name: ticket.id + name, ok: matches(version.expect, found), found });
      if (version.linked) {
        const { alone, checks } = await invoke('graphImpact', { graphSnapshot: reply.graph.snapshot });
        lines.push({ name: `${ticket.id}${name}: without its linked work`, ok: alone?.verdict?.label === version.expect.alone, found: { label: alone?.verdict?.label, checks } });
      }
      lines.push(...await answersTo(reply, version, ticket.id + name));
    }
  }
  for (const idea of IDEAS) {
    openTicket({ ...idea, key: OWN.key });
    const reply = await check();
    const found = seen(reply);
    lines.push({ name: idea.description, ok: matches(idea.expect, found), found }, ...await answersTo(reply, idea, idea.picture));
  }
  for (const epic of EPICS) {
    openTicket(epic);
    const found = seen(await check());
    lines.push({ name: `${epic.key} by itself`, ok: matches(epic.expect, found), found });
  }
  return lines;
}

const KEYS_PER_CALL = 4;
/** One line for every work item of the example backlog, as the app's X-ray sees it. */
export async function runBacklog() {
  const keys = (await invoke('xrayStart')).candidates.map(({ key }) => key);
  const checked = new Map();
  while (keys.length) for (const result of (await invoke('xrayCheck', { keys: keys.splice(0, KEYS_PER_CALL) })).results) checked.set(result.key, result);
  return BACKLOG.map(({ key, summary, expect = { outcome: undefined } }) => {
    const { outcome, label, quote, questionId: question, saysAi, reason } = checked.get(key) ?? {};
    const found = { outcome, label, provision: quote?.provision, question, saysAi, reason };
    return { name: `${key} ${summary}`, ok: Object.entries(expect).every(([field, value]) => found[field] === value), found };
  });
}
