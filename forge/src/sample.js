// "Start here" on the AI Act register: creates example work items in a project the user picks, as
// the user, so a first-time evaluator sees ActPath work without writing descriptions. Running it twice reuses the
// work items it made before (found by their label and summary). Nothing is created without the user's click.
import { randomUUID } from 'node:crypto';
import { kvs } from '@forge/kvs';
import api, { route } from '@forge/api';
import { ActPathError } from './actpath.js';
import { readSavedResult } from './jira.js';

export const SAMPLE_LABEL = 'actpath-sample';
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,9}$/;

const ledgerKey = (project, role) => `judge-sample:v1:jira:${project}:${role}`;
const lockKey = (project) => `judge-sample:v1:lock:${project}`;
const markerPattern = /^actpath-attempt-[0-9a-f-]{36}$/;
// Jira's search catches up within seconds. After this long, an attempt it cannot find did not create anything.
const PENDING_MS = 10 * 60_000;
const uncertainCreate = () => new ActPathError(
  'Jira has not confirmed an earlier sample creation yet. Retry Start here in ten minutes, or choose another project now; no duplicate will be created while its outcome is uncertain.', 503, 'sample_unconfirmed',
);

function validProject(projectKey) {
  const project = String(projectKey ?? '').trim().toUpperCase();
  if (!PROJECT_KEY.test(project)) throw new ActPathError('Choose a Jira project for the sample work items.', 400);
  return project;
}

// Forge stops a resolver at 25 s and the page then learns nothing. Answer before that with what is done.
const BUDGET_MS = 21_000;
const LOCK_MS = 60_000;
const sampleBusy = () => new ActPathError('Another sample operation is running in this project, or storage is unavailable. Wait a minute, then try again.', 503, 'sample_busy');

async function withSampleLock(project, run) {
  const key = lockKey(project);
  const lock = { token: randomUUID(), expires: Date.now() + LOCK_MS };
  const take = () => kvs.set(key, lock, { keyPolicy: 'FAIL_IF_EXISTS', ttl: { value: 1, unit: 'MINUTES' } });
  try {
    await take();
  } catch {
    // A Forge invocation is limited to 25 s and ends without running `finally`, and Forge may keep an expired key for
    // up to 48 hours. So the lock carries its own end time: take over one that has run out. A lock that is still
    // valid, one without an end time, or storage that does not answer all block. Never create or reset without it.
    try {
      const held = await kvs.get(key);
      if (held && !(held.expires <= Date.now())) throw sampleBusy();
      await kvs.delete(key);
      await take();
    } catch { throw sampleBusy(); }
  }
  try { return await run(); }
  finally {
    try { if ((await kvs.get(key))?.token === lock.token) await kvs.delete(key); } catch { /* it runs out by itself */ }
  }
}

const jiraRequest = (path, init = {}) => api.asUser().requestJira(path, {
  ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) },
});

function matchesOwnedIssue(issue, record, project, role) {
  return String(issue?.id) === String(record?.id)
    && issue.fields?.project?.key === project
    && issue.fields?.summary === SAMPLE[role].summary
    && (issue.fields?.labels ?? []).includes(SAMPLE_LABEL)
    && (!record.marker || (issue.fields?.labels ?? []).includes(record.marker));
}

async function readOwnedIssue(record, project, role, jira = jiraRequest) {
  if (!record?.id || !/^\d+$/.test(String(record.id))) return null;
  const response = await jira(route`/rest/api/3/issue/${record.id}?fields=project,summary,labels,subtasks`);
  if (response.status === 404 || response.status === 403 || response.status === 401) return null;
  const issue = await body(response, 'read an earlier sample');
  return matchesOwnedIssue(issue, record, project, role) ? issue : null;
}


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
    description: 'Chatbot answering customer questions on our website',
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
  bankCredit: {
    summary: 'Bank credit-scoring model',
    description: 'Our bank builds an AI model that evaluates individual consumers’ creditworthiness and decides whether to approve their loans. '
      + 'We are subject to internal-governance requirements under Union financial services law, and the model is directly connected to our lending service.',
    save: false, // The evaluator must confirm the financial-sector facts before the result is saved.
    setting: 'financialSectorEnabled', // Without that admin setting it is only a second high-risk example, so it is not created.
  },
};

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

