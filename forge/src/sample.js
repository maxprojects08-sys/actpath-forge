// "Start here" on the AI Act register: sample work items in a project the user picks, created as the user, so a
// first-time evaluator sees ActPath work without writing descriptions. It takes two steps, so no call comes near
// Forge's 25 s limit and the page can show real progress: createSampleData makes (or finds) the work items, then
// checkSample checks one of them and saves the result. Nothing is created without the user's click or created twice.
import { randomUUID } from 'node:crypto';
import * as storage from '@forge/kvs';
import api, { route } from '@forge/api';
import { ActPathError } from './actpath.js';
import { PROPERTY_KEY } from './jira.js';

const { kvs } = storage;
export const SAMPLE_LABEL = 'actpath-sample';
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,9}$/;
const INDEX_KEY = 'judge-sample:v1:index';
/** A Forge function stops at 25 s, so a lock older than this belongs to a run that was cut off. */
const LOCK_ABANDONED_MS = 26_000;
/** Jira's search shows a new work item within seconds. After this long, one it cannot find was never created. */
const PENDING_EXPIRED_MS = 120_000;

const LEDGER = 'judge-sample:v1:jira:';
const ledgerKey = (project, role) => `${LEDGER}${project}:${role}`;
const lockKey = (project) => `judge-sample:v1:lock:${project}`;
const markerPattern = /^actpath-attempt-[0-9a-f-]{36}$/;
// These two codes have no general text in the panels (ERROR_MESSAGES in model.js), so the sentences below reach the user.
const uncertainCreate = () => new ActPathError(
  'Jira has not confirmed an earlier sample creation yet. Try again in a moment: ActPath looks for it first, so it is not created twice.', 503, 'sample_unconfirmed',
);

/**
 * The sample set, in the order a newcomer should open them. `save` marks the ones checked and saved straight away, so
 * the register has rows. The others wait for the user: the tool that listens to support calls was never checked, the chatbot
 * needs one answer, the story gets its verdict from its epic (Teamwork Graph), and the payroll export uses no AI.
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
    description: 'We train the scoring model for the new ranking service and expose it behind the ranking service API.',
    save: false,
  },
  task: {
    summary: 'Customer support chatbot',
    description: 'Chatbot answering customer questions on our website',
    save: false,
  },
  workplaceEmotion: {
    summary: 'Help team leads look after support agents',
    description: 'We will use an AI tool that listens to support calls and tells team leads which of our agents sound stressed, '
      + 'so they can step in and help.',
    save: false,
  },
  loanScoring: {
    summary: 'Loan approval scoring',
    description: 'We use a vendor AI system to score the creditworthiness of people who apply for a loan. A loan officer makes the final decision.',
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
    save: false,
  },
};
const ROLES = Object.keys(SAMPLE);
/** What a sample was called in an earlier version, so that one made then can still be found and removed. */
const EARLIER_TITLES = { workplaceEmotion: ['Workplace emotion recognition'] };
const isTitleOf = (role, summary) => summary === SAMPLE[role].summary || Boolean(EARLIER_TITLES[role]?.includes(summary));

function validProject(projectKey) {
  const project = String(projectKey ?? '').trim().toUpperCase();
  if (!PROJECT_KEY.test(project)) throw new ActPathError('Choose a Jira project for the sample work items.', 400);
  return project;
}

