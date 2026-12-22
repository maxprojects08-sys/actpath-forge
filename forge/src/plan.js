// Compliance plan: turn the duties of a classified work item into Jira sub-tasks, one per duty, with the legal
// start date as due date, the article and its EUR-Lex link. An epic gets child work items instead. Idempotent: each
// one carries a label naming its duty, so running it again only creates what is missing.
import api, { route } from '@forge/api';
import { ActPathError } from './actpath.js';

export const PLAN_LABEL = 'actpath-plan';
const MAX_ITEMS = 50; // Jira's bulk create limit; the largest role (provider of a high-risk system) has about 20.

const dutyLabel = (id) => `actpath-duty-${String(id).toLowerCase().replace(/[^a-z0-9_-]+/g, '-')}`.slice(0, 255);

/** The body of a Jira answer, or null. An outage answers with a web page: then the HTTP status says what happened. */
async function read(response) {
  const text = typeof response.text === 'function' ? await response.text() : JSON.stringify(await response.json());
  try { return text ? JSON.parse(text) : null; } catch (error) {
    if (response.ok) throw error;
    return null;
  }
}

async function json(response, what) {
  if (response.status === 404) throw new ActPathError(`${what} was not found, or you do not have permission to see it.`, 404);
  if (response.status === 403 || response.status === 401) throw new ActPathError(`You do not have permission to ${what.toLowerCase()}.`, 403);
  const body = await read(response);
  if (!response.ok) {
    const detail = [...(body?.errorMessages ?? []), ...Object.values(body?.errors ?? {})].join(' ');
    throw new ActPathError(`Jira refused to ${what.toLowerCase()}${detail ? `: ${detail}` : ` (HTTP ${response.status})`}.`, response.status);
  }
  return body;
}

const today = () => new Date().toISOString().slice(0, 10);

/** A work item the plan created is a task, not an AI system: refuse to classify, save or review it. */
export function refusePlanItem(issue) {
  if (!(issue?.labels ?? []).includes(PLAN_LABEL)) return;
  const parent = issue.parentKey ?? 'its parent work item';
  throw new ActPathError(`This work item is part of the ActPath compliance plan for ${parent}. Run the check on ${parent}.`, 400, 'plan_item');
}

/**
 * Classify for the plan with every duty (all_duties). A backend that predates the flag rejects it; then fall back to
 * the usual list, and the preview says how many duties it covers.
 */
export async function classifyForPlan(classify, request) {
  try {
    return await classify({ ...request, all_duties: true });
  } catch (error) {
    if (error instanceof ActPathError && error.code === 'api_rejected') return classify(request);
    throw error;
  }
}

/** One sub-task per duty of the result, in date order. Pure: no Jira calls. */
export function planItems(result) {
  if (result?.status !== 'classified') throw new ActPathError('Answer the open question first: the plan needs a verdict.', 400);
  if (result.verdict?.label === 'PROHIBITED') {
    throw new ActPathError('This system may be a banned practice under Article 5. There is nothing to plan: stop and get a legal review.', 400, 'prohibited');
  }
  const duties = [...(result.duties ?? [])].sort((a, b) => String(a.applies_from ?? '').localeCompare(String(b.applies_from ?? '')));
  if (!duties.length) throw new ActPathError('This result has no AI Act duties for your role, so there is nothing to plan.', 400, 'no_duties');
  return duties.slice(0, MAX_ITEMS).map((duty) => ({
    dutyId: duty.id,
    label: dutyLabel(duty.id),
    summary: `AI Act: ${duty.title} (${duty.article})`.slice(0, 255),
    title: duty.title,
    article: duty.article,
    url: duty.eurlex_url ?? null,
    appliesFrom: duty.applies_from ?? null,
    alreadyApplies: Boolean(duty.applies_from && duty.applies_from <= today()),
    detail: duty.summary ?? '',
  }));
}

/** Compare captured Jira due dates with the dates of the current obligations. */
export function planDrift(existing, result) {
  const empty = { moved: [], missing: [], obsolete: [] };
  if (result?.status !== 'classified' || result.verdict?.label === 'PROHIBITED') return empty;
  const duties = result.duties ?? [];
  const byLabel = new Map(duties.map((duty) => [dutyLabel(duty.id), duty]));
  const knownIds = result.duty_ids ?? duties.map((duty) => duty.id);
  const complete = Array.isArray(result.duty_ids) || Number(result.duty_count ?? duties.length) <= duties.length;
  const active = new Set(knownIds.map(dutyLabel));
  const covered = new Set();
  for (const task of existing) {
    for (const label of task.fields?.labels ?? []) {
      if (!label.startsWith('actpath-duty-')) continue;
      covered.add(label);
      const duty = byLabel.get(label);
      const oldDue = task.fields?.duedate;
      if (duty && oldDue && duty.applies_from && oldDue !== duty.applies_from) {
        empty.moved.push({ key: task.key, dutyId: duty.id, article: duty.article, oldDue, newDue: duty.applies_from });
      } else if (complete && !active.has(label)) {
        empty.obsolete.push({ key: task.key, label, summary: task.fields?.summary ?? task.key });
      }
    }
  }
  empty.missing = duties.filter((duty) => !covered.has(dutyLabel(duty.id)));
  return empty;
}