async function body(response, what, advice = '') {
  if (response.status === 401 || response.status === 403) throw new ActPathError(`You do not have permission to ${what}.`, 403);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let detail = '';
    try {
      const data = JSON.parse(text);
      detail = Object.values(data?.errors ?? {}).concat(data?.errorMessages ?? []).join(' ');
    } catch { /* not JSON */ }
    // Jira's reason for a 400 is the only thing the user can act on. Leave the status code out of it: the panels replace
    // a message that carries one with a general "try again", which cannot help here.
    if (response.status === 400) throw new ActPathError(`Jira could not ${what}${detail ? `: ${detail}` : '.'}${advice}`, 400);
    throw new ActPathError(`Jira could not ${what} (HTTP ${response.status}).${detail ? ` ${detail}` : ''}`, response.status);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// The register preselects the first project. Software projects come with the epic that gives the hiring story its
// context, service desks do not. Product discovery comes last: Atlassian documents the issue panel for Jira and
// Jira Service Management only.
const PROJECT_TYPES = ['software', 'service_desk', 'business'];
const projectRank = ({ projectTypeKey: type }) => {
  if (type === 'product_discovery') return PROJECT_TYPES.length + 1;
  const rank = PROJECT_TYPES.indexOf(type);
  return rank < 0 ? PROJECT_TYPES.length : rank;
};

/** Projects where the current user can create work items, for the project picker (first 50; software first, then by name). */
export async function sampleProjects() {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/project/search?action=create&maxResults=50&orderBy=name`,
    { headers: { Accept: 'application/json' } },
  );
  const data = await body(response, 'list projects');
  return (data?.values ?? []).sort((a, b) => projectRank(a) - projectRank(b)).map((p) => ({ key: p.key, name: p.name }));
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
 * A sample with a `setting` is created only when that admin setting is on. Returns the work items with what happened to each.
 */
export async function createSampleData(projectKey, { classifyAndSave, settings = {} }) {
  const project = validProject(projectKey);
  return withSampleLock(project, () => createInProject(project, classifyAndSave, settings));
}

async function createInProject(project, classifyAndSave, settings) {
  const started = Date.now();
  const jira = jiraRequest;
  const meta = await body(await jira(route`/rest/api/3/issue/createmeta/${project}/issuetypes`), `read the work types of ${project}`);
  const types = pickTypes(meta?.issueTypes ?? meta?.values);
  if (!types.story) throw new ActPathError(`${project} has no standard work type to create the samples with.`, 400);

  const findOrCreate = async (role, type, extra = {}) => {
    const item = SAMPLE[role];
    const ledger = ledgerKey(project, role);
    const record = await kvs.get(ledger);
    if (record?.pending) {
      // Only a unique attempt marker that was durably stored before POST can
      // recover an uncertain creation. A missing JQL hit may be indexing lag.
      if (!markerPattern.test(record.pending)) throw uncertainCreate();
      const jql = `project = "${project}" AND labels = "${record.pending}"`;
      const found = await body(await jira(route`/rest/api/3/search/jql?jql=${jql}&fields=project,summary,labels&maxResults=2`), 'confirm an earlier sample creation');
      const complete = !found?.nextPageToken && found?.isLast !== false;
      const nothingMade = complete && found?.issues?.length === 0 && Date.now() - record.at > PENDING_MS;
      if (!nothingMade) {
        if (found?.issues?.length !== 1 || !complete) throw uncertainCreate();
        const hit = found.issues[0];
        const confirmed = { id: String(hit.id), marker: record.pending };
        const existing = await readOwnedIssue(confirmed, project, role, jira);
        if (!existing) throw uncertainCreate();
        try { await kvs.set(ledger, confirmed); } catch { throw uncertainCreate(); }
        return { key: existing.key, created: false, owned: true };
      }
      // Forge stopped that run between storing the marker and creating the work item. Start this one again.
      try { await kvs.delete(ledger); } catch { throw uncertainCreate(); }
    } else if (record) {
      // The exact issue ID recorded at creation avoids duplicates during JQL
      // indexing delay and never adopts another issue with a similar label.
      const existing = await readOwnedIssue(record, project, role, jira);
      if (existing) return { key: existing.key, created: false, owned: true };
      throw new ActPathError('An earlier sample is no longer visible or its sample label/title or creation marker changed. Leave it untouched and choose another project, or ask a project admin to check it.', 400);
    }
    const jql = `project = "${project}" AND labels = ${SAMPLE_LABEL} AND summary ~ "\\"${item.summary}\\""`;
    const found = await body(await jira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=10`), 'search for earlier samples');
    const hit = (found?.issues ?? []).find((i) => i.fields?.summary === item.summary);
    if (hit) return { key: hit.key, created: false, owned: false };
    const marker = 'actpath-attempt-' + randomUUID();
    // Never submit a create unless its recovery marker has been stored first.
    // If even this write has an uncertain outcome, the next call fails closed.
    try { await kvs.set(ledger, { pending: marker, at: Date.now() }, { keyPolicy: 'FAIL_IF_EXISTS' }); }
    catch { throw uncertainCreate(); }
    const fields = { project: { key: project }, summary: item.summary, labels: [SAMPLE_LABEL, marker], issuetype: { id: type.id }, description: adf(item.description), ...extra };
    let response;
    try { response = await jira(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) }); }
    catch { throw uncertainCreate(); }
    // A definite validation/permission refusal did not create an issue.
    // The existing story-without-parent fallback may run only after this cleanup.
    if ([400, 401, 403].includes(response.status)) {
      try { await kvs.delete(ledger); } catch { throw uncertainCreate(); }
      await body(response, `create "${item.summary}"`, ' Choose another project, or ask an admin of this one to change its create screen.');
    }
    let made;
    try { made = await body(response, `create "${item.summary}"`); } catch { throw uncertainCreate(); }
    if (!/^\d+$/.test(String(made?.id ?? '')) || !made?.key) throw uncertainCreate();
    try { await kvs.set(ledger, { id: String(made.id), marker }); } catch { throw uncertainCreate(); }
    return { key: made.key, created: true, owned: true };
  };

  const items = [];
  const epic = types.epic ? await findOrCreate('epic', types.epic) : await findOrCreate('epic', types.task);
  items.push({ role: 'epic', ...epic, summary: SAMPLE.epic.summary });
  let story;
  try {
    story = await findOrCreate('story', types.story, types.epic ? { parent: { key: epic.key } } : {});
  } catch (error) {
    // Retry without a parent only on Jira's explicit create validation refusal.
    // Storage or visibility errors must never trigger a second creation attempt.
    if (!(error instanceof ActPathError) || error.status !== 400 || !error.message.startsWith('Jira could not create')) throw error;
    story = await findOrCreate('story', types.story);
  }
  items.push({ role: 'story', ...story, summary: SAMPLE.story.summary });
  // Only the epic/story relationship is sequential. Wait for every independent
  // create to finish before releasing the lock, even after a partial refusal.
  const independent = Object.entries(SAMPLE)
    .filter(([role, { setting }]) => role !== 'epic' && role !== 'story' && (!setting || settings[setting] === true));
  const prepared = await Promise.allSettled(independent.map(async ([role, item]) => ({
    role, ...await findOrCreate(role, types.task), summary: item.summary,
  })));
  const failed = prepared.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
  for (const result of prepared) items.push(result.value);

  const toSave = items.filter((item) => item.owned && SAMPLE[item.role].save);
  const save = async (item) => {
    // An earlier run made this item. What the user saved on it since then stays, without a second comment.
    const saved = item.created ? null : await readSavedResult(item.key);
    return saved?.riskLabel ? { verdict: saved.riskLabel, plainLabel: saved.plainLabel ?? null } : classifyAndSave(item.key);
  };
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('This took too long. Open it and run "EU AI Act check".')), Math.max(started + BUDGET_MS - Date.now(), 0));
  });
  const results = await Promise.allSettled(toSave.map((item) => Promise.race([save(item), late])));
  clearTimeout(timer);
  for (const [index, result] of results.entries()) {
    const item = toSave[index];
    if (result.status === 'fulfilled') {
      item.verdict = result.value?.verdict ?? null;
      if (result.value?.plainLabel) item.plainLabel = result.value.plainLabel;
      if (result.value?.question) item.question = result.value.question;
    } else {
      item.saveError = result.reason?.message ?? 'The result could not be saved.';
    }
  }
  return { projectKey: project, items };
}