async function withSampleLock(project, run) {
  const key = lockKey(project);
  const token = randomUUID();
  const take = () => kvs.set(key, { token, at: Date.now() }, { keyPolicy: 'FAIL_IF_EXISTS', ttl: { value: 1, unit: 'MINUTES' } });
  try { await take(); } catch {
    // Fail closed while another run may be alive. Forge can remove expired records late, so do not wait for the TTL
    // of a run that was cut off: the ledger below, not this lock, is what prevents a second creation.
    try {
      const held = await kvs.get(key);
      // Version 5.5 stored the end time instead. One without any time counts as still running. (Strings have an `at` method, hence typeof.)
      const over = typeof held?.at === 'number' ? Date.now() - held.at >= LOCK_ABANDONED_MS : held?.expires <= Date.now();
      if (!over) throw new Error('held');
      await kvs.delete(key);
      await take();
    } catch {
      throw new ActPathError(`ActPath is still working on the samples in ${project}. Wait half a minute, then try again.`, 503, 'sample_busy');
    }
  }
  try { return await run(); }
  finally {
    try { if ((await kvs.get(key))?.token === token) await kvs.delete(key); } catch { /* the TTL cleans up the lock */ }
  }
}

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function jiraRequest(path, init = {}) {
  const send = () => api.asUser().requestJira(path, {
    ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const response = await send();
  if (response.status !== 429) return response;
  // Several work items are created at once. If Jira asks to slow down, wait as long as it says (within reason) and send it once more.
  await wait(Math.min(Math.max(Number(response.headers?.get?.('Retry-After')) || 1, 1), 5) * 1000);
  return send();
}

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

/** What Jira said about a refused request, in its own words and as whole sentences. */
async function jiraReason(response) {
  try {
    const data = JSON.parse(await response.text());
    const words = Object.values(data?.errors ?? {}).concat(data?.errorMessages ?? []).map((text) => String(text).trim()).filter(Boolean);
    return { fields: data?.errors ?? {}, text: words.map((text) => (/[.!?]$/.test(text) ? text : `${text}.`)).join(' ') };
  } catch { return { fields: {}, text: '' }; }
}

async function body(response, what) {
  if (response.status === 401 || response.status === 403) throw new ActPathError(`You do not have permission to ${what}.`, 403);
  if (!response.ok) {
    const { text } = await jiraReason(response);
    throw new ActPathError(`Jira could not ${what}.${text ? ` ${text}` : ''} Try again in a moment.`, response.status);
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
  const data = await body(await jiraRequest(route`/rest/api/3/project/search?action=create&maxResults=50&orderBy=name`), 'list projects');
  return [...(data?.values ?? [])].sort((a, b) => projectRank(a) - projectRank(b)).map((p) => ({ key: p.key, name: p.name }));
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

function matchesOwnedIssue(issue, record, project, role) {
  const labels = issue?.fields?.labels ?? [];
  return String(issue?.id) === String(record?.id)
    && issue.fields?.project?.key === project
    && isTitleOf(role, issue.fields?.summary)
    && labels.includes(SAMPLE_LABEL)
    && (!record.marker || labels.includes(record.marker));
}

/** The samples with these IDs that the user can see, by ID, with what is saved on them. One call, not from the search index. */
async function readIssues(ids) {
  const wanted = [...new Set(ids.map(String).filter((id) => /^\d+$/.test(id)))].slice(0, 100);
  if (!wanted.length) return new Map();
  const data = await body(await jiraRequest(route`/rest/api/3/issue/bulkfetch`, {
    method: 'POST',
    body: JSON.stringify({ issueIdsOrKeys: wanted, fields: ['project', 'summary', 'labels'], properties: [PROPERTY_KEY] }),
  }), 'read the earlier samples');
  return new Map((data?.issues ?? []).map((issue) => [String(issue.id), issue]));
}

/** One sample for the page: what it is, where it is and what is saved on it. `check` means its check is still to be run. */
function sampleItem(role, issue, extra = {}) {
  const saved = issue.properties?.[PROPERTY_KEY];
  const verdict = saved?.riskLabel ?? null;
  return {
    role, key: issue.key, summary: issue.fields?.summary ?? SAMPLE[role].summary, verdict, plainLabel: saved?.plainLabel ?? null,
    check: SAMPLE[role].save && !verdict, ...extra,
  };
}

// ---- Where the samples are: one small site-wide record (IDs and keys only) for the register and the guided tour ----

async function readIndex(store = kvs) {
  return (await store.get(INDEX_KEY))?.projects ?? {};
}

async function updateIndex(project, change) {
  try {
    const projects = { ...await readIndex() };
    const items = change(projects[project]?.items ?? {});
    delete projects[project];
    const kept = Object.entries(projects).sort(([, a], [, b]) => b.at - a.at).slice(0, 19);
    await kvs.set(INDEX_KEY, { projects: { ...(Object.keys(items).length ? { [project]: { at: Date.now(), items } } : {}), ...Object.fromEntries(kept) } });
  } catch { /* the index only helps to find the samples again; the ledger stays the record of what was created */ }
}

/** Which sample a work item is, and the keys of the others, or null. One storage read, no Jira call. */
export async function sampleFor(issueId, store = kvs) {
  const id = String(issueId ?? '');
  if (!/^\d+$/.test(id)) return null;
  for (const [projectKey, { items }] of Object.entries(await readIndex(store))) {
    const role = Object.keys(items).find((name) => items[name].id === id);
    if (role) return { role, projectKey, keys: Object.fromEntries(Object.entries(items).map(([name, item]) => [name, item.key])) };
  }
  return null;
}

/** The samples ActPath made before it kept the index, from the record of each creation, in the shape of the index. */
async function recordedSamples() {
  const { results } = await kvs.query().where('key', storage.WhereConditions.beginsWith(LEDGER)).limit(100).getMany();
  const projects = {};
  for (const { key, value } of results) {
    const [project, role] = key.slice(LEDGER.length).split(':');
    if (value?.id && Object.hasOwn(SAMPLE, role)) (projects[project] ??= { at: 0, items: {} }).items[role] = { id: value.id, marker: value.marker };
  }
  return projects;
}

/** The samples made last that the user can still see, or null when there are none. */
async function existingSamples() {
  return await visibleSamples(await readIndex()) ?? visibleSamples(await recordedSamples());
}

async function visibleSamples(byProject) {
  const projects = Object.entries(byProject).sort(([, a], [, b]) => b.at - a.at);
  const issues = await readIssues(projects.flatMap(([, { items }]) => Object.values(items).map(({ id }) => id)));
  for (const [projectKey, { items }] of projects) {
    const visible = ROLES.filter((role) => items[role] && matchesOwnedIssue(issues.get(items[role].id), items[role], projectKey, role))
      .map((role) => sampleItem(role, issues.get(items[role].id)));
    if (visible.length) return { projectKey, items: visible };
  }
  return null;
}

/** What "Start here" needs to open: the projects to choose from, and the samples that are already there. */
export async function sampleStart() {
  const [projects, samples] = await Promise.all([sampleProjects(), existingSamples().catch(() => null)]);
  return { projects, samples };
}

// ---- Create ----

/**
 * Jira hides an app's panel on a work item until somebody adds it there with the apps icon, and then keeps two
 * properties on the work item. A sample is created with the same two, so its check is open when a newcomer opens it.
 * `localId` names this installation: "ari:cloud:ecosystem::extension/<appId>/<environmentId>/static/<moduleKey>".
 */
function openPanel(localId) {
  const [installation] = /ari:cloud:ecosystem::extension(\/[0-9a-f-]{36}){2}/i.exec(String(localId ?? '')) ?? [];
  const now = new Date();
  return installation ? [
    { key: `${installation}/static/actpath-issue-panel`, value: [{ added: now.getTime(), id: randomUUID().slice(0, 8), collapsed: false }] },
    { key: 'issue.content.panel.customised.flag', value: { createdOn: now.toISOString() } },
  ] : null;
}

/**
 * Create the sample work items in a project, or find the ones ActPath made there before. A sample that could not be
 * made is reported in `failed` with the reason, and the rest are still usable.
 */
export async function createSampleData(projectKey, { localId } = {}) {
  const project = validProject(projectKey);
  return withSampleLock(project, () => createInProject(project, localId));
}

/** The earlier sample behind a ledger record, or null when it is gone, moved or renamed, so a new one can be made. */
async function trackedSample(project, role, record, issues) {
  if (!record) return null;
  if (!record.pending) {
    const issue = issues.get(String(record.id));
    return matchesOwnedIssue(issue, record, project, role) ? issue : null;
  }
  // An earlier run never learned whether Jira created this one. Only the marker stored before that attempt can tell,
  // and a missing search hit can be the index catching up.
  if (!markerPattern.test(record.pending)) throw uncertainCreate();
  const jql = `project = "${project}" AND labels = "${record.pending}"`;
  const found = await body(await jiraRequest(route`/rest/api/3/search/jql?jql=${jql}&fields=project,summary,labels&maxResults=2`), 'confirm an earlier sample');
  const [issue, ...more] = found?.issues ?? [];
  if (!issue && Date.now() - (record.at ?? 0) > PENDING_EXPIRED_MS) return null;
  const confirmed = { id: String(issue?.id), key: issue?.key, marker: record.pending };
  if (!issue || more.length || found.nextPageToken || !matchesOwnedIssue(issue, confirmed, project, role)) throw uncertainCreate();
  try { await kvs.set(ledgerKey(project, role), confirmed); } catch { throw uncertainCreate(); }
  return issue;
}

/** Jira said no and created nothing: say why, in its words, and what to do about it. */
async function refusal(response, summary) {
  const { fields, text } = await jiraReason(response);
  const message = [401, 403].includes(response.status) ? 'You do not have permission to create work items in this project. Choose another project.'
    : response.status === 429 ? 'Jira is busy. Wait a moment, then try again.'
      : fields.labels ? 'The create screen of this project has no Labels field, which ActPath uses to find and remove its samples. Choose another project.'
        : `Jira did not accept "${summary}"${text ? `: ${text}` : '.'} Choose another project, or ask an admin of this one.`;
  // Another project can fix each of these, so the page shows this text and not the general one for the status.
  return Object.assign(new ActPathError(message, response.status, response.status === 429 ? 'sample_busy' : 'invalid_input'), { refused: response.status === 400 });
}

async function createIssue(project, role, type, extra, properties) {
  const { summary, description } = SAMPLE[role];
  const ledger = ledgerKey(project, role);
  const marker = `actpath-attempt-${randomUUID()}`;
  // Never send a create unless its recovery marker is stored first. If even this write has an uncertain outcome, the
  // next run finds the record and looks for the marker.
  try { await kvs.set(ledger, { pending: marker, at: Date.now() }, { keyPolicy: 'FAIL_IF_EXISTS' }); } catch { throw uncertainCreate(); }
  const fields = { project: { key: project }, summary, labels: [SAMPLE_LABEL, marker], issuetype: { id: type.id }, description: adf(description), ...extra };
  const create = (request) => jiraRequest(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify(request) });
  let response;
  try {
    response = await create(properties ? { fields, properties } : { fields });
    // An open panel is not worth losing the sample for. Jira created nothing yet, so the same request can go without it.
    if (properties && response.status === 400) response = await create({ fields });
  } catch { throw uncertainCreate(); }
  // A 4xx answer is definite: nothing was created, so another attempt is safe once the record is cleared.
  if (response.status >= 400 && response.status < 500 && response.status !== 408) {
    try { await kvs.delete(ledger); } catch { throw uncertainCreate(); }
    throw await refusal(response, summary);
  }
  let made;
  try { made = await body(response, `create "${summary}"`); } catch { throw uncertainCreate(); }
  if (!/^\d+$/.test(String(made?.id ?? '')) || !made?.key) throw uncertainCreate();
  try { await kvs.set(ledger, { id: String(made.id), key: made.key, marker }); } catch { throw uncertainCreate(); }
  return { id: String(made.id), key: made.key };
}

/** Link two samples as related, with the link type Jira has for that ("Relates"), or its first one. */
async function linkWorkItems(from, to) {
  const found = await body(await jiraRequest(route`/rest/api/3/issueLinkType`), 'read the link types');
  const types = found?.issueLinkTypes ?? [];
  const type = types.find(({ name }) => /^relates?$/i.test(name)) ?? types[0];
  if (!type) throw new ActPathError('Jira has no link types.', 400);
  await body(await jiraRequest(route`/rest/api/3/issueLink`, {
    method: 'POST', body: JSON.stringify({ type: { id: type.id }, inwardIssue: { key: from }, outwardIssue: { key: to } }),
  }), 'link the samples');
}

async function createInProject(project, localId) {
  const get = (path, what) => jiraRequest(path).then((response) => body(response, what));
  const [meta, found, records] = await Promise.all([
    get(route`/rest/api/3/issue/createmeta/${project}/issuetypes`, `read the work types of ${project}`),
    // Samples from before ActPath kept a ledger: use them, but never save on them or delete them.
    get(route`/rest/api/3/search/jql?jql=${`project = "${project}" AND labels = "${SAMPLE_LABEL}"`}&fields=summary&maxResults=100`, 'look for earlier samples'),
    Promise.all(ROLES.map((role) => kvs.get(ledgerKey(project, role)))),
  ]);
  const types = pickTypes(meta?.issueTypes ?? meta?.values);
  if (!types.story) throw new ActPathError(`${project} has no standard work type to create the samples with. Choose another project.`, 400);
  const ledger = new Map(ROLES.map((role, i) => [role, records[i]]));
  const untracked = found?.issues ?? [];
  const tracked = await readIssues(records.filter((record) => record?.id).map(({ id }) => id));

  const findOrCreate = async (role, type, extra) => {
    const earlier = await trackedSample(project, role, ledger.get(role), tracked);
    if (earlier) return { id: String(earlier.id), item: sampleItem(role, earlier, { created: false, owned: true }) };
    const other = ledger.get(role) ? null : untracked.find((issue) => isTitleOf(role, issue.fields?.summary));
    if (other) return { item: { ...sampleItem(role, other), created: false, owned: false, check: false } };
    if (ledger.get(role)) await kvs.delete(ledgerKey(project, role));
    const made = await createIssue(project, role, type, extra, openPanel(localId));
    return { id: made.id, item: sampleItem(role, made, { created: true, owned: true }) };
  };
  /** Try the shape that shows most, and a plainer one when Jira refuses it. Never after an uncertain outcome. */
  const withFallback = async (first, second) => {
    try { return await first(); } catch (error) {
      if (!error.refused) throw error;
      return second();
    }
  };

  const results = new Map();
  const errors = [];
  const attempt = async (role, run) => {
    try { const result = await run(); results.set(role, result); return result; } catch (error) { errors.push({ role, error }); return null; }
  };
  const hiring = async () => {
    const epic = await attempt('epic', () => (types.epic
      ? withFallback(() => findOrCreate('epic', types.epic), () => findOrCreate('epic', types.task))
      : findOrCreate('epic', types.task)));
    if (!epic) {
      errors.push({ role: 'story', error: new ActPathError('It belongs under Hiring assistant, which is not there yet.', 400) });
      return;
    }
    let apart = !types.epic;
    const alone = () => { apart = true; return findOrCreate('story', types.story); };
    const story = await attempt('story', () => (apart ? alone()
      : withFallback(() => findOrCreate('story', types.story, { parent: { key: epic.item.key } }), alone)));
    // Without an epic above it, a link tells ActPath the same. On its own words the story would read as minimal risk.
    if (story?.item.created && apart) {
      try { await linkWorkItems(story.item.key, epic.item.key); } catch {
        errors.push({ role: 'story', error: new ActPathError('It is there, but Jira did not link it to Hiring assistant, so a check of it misses what that work item says. Link the two, then check it.', 400) });
      }
    }
  };
  // Only the story depends on another sample (its epic), so everything else is created at the same time. Wait for all of
  // them before the lock is released, also after a failure.
  await Promise.all([hiring(), ...ROLES.filter((role) => role !== 'epic' && role !== 'story').map((role) => attempt(role, () => findOrCreate(role, types.task)))]);

  if (!results.size) throw ROLES.map((role) => errors.find((entry) => entry.role === role)).find(Boolean).error;
  const owned = ROLES.filter((role) => results.get(role)?.id);
  if (owned.length) {
    await updateIndex(project, (items) => ({ ...items, ...Object.fromEntries(owned.map((role) => [role, { id: results.get(role).id, key: results.get(role).item.key }])) }));
  }
  return {
    projectKey: project,
    items: ROLES.filter((role) => results.has(role)).map((role) => results.get(role).item),
    failed: ROLES.flatMap((role) => errors.filter((entry) => entry.role === role))
      .map(({ role, error }) => ({ role, summary: SAMPLE[role].summary, reason: error instanceof ActPathError ? error.message : 'Jira did not answer. Try again in a moment.' })),
  };
}

/**
 * Check one sample and save the result on it, through `classifyAndSave(issueKey)` from the caller, so it is saved the
 * way the panel saves. Only for samples ActPath created here and does not leave to the user.
 */
export async function checkSample(projectKey, role, { classifyAndSave }) {
  const project = validProject(projectKey);
  if (!Object.hasOwn(SAMPLE, role) || !SAMPLE[role].save) throw new ActPathError('This sample is left for you to check in its own panel.', 400);
  const record = await kvs.get(ledgerKey(project, role));
  const key = record?.id && (record.key ?? (await readIssues([record.id])).get(String(record.id))?.key);
  if (!key) throw new ActPathError('This sample work item is not there. Create the samples again.', 400);
  return { role, key, ...await classifyAndSave(key) };
}

// ---- Reset ----

/**
 * Remove the samples. Only IDs recorded when this app created them can be deleted, and only while they still carry the
 * sample label and title. The current user must be allowed to delete each one; sub-tasks are never deleted.
 */
export async function resetSampleData(projectKey, { confirmed } = {}) {
  const project = validProject(projectKey);
  if (confirmed !== true) throw new ActPathError('Confirm before the sample work items are removed.', 400);
  return withSampleLock(project, async () => {
    const deleted = new Map();
    const skipped = new Map();
    const remove = async (role) => {
      const { summary } = SAMPLE[role];
      const skip = (reason, key) => { skipped.set(role, { role, summary, ...(key ? { key } : {}), reason }); };
      const ledger = ledgerKey(project, role);
      try {
        const record = await kvs.get(ledger);
        if (!record) return;
        if (record.pending) { skip('Jira has not confirmed that it was created. Create the samples again first, then remove them.'); return; }
        const read = await jiraRequest(route`/rest/api/3/issue/${record.id}?fields=project,summary,labels,subtasks`);
        const issue = [401, 403, 404].includes(read.status) ? null : await body(read, 'read an earlier sample');
        if (!matchesOwnedIssue(issue, record, project, role)) { skip('It is no longer there, or someone moved, renamed or relabelled it, so ActPath left it alone.', issue?.key); return; }
        if (issue.fields?.subtasks?.length) { skip('It has sub-tasks, so ActPath left it and them alone.', issue.key); return; }
        // Children of an epic (its compliance plan, or what the user added) are not in `subtasks`. Jira would keep them
        // but take away their parent.
        if (role === 'epic') {
          const jql = `parent = "${issue.key}" AND (labels IS EMPTY OR labels not in ("${SAMPLE_LABEL}"))`;
          const children = await body(await jiraRequest(route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=1`), 'read its child work items');
          if (children?.issues?.length) { skip('It has child work items, so ActPath left it and them alone.', issue.key); return; }
        }
        // Never let Jira cascade into sub-tasks, even ones added a moment ago.
        await body(await jiraRequest(route`/rest/api/3/issue/${record.id}?deleteSubtasks=false`, { method: 'DELETE' }), 'delete this work item');
        deleted.set(role, issue.key);
        try { await kvs.delete(ledger); } catch { skip('It was removed in Jira, but ActPath could not clear its own note of it.', issue.key); }
      } catch (error) {
        skip(error instanceof ActPathError ? error.message : 'Jira did not answer. Try again in a moment.');
      }
    };
    // The story goes before its epic; the others do not depend on each other.
    await remove('story');
    await Promise.all(ROLES.filter((role) => role !== 'story').map(remove));
    if (deleted.size) await updateIndex(project, (items) => Object.fromEntries(Object.entries(items).filter(([role]) => !deleted.has(role))));
    return { projectKey: project, deleted: ROLES.filter((role) => deleted.has(role)).map((role) => deleted.get(role)), skipped: ROLES.filter((role) => skipped.has(role)).map((role) => skipped.get(role)) };
  });
}