function descriptionAdf(item, result, parentKey) {
  const text = (value, marks) => ({ type: 'text', text: value, ...(marks ? { marks } : {}) });
  const paragraph = (...content) => ({ type: 'paragraph', content });
  const article = item.url ? text(item.article, [{ type: 'link', attrs: { href: item.url } }]) : text(item.article);
  return {
    type: 'doc',
    version: 1,
    content: [
      paragraph(text(item.detail || item.title)),
      paragraph(text('Legal basis: ', [{ type: 'strong' }]), article, text(' of Regulation (EU) 2024/1689 (EU AI Act).')),
      paragraph(
        text('Applies from: ', [{ type: 'strong' }]),
        text(item.appliesFrom ? `${item.appliesFrom}${item.alreadyApplies ? ' (already applies)' : ''}` : 'date not set by the Act'),
      ),
      paragraph(text(`From the ActPath check of ${parentKey}: ${result.verdict?.label ?? ''}${result.system?.role ? `, role ${result.system.role}` : ''}.`)),
      paragraph(text(result.disclaimer || 'Legal information, not legal advice.', [{ type: 'em' }])),
    ],
  };
}

/** Sub-tasks of the work item that an earlier plan created, by duty label. */
async function existingDuties(issue, includeStatus = false) {
  const fields = ['labels', 'summary', 'duedate'];
  if (includeStatus) fields.push('status');
  const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql: `parent = "${issue.key}" AND labels = "${PLAN_LABEL}"`, maxResults: 100, fields }),
  });
  const data = await json(response, `Read the sub-tasks of ${issue.key}`);
  return upToDate(data?.issues ?? [], issue);
}

/**
 * Jira's search is a few seconds behind: a page reloaded right after the plan was made would offer to create the
 * sub-tasks again. The work item's own list of sub-tasks is always current. `unseen` ones are known by their title only.
 */