/** Only IDs recorded at successful creation by this app can be deleted.
 * The current user must still see and be allowed to delete each item; never
 * cascade into subtasks. Legacy label-only samples are deliberately untouched.
 */
export async function resetSampleData(projectKey, { confirmed } = {}) {
  const project = validProject(projectKey);
  if (confirmed !== true) throw new ActPathError('Confirm reset before deleting sample work items.', 400);
  return withSampleLock(project, async () => {
    const deleted = [];
    const skipped = [];
    // Delete the story before its epic. No deletion of arbitrary payload keys.
    for (const role of Object.keys(SAMPLE).reverse()) {
      const ledger = ledgerKey(project, role);
      const record = await kvs.get(ledger);
      if (!record) continue;
      if (record.pending) {
        skipped.push({ role, reason: 'Creation has not been confirmed. Retry Start here once the sample is visible; reset left it untouched.' });
        continue;
      }
      try {
        const issue = await readOwnedIssue(record, project, role);
        if (!issue) { skipped.push({ role, reason: 'Sample no longer visible, moved or changed; left untouched.' }); continue; }
        if (issue.fields?.subtasks?.length) {
          skipped.push({ key: issue.key, role, reason: 'Has subtasks; left untouched to protect them.' });
          continue;
        }
        // Children of an epic (its compliance plan, or what the user added) are not in `subtasks`. Jira would keep
        // them but take away their parent.
        if (role === 'epic') {
          const jql = `parent = "${issue.key}" AND (labels IS EMPTY OR labels not in ("${SAMPLE_LABEL}"))`;
          const children = await body(await jiraRequest(route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=1`), 'read the child work items');
          if (children?.issues?.length) {
            skipped.push({ key: issue.key, role, reason: 'Has child work items; left untouched to protect them.' });
            continue;
          }
        }
        // Never allow Jira to cascade into children the seeder did not create.
        const response = await jiraRequest(route`/rest/api/3/issue/${record.id}?deleteSubtasks=false`, { method: 'DELETE' });
        await body(response, 'delete a sample work item');
        deleted.push(issue.key);
        try { await kvs.delete(ledger); } catch {
          skipped.push({ key: issue.key, role, reason: 'Removed in Jira, but the app could not clear its sample record.' });
        }
      } catch {
        skipped.push({ role, reason: 'Could not verify or delete the sample with your permissions.' });
      }
    }
    return { projectKey: project, deleted, skipped };
  });
}
