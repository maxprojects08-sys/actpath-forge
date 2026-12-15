// "Try with sample data" on the AI Act register: creates example work items in a project the user picks, as
// the user, so a first-time evaluator sees ActPath work without writing descriptions. Running it twice reuses the
// work items it made before (found by their label and summary). Nothing is created without the user's click.
import api, { route } from '@forge/api';
import { ActPathError } from './actpath.js';

export const SAMPLE_LABEL = 'actpath-sample';
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,9}$/;

/**
 * The sample set. The epic and the task are saved straight away so the register has rows; the story is left for the
 * user to check, because its own text says nothing about hiring and the verdict comes from its epic (Teamwork Graph).
 */
export const SAMPLE = {
  epic: {
    summary: 'Hiring assistant',
    description: 'We build an AI that ranks job applicants for our HR team, so recruiters see the strongest CVs first. '
      + 'HR makes the final decision on every candidate.',
    save: true,
  },
  story: {
    summary: 'Train the scoring model for the new ranking service',
    description: 'Train the scoring model for the new ranking service. Expose it behind the ranking service API.',
    save: false,
  },
  task: {
    summary: 'Customer support chatbot',
    description: 'We build a chatbot for our website. It answers customer questions about orders and returns.',
    save: true,
  },
  workplaceEmotion: {
    summary: 'Workplace emotion recognition',
    description: 'We use a vendor AI system to detect the emotions of employees at work from their webcam images during performance reviews.',
    save: true,
  },
  modelProvider: {
    summary: 'General-purpose AI model provider',
    description: 'We train and place our own general-purpose AI model on the EU market under our name for others to integrate across many tasks.',
    save: true,
  },
  spamFilter: {
    summary: 'Internal email spam filter',
    description: 'Our IT team uses a vendor machine learning model to filter spam in our internal mailbox.',
    save: true,
  },
  payrollExport: {
    summary: 'Rules-only payroll export',
    description: 'We do not use AI. A fixed script copies payroll records into a CSV each month.',
    save: true,
  },
};

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

async function body(response, what) {
  if (response.status === 401 || response.status === 403) throw new ActPathError(`You do not have permission to ${what}.`, 403);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let detail = '';
    try {
      const data = JSON.parse(text);
      detail = Object.values(data?.errors ?? {}).concat(data?.errorMessages ?? []).join(' ');
    } catch { /* not JSON */ }
    throw new ActPathError(`Jira could not ${what} (HTTP ${response.status}).${detail ? ` ${detail}` : ''}`, response.status);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/** Projects where the current user can create work items, for the project picker (first 50, by name). */
export async function sampleProjects() {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/project/search?action=create&maxResults=50&orderBy=name`,
    { headers: { Accept: 'application/json' } },
  );
  const data = await body(response, 'list projects');
  return (data?.values ?? []).map((p) => ({ key: p.key, name: p.name }));
}

/** Pick the epic and the standard work type (story, else task) a project offers. */
export function pickTypes(issueTypes) {
  const list = issueTypes ?? [];
  const epic = list.find((t) => t.hierarchyLevel === 1 && /epic/i.test(t.name)) ?? list.find((t) => t.hierarchyLevel === 1);
  const story = list.find((t) => t.hierarchyLevel === 0 && /story|historia/i.test(t.name))
    ?? list.find((t) => t.hierarchyLevel === 0 && !t.subtask);
  const task = list.find((t) => t.hierarchyLevel === 0 && /task|tarea/i.test(t.name) && !t.subtask) ?? story;
  return { epic, story, task };
}

/**
 * Create (or find) the sample work items in `projectKey` and save ActPath results on those marked `save`, using
 * `classifyAndSave(issueKey)` from the caller so the saved result goes through the same path as the panel.
 * Returns the work items with what happened to each.
 */
export async function createSampleData(projectKey, { classifyAndSave }) {
  const project = String(projectKey ?? '').trim().toUpperCase();
  if (!PROJECT_KEY.test(project)) throw new ActPathError('Choose a Jira project for the sample work items.', 400);
  const jira = (path, init = {}) => api.asUser().requestJira(path, {
    ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });

  const meta = await body(await jira(route`/rest/api/3/issue/createmeta/${project}/issuetypes`), `read the work types of ${project}`);
  const types = pickTypes(meta?.issueTypes ?? meta?.values);
  if (!types.story) throw new ActPathError(`${project} has no standard work type to create the samples with.`, 400);

  const findOrCreate = async (item, type, extra = {}) => {
    const jql = `project = "${project}" AND labels = ${SAMPLE_LABEL} AND summary ~ "\\"${item.summary}\\""`;
    const found = await body(await jira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=10`), 'search for earlier samples');
    const hit = (found?.issues ?? []).find((i) => i.fields?.summary === item.summary);
    if (hit) return { key: hit.key, created: false };
    const fields = { project: { key: project }, summary: item.summary, labels: [SAMPLE_LABEL], issuetype: { id: type.id }, description: adf(item.description), ...extra };
    const made = await body(await jira(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) }), `create "${item.summary}"`);
    return { key: made.key, created: true };
  };

  const items = [];
  const epic = types.epic ? await findOrCreate(SAMPLE.epic, types.epic) : await findOrCreate(SAMPLE.epic, types.task);
  items.push({ role: 'epic', ...epic, summary: SAMPLE.epic.summary });
  let story;
  try {
    story = await findOrCreate(SAMPLE.story, types.story, types.epic ? { parent: { key: epic.key } } : {});
  } catch {
    story = await findOrCreate(SAMPLE.story, types.story); // a project where the story cannot sit under the epic
  }
  items.push({ role: 'story', ...story, summary: SAMPLE.story.summary });
  for (const [role, item] of Object.entries(SAMPLE)) {
    if (role === 'epic' || role === 'story') continue;
    items.push({ role, ...await findOrCreate(item, types.task), summary: item.summary });
  }

  const toSave = items.filter((item) => SAMPLE[item.role].save);
  const results = await Promise.allSettled(toSave.map(async (item) => classifyAndSave(item.key)));
  for (const [index, result] of results.entries()) {
    const item = toSave[index];
    if (result.status === 'fulfilled') {
      item.verdict = result.value?.verdict ?? null;
      if (result.value?.question) item.question = result.value.question;
    } else {
      item.saveError = result.reason?.message ?? 'The result could not be saved.';
    }
  }
  return { projectKey: project, items };
}