function upToDate(found, issue) {
  // An epic does not list its children, and the register's rows come without the list.
  if (!issue.subtasks || issue.hierarchyLevel > 0) return found;
  const current = new Set(issue.subtasks.map(({ key }) => key));
  const known = new Set(found.map(({ key }) => key));
  const unseen = issue.subtasks.filter(({ key, summary }) => !known.has(key) && /^AI Act: .+\((?:Article|Annex)/.test(summary));
  return [...found.filter(({ key }) => current.has(key)), ...unseen.map(({ key, summary }) => ({ key, unseen: true, fields: { summary, labels: [PLAN_LABEL] } }))];
}

/**
 * The work type for a duty: a sub-task, or one level down when the work item is an epic or higher. Jira supports
 * sub-tasks only below standard work items. Types are found by level, because their names depend on the site.
 */
async function dutyType({ projectKey, hierarchyLevel }) {
  const response = await api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`, {
    headers: { Accept: 'application/json' },
  });
  const data = await json(response, `Read the work types of project ${projectKey}`);
  const types = data?.issueTypes ?? data?.values ?? [];
  if (hierarchyLevel > 0) {
    const below = types.filter((t) => t.hierarchyLevel === hierarchyLevel - 1);
    const type = below.find((t) => /task|tarea/i.test(t.name)) ?? below[0];
    if (!type) throw new ActPathError(`Project ${projectKey} has no work type one level below this one. Plan the duties on a task or story.`, 400, 'no_subtask_type');
    return type;
  }
  const type = types.find((t) => t.subtask === true);
  if (!type) throw new ActPathError(`Project ${projectKey} has no sub-task work type, so ActPath cannot add a plan here.`, 400, 'no_subtask_type');
  return type;
}

/** What the plan would add: every item, marked with the sub-task that already covers it. */
export async function readPlanTasks(issue, { includeStatus = false } = {}) {
  refusePlanItem(issue);
  if (issue.isSubtask) throw new ActPathError(`${issue.key} is a sub-task. Run the plan on its parent work item.`, 400, 'is_subtask');
  return existingDuties(issue, includeStatus);
}

export async function previewPlan(issue, result, tasks) {
  refusePlanItem(issue);
  if (issue.isSubtask) throw new ActPathError(`${issue.key} is a sub-task. Run the plan on its parent work item.`, 400, 'is_subtask');
  const items = planItems(result);
  const labels = new Map(items.map((item) => [item.summary, item.label]));
  const found = (tasks ?? await existingDuties(issue)).map((task) => (task.unseen && labels.has(task.fields.summary)
    ? { ...task, fields: { ...task.fields, labels: [PLAN_LABEL, labels.get(task.fields.summary)] } } : task));
  const existing = new Map(found.flatMap((task) => (task.fields?.labels ?? []).map((label) => [label, task.key])));
  const withState = items.map((item) => ({ ...item, existingKey: existing.get(item.label) ?? null }));
  return {
    issueKey: issue.key,
    verdict: result.verdict?.label ?? null,
    role: result.system?.role ?? null,
    childItems: issue.hierarchyLevel > 0, // an epic: child work items, not sub-tasks
    items: withState,
    drift: planDrift(found, result),
    toCreate: withState.filter((i) => !i.existingKey).length,
    alreadyPlanned: withState.filter((i) => i.existingKey).length,
    dutyCount: Math.max(Number(result.duty_count) || 0, items.length),
    // Duties the backend did not list (an older backend sends at most 12): run the plan again once it lists them.
    notListed: Math.max((Number(result.duty_count) || 0) - (result.duties ?? []).length, 0),
  };
}

/** Create the missing sub-tasks. Running it twice creates nothing the second time. */
export async function createPlan(issue, result) {
  const preview = await previewPlan(issue, result);
  const missing = preview.items.filter((i) => !i.existingKey);
  if (!missing.length) return { ...preview, created: [] };
  const type = await dutyType(issue);
  const noun = preview.childItems ? 'work items' : 'sub-tasks';
  const fields = (item, withDue) => ({
    project: { key: issue.projectKey },
    parent: { key: issue.key },
    issuetype: { id: type.id },
    summary: item.summary,
    description: descriptionAdf(item, result, issue.key),
    labels: [PLAN_LABEL, item.label],
    ...(withDue && item.appliesFrom ? { duedate: item.appliesFrom } : {}),
  });
  /**
   * Send one batch. Jira creates what it can and answers per element: `issues` holds the created ones in the order they
   * were sent, and each error names its element, so a key is matched to its duty by leaving out the refused ones.
   */
  const send = async (items, withDue) => {
    const response = await api.asUser().requestJira(route`/rest/api/3/issue/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ issueUpdates: items.map((item) => ({ fields: fields(item, withDue) })) }),
    });
    const data = await read(response);
    const errors = data?.errors ?? [];
    const issues = data?.issues ?? [];
    const refusedAt = new Set(errors.map((error) => error.failedElementNumber));
    // Nothing created: every element was refused, whatever the errors name.
    const refused = issues.length ? items.filter((_, i) => refusedAt.has(i)) : items;
    const accepted = items.filter((item) => !refused.includes(item));
    return { status: response.status, errors, refused, created: issues.map(({ key }, i) => ({ key, dutyId: accepted[i]?.dutyId, summary: accepted[i]?.summary })) };
  };
  let outcome = await send(missing, true);
  const created = [...outcome.created];
  // A project whose create screen has no due date refuses every duty that has one: send those once more without it.
  const withoutDueDates = /duedate/i.test(JSON.stringify(outcome.errors));
  if (withoutDueDates) {
    outcome = await send(outcome.refused, false);
    created.push(...outcome.created);
  }
  if (!created.length) {
    if (outcome.status === 401 || outcome.status === 403) throw new ActPathError(`You do not have permission to create ${noun} in ${issue.projectKey}.`, 403);
    const detail = outcome.errors.map((e) => [...(e.elementErrors?.errorMessages ?? []), ...Object.values(e.elementErrors?.errors ?? {})].join(' ')).find(Boolean);
    throw new ActPathError(`Jira did not create the ${noun}${detail ? `: ${detail}` : ` (HTTP ${outcome.status})`}.`, outcome.status >= 400 ? outcome.status : 502);
  }
  return { ...preview, created, failed: missing.length - created.length, withoutDueDates };
}


/** Re-read the current plan and update the dates that still differ. A retry skips already updated sub-tasks. */
export async function updatePlanDates(issue, result) {
  const preview = await previewPlan(issue, result);
  const settled = await Promise.allSettled(preview.drift.moved.map(async ({ key, newDue }) => {
    await json(await api.asUser().requestJira(route`/rest/api/3/issue/${key}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fields: { duedate: newDue } }),
    }), `Update the due date of ${key}`);
    return key;
  }));
  return {
    updated: settled.flatMap((outcome) => outcome.status === 'fulfilled' ? [outcome.value] : []),
    failed: settled.flatMap((outcome, index) => outcome.status === 'rejected' ? [preview.drift.moved[index].key] : []),
  };
}
