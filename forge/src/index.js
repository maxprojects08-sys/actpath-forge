// Forge entry points: the UI resolver for the Jira and Confluence panels, and one handler per Rovo/MCP action.
import * as resolverModule from '@forge/resolver';
import { ActPathError, ERROR_CODES, userInputs, buildRequest, classify, warmUp, withTimeLimit } from './actpath.js';
import { ENGINE_MODE } from './engine/mode.js';
import { surfaceError } from './frontend/components/model.js';
import { asUserJira, listClassified, readIssue, readSavedResult, saveResult, writeSavedResult } from './jira.js';
import { issueTextWithGraph, panelClassifyWithGraph, panelGraphContext, panelPublishFinding, panelWithdrawFinding } from './twg/index.js';
import { graphForPanel, panelIssueText } from './twg/panel-context.js';
import { readPage } from './confluence.js';
import { incidentState, incidentSubmit } from './incident.js';
import { mentionsAiSystem, saysNoAi, screeningNotices } from './screening.js';
import { bylineProperties, listClassifiedPages, readSavedPageResult, savePageResult } from './confluenceSave.js';
import { SAMPLE_LABEL, checkSample, createSampleData, resetSampleData, sampleStart } from './sample.js';
import { dismissTour, restartTour, tourState } from './tour.js';
import { DOSSIER_PREFIX, buildDossier } from './dossier/build.js';
import { publishDossier } from './dossier/publish.js';
import { createFria, readFriaSourcePage, refuseFriaPage } from './fria/publish.js';
import { registrationDuties, savedRegistrationEligible } from './registration/eligibility.js';
import { isRegistrationPage, publishRegistration, refuseRegistrationPage } from './registration/publish.js';
import { makeCompareWhatIf } from './rovo/whatif.js';
import { makeExportChecklist } from './rovo/checklist.js';
import { listPortfolio } from './rovo/portfolio.js';
import { forRovo } from './rovo/answer.js';
import { callerAccountId, callerCloudId, needsConsent, runsInConfluence } from './rovo/caller.js';
import { legalCitation, verdictCitations } from './rovo/citations.js';
import { prepareAuditBinder, serveAuditBinder } from './binder/export.js';
import { classifyForPlan, createPlan, previewPlan, readPlanTasks, refusePlanItem, updatePlanDates } from './plan.js';
import { hasOwnSectorLaw } from './legal/penalties.js';
import { freshnessFor } from './freshness.js';
import { confluenceCoverage } from './confluenceCoverage.js';
import { setupCheck } from './setupCheck.js';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { REVIEW_PROPERTY, asksForReview, changedResultDecision, currentIndependentReviews, gateDecision, readReview, readSettings, readSettingsState, reviewProblem, reviewRecord, reviewStatus, writeReview, writeSettings } from './review.js';
import { planGateDecision } from './gatePlan.js';
import { gatePolicyFor } from './gatePolicy.js';
import { confirmedReview, readIndependentReviews, writeIndependentReview } from './independentReviews.js';
import { fingerprint, textHash } from './integrity.js';
import { PROPERTY_KEY } from './jira.js';
import { adfToText, describe } from './text.js';
import { readDecisions, recordDecision, recordedSave, verifyDecisions } from './decisions.js';
import { evidenceRows, exportFilename, prepareExport, serveExport } from './evidence.js';
import { defineFeatureResolvers } from './features/resolvers.js';


function failure(error) {
  // The user has not granted the app access yet: let the error through, so Atlassian shows its "Allow access" prompt.
  if (needsConsent(error)) throw error;
  const known = error instanceof ActPathError;
  if (!known) console.error('ActPath action failed', error);
  const message = known ? error.message : 'ActPath could not complete this request. Try again.';
  return {
    status: 'error',
    error: surfaceError({ error: message, code: known ? error.code : undefined }).message,
  };
}

/** For the panels: the same error, plus a code and whether retrying can help, so the panel picks the right words. */
function panelFailure(error, action = 'check') {
  const code = error instanceof ActPathError ? error.code : 'unknown';
  const nonRetryable = ['fria_page', 'incident_item', 'registration_page', 'registration_disabled'];
  const out = { ok: false, ...failure(error), code, retryable: !nonRetryable.includes(code) && (ERROR_CODES[code]?.retryable ?? true) };
  if (code === 'unknown' && action === 'save') out.error = 'Something went wrong while saving the result. Nothing may have been saved. Try again in a moment.';
  return out;
}

/**
 * Checks before a panel sends text to ActPath, so a panel never shows a confident verdict for text that is not an AI
 * system description: nothing to read, or nothing that sounds like AI (the user can still say "check anyway"). A title
 * alone is enough when it names an AI use ("AI that ranks job applicants"), as many tickets start that way.
 * Returns notices for the panel, such as non-English text. `linked` says that `text` holds linked work as well.
 */
function screenForPanel(thing, body, text, payload, { linked = false } = {}) {
  const titleOnly = !String(body ?? '').trim();
  if (titleOnly && !mentionsAiSystem(text)) {
    throw new ActPathError(`This ${thing} has no description to read yet. Describe the AI system: what it does, who uses it and on whom.`, 400, 'empty_input');
  }
  const noAi = payload?.force === true ? null : saysNoAi(text);
  if (noAi) {
    throw new ActPathError(`This ${thing} says "${noAi}", so it does not seem to describe an AI system and there is nothing to check under the AI Act. If it does use AI, for example machine learning, check it anyway.`, 400, 'no_ai_described');
  }
  if (payload?.force !== true && !mentionsAiSystem(text)) {
    throw new ActPathError(`This ${thing} does not seem to describe an AI system, so there is nothing to check under the AI Act. If it does use AI, check it anyway or add what the AI does.`, 400, 'no_ai_described');
  }
  return [...screeningNotices(text), ...(titleOnly ? [linked ? 'title_and_linked' : 'title_only'] : [])];
}

const issueKeyFrom = (payload) => payload?.issueKey || payload?.context?.jira?.issueKey || payload?.context?.jira?.issue?.key;
const pageIdFrom = (payload) => payload?.pageId || payload?.context?.confluence?.contentId || payload?.context?.confluence?.content?.id;

// ---- Rovo agent and MCP actions --------------------------------------------------------------------------

/** A work item that describes a system. The plan's own sub-tasks ("Keep logs") are refused: they are duties, not systems. */
async function readSystemIssue(key) {
  const issue = await readIssue(key);
  refusePlanItem(issue);
  return issue;
}

/**
 * The same text the panel and classify-jira-issue-with-context screen: the work item plus its Teamwork Graph context.
 * Every follow-up (save, plan, what-if, checklist) must use it. On the bare story the verdict can differ: the agent
 * showed HIGH-RISK with 20 duties and "save it" then stored MINIMAL. Graph trouble leaves the work item's own text.
 */
async function withGraphContext(issue, payload, context) {
  const { description, graphContext } = await issueTextWithGraph(issue, callerCloudId(payload, context), payload?.context?.siteUrl, { panelOnly: true });
  return { description, teamworkGraph: { summary: graphContext.summary } };
}

/**
 * With every duty: the service sends twelve unless it is asked for all. Every screen and action asks for the same, so
 * they share an answer in the cache.
 */
const classifyWhole = (request, options) => classify({ ...request, all_duties: true }, options);

export async function classifyAiSystem(payload) {
  try {
    const request = buildRequest(payload ?? {});
    return forRovo(await classifyWhole(request), { kind: 'text' }, request);
  } catch (error) { return failure(error); }
}

export async function classifyJiraIssue(payload) {
  try {
    const key = issueKeyFrom(payload);
    if (!key) throw new ActPathError('Which work item? Give a key such as AI-12, or open the work item first.', 400);
    const issue = await readSystemIssue(key);
    const request = buildRequest({ ...userInputs(payload), description: issue.text });
    return forRovo(await classifyWhole(request), { kind: 'jira', issueKey: issue.key, summary: issue.summary }, request);
  } catch (error) { return failure(error); }
}

export async function classifyConfluencePage(payload) {
  try {
    const id = pageIdFrom(payload);
    if (!id) throw new ActPathError('Which page? Give a page ID, or open the page first.', 400);
    const page = await readRegistrationSafePage(id, readFriaSourcePage);
    const request = buildRequest({ ...userInputs(payload), description: page.text });
    return forRovo(await classifyWhole(request), { kind: 'confluence', pageId: page.id, title: page.title }, request);
  } catch (error) { return failure(error); }
}

/**
 * A tool call brings answers as well as a key. For the same text it may not replace a result the workflow rule holds
 * with one it does not hold: that would open the rule without a person. A person can still do it in the panel.
 */
async function refuseLowerSave(issue, result) {
  const [log, settings] = await Promise.all([gateLog(issue.id), readSettings(kvs)]);
  const before = recordedSave(log);
  const held = (label) => { const rule = gatePolicyFor(settings, label); return rule.review || rule.plan; };
  if (settings.gateEnabled && before?.textHash === textHash(issue.text) && held(before.riskLabel) && !held(result.verdict?.label)) {
    throw new ActPathError(`${issue.key} is saved as ${before.riskLabel} and its text has not changed. An agent cannot replace that with a lower result. A person can check it again in the EU AI Act check panel.`, 400);
  }
}

export async function saveClassificationToIssue(payload, context) {
  try {
    const key = issueKeyFrom(payload);
    if (payload?.asOf) throw new ActPathError('A what-if date check cannot be saved to the work item.', 400);
    if (!key) throw new ActPathError('Which work item should I save the result on?', 400);
    const issue = await readSystemIssue(key);
    const { description, teamworkGraph } = await withGraphContext(issue, payload, context);
    const request = buildRequest({ ...userInputs(payload), description });
    const result = await classifyForPlan(classify, request);
    if (result.status !== 'classified') return { ...forRovo(result, { kind: 'jira', issueKey: issue.key, summary: issue.summary }, request, { text: issue.text }), teamworkGraph };
    await refuseLowerSave(issue, result);
    // Who asked the agent to save counts as the saver: the human review must come from someone else.
    const saved = await saveResult(issue, result, request, { savedBy: callerAccountId(context), partly: true });
    const citations = verdictCitations(result);
    return {
      status: 'saved',
      issueKey: saved.issueKey,
      label: saved.label,
      verdict: result.verdict?.label,
      ...(citations.length ? { citations } : {}),
      nextDeadline: result.next_deadline,
      dutyCount: result.duty_count,
      searchWithJql: `aiActRisk = "${result.verdict?.label}"`,
      ...(runsInConfluence(context) ? { note: `Saved on the work item. ActPath keeps its decision log in Jira and this ran in Confluence: to record the result there too, open EU AI Act check on ${saved.issueKey} and save it.` } : {}),
      teamworkGraph,
      disclaimer: result.disclaimer,
    };
  } catch (error) { return failure(error); }
}

export async function listClassifiedIssues(payload, context) {
  try {
    if (!runsInConfluence(context)) return await listPortfolio(payload ?? {});
    const list = await listPortfolio(payload ?? {}, (filter, options) => listClassified(filter, { ...options, reviewsInJira: true }));
    if (!list.issues.some(({ reviewState }) => reviewState === 'unknown')) return list;
    return { ...list, reviewNote: 'ActPath keeps the reviews it can confirm in Jira and this ran in Confluence, so a review state is "unknown" where the work item says it was reviewed. The AI Act register in Jira shows the confirmed state.' };
  } catch (error) { return failure(error); }
}

const runWhatIf = makeCompareWhatIf({ classify: classifyWhole, readIssue: readSystemIssue, readPage: (id) => readRegistrationSafePage(id, readFriaSourcePage), withContext: withGraphContext });

export async function compareWhatIf(payload, context) {
  try {
    return await runWhatIf(payload ?? {}, context);
  } catch (error) { return failure(error); }
}

const runExportChecklist = makeExportChecklist({ classify: (request) => classifyForPlan(classify, request), readIssue: readSystemIssue, readPage: (id) => readRegistrationSafePage(id, readFriaSourcePage), withContext: withGraphContext });

export async function exportObligationsChecklist(payload, context) {
  try {
    return await runExportChecklist(payload ?? {}, context);
  } catch (error) { return failure(error); }
}

/** Rovo/MCP: preview the compliance plan, or create its sub-tasks once the user confirmed. */
export async function createCompliancePlan(payload, context) {
  try {
    const key = issueKeyFrom(payload);
    if (!key) throw new ActPathError('Which work item should the plan go on? Give a key such as AI-12.', 400);
    const issue = await readSystemIssue(key);
    const { description, teamworkGraph } = await withGraphContext(issue, payload, context);
    const request = buildRequest({ ...userInputs(payload), description });
    const result = await classifyForPlan(classify, request);
    if (result.status !== 'classified') return { ...forRovo(result, { kind: 'jira', issueKey: issue.key, summary: issue.summary }, request, { text: issue.text }), teamworkGraph };
    const confirmed = payload?.confirm === true || String(payload?.confirm).toLowerCase() === 'true';
    const plan = confirmed ? await createPlan(issue, result) : await previewPlan(issue, result);
    const citations = verdictCitations(result);
    return {
      status: confirmed ? 'plan_created' : 'plan_preview',
      issueKey: plan.issueKey,
      verdict: plan.verdict,
      ...(citations.length ? { citations } : {}),
      role: plan.role,
      toCreate: confirmed ? 0 : plan.toCreate,
      alreadyPlanned: plan.alreadyPlanned,
      dutyCount: plan.dutyCount,
      notListed: plan.notListed,
      created: plan.created ?? [],
      ...(plan.failed ? { refusedNote: `Jira refused ${plan.failed} of ${plan.toCreate}. Running the plan again adds only what is missing.` } : {}),
      ...(plan.withoutDueDates ? { dueDateNote: 'This project does not accept a due date on new work items, so they were created without due dates. Each one names the day its duty applies from in its description.' } : {}),
      items: plan.items.map((i) => {
        const quote = legalCitation(i.article, i.url, result.provenance?.graph_version)?.quote;
        return { summary: i.summary, article: i.article, url: i.url, dueDate: i.appliesFrom, existingKey: i.existingKey,
          ...(quote ? { quote } : {}),
        };
      }),
      teamworkGraph,
      disclaimer: result.disclaimer,
    };
  } catch (error) { return failure(error); }
}

// ---- UI resolver for the Jira issue panel and the Confluence byline panel --------------------------------

// @forge/resolver is CommonJS with `exports.default = Resolver`. Under "type": "module" the bundler hands a default
// import the whole exports object, so `new Resolver()` threw "is not a constructor" in production. Unwrap both shapes.
const Resolver = /** @type {any} */ (resolverModule).default?.default ?? /** @type {any} */ (resolverModule).default;
const uiResolver = new Resolver();
// Every resolver, those of the features included, tells its checks when Forge will stop the call.
const defineResolver = uiResolver.define.bind(uiResolver);
uiResolver.define = (key, handler) => defineResolver(key, (request) => withTimeLimit(() => handler(request)));

uiResolver.define('warmUp', async () => ({ ok: await warmUp() }));
uiResolver.define('incidentState', async (req) => { try { return await incidentState(req); } catch (error) { return panelFailure(error); } });
uiResolver.define('incidentSubmit', async (req) => { try { return await incidentSubmit(req); } catch (error) { return panelFailure(error, 'save'); } });
// The tour belongs to the sample work items: on any other item this is one storage read and the panel shows no tour.
uiResolver.define('tourState', async ({ context }) => tourState(context?.accountId, context?.extension?.issue?.id, registerLinks(context?.localId).jira));
uiResolver.define('dismissTour', async ({ context }) => dismissTour(context?.accountId));
uiResolver.define('restartTour', async ({ context }) => restartTour(context?.accountId));

uiResolver.define('issueState', async ({ context }) => {
  try {
    const key = context?.extension?.issue?.key;
    if (!key) throw new ActPathError('Open a work item to check it.', 400);
    // The saved result comes with the work item, in one call: it is the first thing the panel shows.
    const [issue, settings] = await Promise.all([readIssue(key, undefined, { property: PROPERTY_KEY }), readSettings(kvs)]);
    const saved = issue.stored ? issue.stored[PROPERTY_KEY] ?? null : await readSavedResult(key);
    // Compare with the text now, so an edit shows at once even before the edit trigger has run.
    const freshness = saved?.textHash ? freshnessFor(saved, issue.text) : null;
    return { ok: true, issueKey: key, saved, freshness, reviewAsked: asksForReview(settings, saved) };
  } catch (error) { return panelFailure(error); }
});

const classifyForPanel = (request, payload) => classifyWhole(request, { fresh: payload?.fresh === true });

uiResolver.define('classifyIssue', async ({ payload, context }) => {
  let textTruncated = false;
  try {
    const key = context?.extension?.issue?.key;
    if (!key) throw new ActPathError('Open a work item to check it.', 400);
    const issue = await readIssue(key);
    refusePlanItem(issue);
    textTruncated = issue.textTruncated;
    if (!String(issue.body ?? '').trim()) screenForPanel('work item', issue.body, issue.text, payload);
    // Linked work, comments and pages often say what the work item alone does not (who the AI decides about), so
    // the headline verdict uses the Teamwork Graph context whenever it can be read.
    const { description, graphContext, graphSnapshot } = await panelIssueText(issue, context, payload);
    const notices = screenForPanel('work item', issue.body, description, payload, { linked: description !== issue.text });
    const request = buildRequest({ ...userInputs(payload), description });
    const graph = graphForPanel(graphContext, graphSnapshot);
    return { ok: true, issueKey: key, request, notices, graph, textTruncated, result: await classifyForPanel(request, payload) };
  } catch (error) { return { ...panelFailure(error), textTruncated }; }
});

uiResolver.define('saveIssue', async ({ payload, context }) => {
  try {
    if (payload?.asOf) throw new ActPathError('A what-if date check cannot be saved to the work item.', 400);
    const key = context?.extension?.issue?.key;
    if (!key) throw new ActPathError('Open a work item to save the result.', 400);
    const issue = await readIssue(key, undefined, { property: REVIEW_PROPERTY });
    refusePlanItem(issue);
    // Request the full duty schedule from the graph for the saved portfolio record.
    const { description } = await panelIssueText(issue, context, payload);
    const request = buildRequest({ ...userInputs(payload), description });
    const [result, settings] = await Promise.all([classifyForPlan(classify, request), readSettings(kvs)]);
    const saved = await saveResult(issue, result, request, { savedBy: context?.accountId ?? null, partly: true });
    return { ok: true, saved, result, reviewAsked: asksForReview(settings, saved.property) };
  } catch (error) { return panelFailure(error, 'save'); }
});

// ---- Human review (separation of duties) and the settings behind the workflow gate ----------------------

/** Issue property access for the review record, as the user (panel) or as the app (workflow validator). */
const reviewRequest = (asApp = false) => (issueKey, method, value) => (asApp ? api.asApp() : api.asUser()).requestJira(
  route`/rest/api/3/issue/${issueKey}/properties/${REVIEW_PROPERTY}`,
  { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, ...(value ? { body: JSON.stringify(value) } : {}) },
);

/** The work item's decision log for the gate. A log that cannot be read changes nothing. */
async function gateLog(issueId) {
  try { return issueId ? await readDecisions('issue', issueId) : null; } catch (error) {
    console.error('ActPath decision log not read', error?.message);
    return null;
  }
}

/** The result on a work item can be rewritten over REST, so who saved it comes from the log when it is known there. */
const withRecordedSaver = (result, log) => (result && log?.savedBy ? { ...result, savedBy: log.savedBy } : result);

async function reviewView(key, accountId) {
  const [issue, result, claimed, settings] = await Promise.all([readIssue(key), readSavedResult(key), readReview(key, reviewRequest()), readSettings(kvs)]);
  refusePlanItem(issue);
  const [review, log] = await Promise.all([confirmedReview(issue.id, claimed), gateLog(issue.id)]);
  const saved = withRecordedSaver(result, log);
  // Both fingerprints, so an edit of case, punctuation or spacing alone keeps the review valid.
  const currentHash = fingerprint(issue.text);
  const rule = gatePolicyFor(settings, saved?.riskLabel);
  const needsTwo = rule.review && rule.reviewers === 2;
  const records = needsTwo ? await readIndependentReviews(issue.id) : [];
  const approvals = needsTwo ? currentIndependentReviews(saved, records, currentHash, issue.reporterId) : [];
  let status = reviewStatus({ saved, review, currentHash });
  let problem = reviewProblem({ saved, reviewerId: accountId, reporterId: issue.reporterId, settings });
  if (needsTwo) {
    if (approvals.length >= 2) status = { state: 'reviewed' };
    else if (status.state === 'reviewed') status = { state: 'unreviewed' };
    if (!problem && approvals.some(({ reviewer }) => reviewer === accountId)) {
      problem = { code: 'already_reviewed', message: 'Your independent review is recorded. Another person must review this result.' };
    }
  }
  const gatePreview = changedResultDecision({ saved, recorded: recordedSave(log), settings, issueKey: key })
    ?? gateDecision({ saved, review, currentHash, settings, independentReviews: records, reporterId: issue.reporterId, issueKey: key });
  const progress = needsTwo ? { reviewers: approvals.map(({ reviewer }) => reviewer), required: 2 } : null;
  return {
    issue, saved, settings, currentHash, needsTwo, records,
    view: { status, review: needsTwo ? approvals.at(-1) ?? null : review, settings, problem, gatePreview, gated: settings.gateEnabled && rule.review, progress },
  };
}

uiResolver.define('reviewState', async ({ context }) => {
  try {
    const key = context?.extension?.issue?.key;
    if (!key) throw new ActPathError('Open a work item to review it.', 400);
    return { ok: true, ...(await reviewView(key, context?.accountId)).view };
  } catch (error) { return panelFailure(error); }
});

uiResolver.define('markReviewed', async ({ payload, context }) => {
  try {
    const key = context?.extension?.issue?.key;
    if (!key) throw new ActPathError('Open a work item to review it.', 400);
    const { issue, saved, currentHash, needsTwo, records, view } = await reviewView(key, context?.accountId);
    const problem = view.problem;
    if (problem) return { ok: false, code: problem.code, error: problem.message, retryable: false };
    const record = reviewRecord({ saved, reviewerId: context.accountId, reporterId: issue.reporterId, hash: currentHash, note: payload?.note });
    // The issue property first: Jira refuses it to people who may not edit the work item, and then nothing may count.
    await writeReview(key, record, reviewRequest());
    // The app's own copy, which is the one the gate counts.
    await writeIndependentReview(issue.id, record);
    const done = !needsTwo || currentIndependentReviews(saved, [...records, record], currentHash, issue.reporterId).length >= 2;
    // Searchable review state on the saved result: aiActRisk = "HIGH-RISK" AND aiActReview != "current".
    if (done) {
      try { await writeSavedResult(key, { ...saved, reviewState: 'current' }, asUserJira); } catch (error) { console.error('ActPath review state not indexed', error?.message); }
    }
    await recordDecision('issue', issue.id, { action: 'reviewed', riskLabel: saved?.riskLabel ?? null, plainLabel: saved?.plainLabel ?? null, textHash: currentHash.textHash });
    return { ok: true, review: record, status: done ? { state: 'reviewed' } : { state: 'unreviewed' } };
  } catch (error) { return panelFailure(error, 'save'); }
});

// The two settings pages, shown to admins only. Forge storage is not shared between Jira and Confluence, so each page
// holds the settings of its own product.
const SETTINGS_PAGES = new Map([['actpath-settings', 'jira'], ['actpath-settings-wiki', 'confluence']]);

uiResolver.define('getSettings', async ({ context }) => {
  const product = SETTINGS_PAGES.get(context?.moduleKey);
  if (!product) return { ok: false, code: 'forbidden', retryable: false };
  try { return { ok: true, product, ...(await readSettingsState(kvs)) }; } catch (error) { return panelFailure(error); }
});

uiResolver.define('setupCheck', async ({ context }) => ({
  ok: true, ...await setupCheck({ accountId: context?.accountId, registerUrl: registerLinks(context?.localId).jira }),
}));

uiResolver.define('saveSettings', async ({ payload, context }) => {
  // Only the settings pages (shown to admins only) may change the settings.
  if (!SETTINGS_PAGES.has(context?.moduleKey)) return { ok: false, code: 'forbidden', error: 'Change ActPath settings from Jira settings > Apps > ActPath settings, or from Confluence settings > ActPath settings.', retryable: false };
  return { ok: true, settings: await writeSettings(kvs, payload?.settings, context.accountId) };
});

async function panelPlan(payload, context, apply) {
  const key = context?.extension?.issue?.key;
  if (!key) throw new ActPathError('Open a work item to plan its duties.', 400);
  const issue = await readIssue(key);
  const existing = payload?.onlyExisting && apply === previewPlan ? await readPlanTasks(issue) : undefined;
  if (existing?.length === 0) return null;
  // Same check as the panel showed (usually a cache hit), re-run server-side so the plan comes from the graph.
  const { description } = await panelIssueText(issue, context, payload);
  refusePlanItem(issue);
  const result = await classifyForPlan(classify, buildRequest({ ...userInputs(payload), description }));
  return apply(issue, result, existing);
}

uiResolver.define('planPreview', async ({ payload, context }) => {
  try { return { ok: true, plan: await panelPlan(payload, context, previewPlan) }; } catch (error) { return panelFailure(error); }
});

uiResolver.define('planCreate', async ({ payload, context }) => {
  try { return { ok: true, plan: await panelPlan(payload, context, createPlan) }; } catch (error) { return panelFailure(error, 'save'); }
});

uiResolver.define('planUpdateDates', async ({ payload, context }) => {
  try { return { ok: true, update: await panelPlan(payload, context, updatePlanDates) }; } catch (error) { return panelFailure(error, 'save'); }
});

uiResolver.define('classifyPage', async ({ payload, context }) => {
  try {
    const id = context?.extension?.content?.id;
    if (!id) throw new ActPathError('Open a page to check it.', 400);
    const page = await readRegistrationSafePage(id);
    notDossier(page);
    const notices = screenForPanel('page', page.body, page.text, payload);
    const request = buildRequest({ ...userInputs(payload), description: page.text });
    const [result, settings] = await Promise.all([classifyForPanel(request, payload), readSettings(kvs)]);
    const view = { ok: true, pageId: page.id, title: page.title, request, notices, result };
    return settings.registrationDraftEnabled ? { ...view, registrationDraft: registrationDuties(result).length > 0 } : view;
  } catch (error) { return panelFailure(error); }
});

uiResolver.define('pageState', async ({ context }) => {
  try {
    const id = context?.extension?.content?.id;
    if (!id) throw new ActPathError('Open a page to check it.', 400);
    // The page is only needed next to a saved result, but reading it at the same time shows that result sooner.
    const reading = readPage(id);
    reading.catch(() => {}); // a page that cannot be read matters only when there is a result to compare it with
    const [saved, settings] = await Promise.all([readSavedPageResult(id), readSettings(kvs)]);
    const freshness = saved?.textHash ? freshnessFor(saved, (await reading).text) : null;
    const view = { ok: true, pageId: String(id), saved, freshness };
    if (!settings.registrationDraftEnabled) return view;
    const eligible = savedRegistrationEligible(saved) && !(freshness?.stale ?? saved?.stale);
    return { ...view, registrationDraft: eligible };
  } catch (error) { return panelFailure(error); }
});

uiResolver.define('savePage', async ({ payload, context }) => {
  try {
    const id = context?.extension?.content?.id;
    if (!id) throw new ActPathError('Open a page to save the result.', 400);
    const page = await readRegistrationSafePage(id);
    notDossier(page);
    // Re-run the classification server-side (usually a cache hit from the check just shown), so what is saved comes
    // from the graph, not from what the browser sent.
    const request = buildRequest({ ...userInputs(payload), description: page.text });
    const [result, settings] = await Promise.all([classifyWhole(request), readSettings(kvs)]);
    const saved = await savePageResult(page, result, request, undefined, settings.registrationDraftEnabled);
    return { ok: true, saved, result };
  } catch (error) { return panelFailure(error, 'save'); }
});

/** A dossier page describes an AI system in legal words: checking it would classify the dossier, not the system. */
function notDossier(page) {
  refuseFriaPage(page);
  if (String(page.title ?? '').startsWith(DOSSIER_PREFIX)) {
    throw new ActPathError('This page is an ActPath system dossier. Run the check on the design page it was made from (its parent page): generating the dossier again there updates this page.', 400, 'dossier_page');
  }
}

async function readRegistrationSafePage(id, reader = readPage) {
  const page = await reader(id);
  if (isRegistrationPage(page) && (await readSettings(kvs)).registrationDraftEnabled) refuseRegistrationPage(page);
  return page;
}

uiResolver.define('createFria', async ({ context }) => {
  try { return { ok: true, ...await createFria(context?.extension?.content?.id, (id) => readRegistrationSafePage(id, readFriaSourcePage)) }; }
  catch (error) { return panelFailure(error, 'save'); }
});

uiResolver.define('createRegistrationDraft', async ({ payload, context }) => {
  try {
    if (!(await readSettings(kvs)).registrationDraftEnabled) {
      throw new ActPathError('EU database registration drafts are switched off on this site. A Confluence admin can turn them on in Confluence settings > ActPath settings.', 403, 'registration_disabled');
    }
    const id = context?.extension?.content?.id;
    if (!id) throw new ActPathError('Open the source Confluence page to create its registration draft.', 400);
    const page = await readPage(id);
    refuseRegistrationPage(page);
    notDossier(page);
    return { ok: true, ...await publishRegistration(page, payload?.fromSaved === true ? null : userInputs(payload)) };
  } catch (error) { return panelFailure(error, 'save'); }
});

// System dossier: an Annex IV-style technical documentation draft as a child page of the open page.
uiResolver.define('createDossier', async ({ payload, context }) => {
  try {
    const id = context?.extension?.content?.id;
    if (!id) throw new ActPathError('Open a page to create its dossier.', 400);
    const page = await readRegistrationSafePage(id);
    notDossier(page);
    const request = buildRequest({ ...userInputs(payload), description: page.text });
    const result = await classifyWhole(request);
    if (result.status !== 'classified') throw new ActPathError('Answer the open question first, then create the dossier.', 400);
    const dossier = buildDossier({ page, request, result, pageUrl: `/wiki/pages/viewpage.action?pageId=${page.id}` });
    const written = await publishDossier(page, dossier);
    await recordDecision('page', page.id, {
      action: 'dossier', riskLabel: result.verdict?.label ?? null, plainLabel: result.verdict?.plain_label ?? null,
      textHash: textHash(page.text), note: `fingerprint ${dossier.fingerprint.slice(0, 16)}, page ${written.id}`,
    });
    return {
      ok: true, ...written, title: dossier.title, fingerprint: dossier.fingerprint, required: dossier.required,
      prefilled: dossier.prefilled, related: dossier.related, toComplete: dossier.toComplete, points: dossier.points,
    };
  } catch (error) { return panelFailure(error, 'save'); }
});

// AI Act register (Jira global page): every work item and design page with a saved result. Each source fails
// on its own, so a site without Confluence still shows the Jira list.
/**
 * Where the register lives in each product, from the module's localId
 * ("ari:cloud:ecosystem::extension/<appId>/<environmentId>/static/<moduleKey>").
 */
export function registerLinks(localId) {
  const match = /extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//i.exec(String(localId ?? ''));
  if (!match) return { jira: null, confluence: null };
  const [, appId, envId] = match;
  return { jira: `/jira/apps/${appId}/${envId}`, confluence: `/wiki/apps/${appId}/${envId}/ai-act-register` };
}

/** Forge refuses user calls to the other product (consent or token errors): send the user to that product's register. */
function isCrossProductRefusal(error) {
  const text = `${error?.name ?? ''} ${error?.code ?? ''} ${error?.message ?? ''}`;
  return error?.status === 401 || /NEEDS_AUTHENTICATION|NeedsAuthentication|scope does not match|not installed/i.test(text);
}

async function loadRegister(payload, context) {
  const filter = { projectKey: payload?.projectKey || undefined, riskLabel: payload?.riskLabel || undefined };
  const home = String(context?.extension?.type ?? '').startsWith('confluence:') ? 'confluence' : 'jira';
  const links = registerLinks(context?.localId);
  const settle = async (product, load) => {
    try { return { ok: true, ...(await load()) }; } catch (error) {
      if (product !== home && isCrossProductRefusal(error)) {
        return { ok: false, code: 'other_product', retryable: false, link: links[product], error: `Open the AI Act register in ${product === 'jira' ? 'Jira' : 'Confluence'} to see these.` };
      }
      return panelFailure(error);
    }
  };
  const [jira, confluence, gateSettings] = await Promise.all([
    settle('jira', () => listClassified(filter, { current: true })),
    settle('confluence', () => listClassifiedPages({ riskLabel: filter.riskLabel })),
    readSettings(kvs),
  ]);
  return { ok: true, home, links, jira, confluence, gateSettings };
}

uiResolver.define('confluenceCoverage', async ({ payload }) => {
  try { return { ok: true, ...await confluenceCoverage(payload?.space) }; } catch (error) { return panelFailure(error); }
});

uiResolver.define('registerList', async ({ payload, context }) => {
  // Not awaited: the samples and other checks start from here, and a service that slept needs a moment to wake. The
  // local engine would load inside this very call and hold the list up.
  if (ENGINE_MODE === 'remote' && !payload?.riskLabel) warmUp();
  return loadRegister(payload, context);
});

// One-click evidence export: the register as a CSV file (what the user can see, with log checks), downloaded
// directly to the local twin UI, or through the judged app's short-lived web trigger link.
uiResolver.define('exportEvidence', async ({ payload, context }) => {
  try {
    if (payload?.format === 'pdf') {
      if (!(await readSettings(kvs)).auditBinderEnabled) {
        throw new ActPathError('Audit binder export is switched off on this site. A Jira admin can turn it on in Jira settings > Apps > ActPath settings.', 403);
      }
      return { ok: true, ...await prepareAuditBinder(payload, { siteUrl: context?.siteUrl }) };
    }
    const register = await loadRegister(payload, context);
    const rows = await evidenceRows(register, { siteUrl: context?.siteUrl });
    if (!rows.length) throw new ActPathError('There is nothing to export yet: no AI system in this list has a saved result.', 400, 'empty_input');
    const filename = exportFilename(new Date(), payload?.riskLabel || null);
    return await prepareExport(rows, filename);
  } catch (error) { return panelFailure(error); }
});

// "Start here" on the register: projects the user can create in, then the samples, each checked and saved like the panel saves.
uiResolver.define('sampleProjects', async () => {
  try { return { ok: true, ...await sampleStart() }; } catch (error) { return panelFailure(error); }
});
uiResolver.define('createSampleData', async ({ payload, context }) => {
  try {
    if (!payload?.role) {
      // Not awaited: it wakes the classifier while Jira creates the work items, because the checks come right after.
      warmUp();
      return { ok: true, ...await createSampleData(payload?.projectKey, { localId: context?.localId }) };
    }
    const classifyAndSave = async (key) => {
      const issue = await readIssue(key);
      if (!issue.labels.includes(SAMPLE_LABEL)) throw new ActPathError(`${key} is no longer an ActPath sample, so it was left alone.`, 400);
      const request = buildRequest({ description: issue.text });
      const result = await classifyForPlan(classify, request);
      if (result.status !== 'classified') return { verdict: null, question: result.question?.question ?? null };
      await saveResult(issue, result, request, { savedBy: context?.accountId ?? null, partly: true });
      return { verdict: result.verdict?.label ?? null, plainLabel: result.verdict?.plain_label ?? null };
    };
    return { ok: true, ...await checkSample(payload.projectKey, payload.role, { classifyAndSave }) };
  } catch (error) { return panelFailure(error, 'save'); }
});

uiResolver.define('resetSampleData', async ({ payload }) => {
  try {
    return { ok: true, ...(await resetSampleData(payload?.projectKey, { confirmed: payload?.confirmed })) };
  } catch (error) { return panelFailure(error, 'save'); }
});

/** dynamicProperties of the Confluence byline item: "AI Act: High-risk" once a result is saved on the page. */
export async function pageBylineProperties(payload) {
  return bylineProperties(payload);
}

// ---- Teamwork Graph (see ./twg): context around the work item, and publishing the finding into the graph ----
// Each helper re-reads the work item as the current user; only the key comes from the open panel.

uiResolver.define('graphContext', async ({ context }) => panelGraphContext({ context }));
uiResolver.define('publishFinding', async ({ payload, context }) => panelPublishFinding({ ...(payload ?? {}), context, issueKey: undefined }));
uiResolver.define('classifyWithGraph', async ({ payload, context }) => panelClassifyWithGraph({ context, answers: payload?.answers }));
uiResolver.define('withdrawFinding', async ({ context }) => panelWithdrawFinding({ context }));

// "Verify decision log": the hash chain, and whether what is saved on the item now is the last recorded decision.
uiResolver.define('verifyDecisions', async ({ context }) => {
  try {
    const key = context?.extension?.issue?.key;
    const pageId = context?.extension?.content?.id;
    if (key) {
      const issue = await readIssue(key);
      const [saved, log] = await Promise.all([readSavedResult(key), readDecisions('issue', issue.id)]);
      return { ok: true, ...verifyDecisions(log, saved, textHash(issue.text), { agentSaves: true }) };
    }
    if (pageId) {
      const page = await readPage(pageId);
      const [saved, log] = await Promise.all([readSavedPageResult(pageId), readDecisions('page', String(pageId))]);
      return { ok: true, ...verifyDecisions(log, saved, textHash(page.text)) };
    }
    throw new ActPathError('Open a work item or page to verify its decision log.', 400);
  } catch (error) { return panelFailure(error); }
});

// The features ask for every duty, as the panel does, so they find the panel's own answer in the cache.
defineFeatureResolvers(uiResolver, {
  classify: classifyWhole, buildRequest, userInputs, readIssue, readPage: readRegistrationSafePage, panelIssueText, refusePlanItem, loadRegister, panelFailure,
});

export const resolver = uiResolver.getDefinitions();

/** Web trigger that serves an evidence export by its token. */
export async function evidenceDownload(request) {
  if (request?.queryParameters?.format?.[0] === 'pdf') return serveAuditBinder(request);
  return serveExport(request);
}

/**
 * Workflow validator (jira:workflowValidator): a HIGH-RISK or PROHIBITED work item may not take the transitions an
 * admin adds this to until a person (by default not its reporter or whoever saved the result) has reviewed the
 * saved result, and the description has not changed since. High-risk items can also require the compliance plan.
 */
export async function validateTransition(event) {
  const key = event?.issue?.key;
  if (!key) return { result: true };
  try {
    const app = api.asApp();
    const read = async (path) => { const r = await app.requestJira(path, { headers: { Accept: 'application/json' } }); return r.status === 404 ? null : r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)); };
    const [savedProp, issueRead, settings] = await Promise.all([
      read(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`),
      read(route`/rest/api/3/issue/${key}?fields=summary,description,reporter`).then((value) => ({ value }), (error) => ({ error })),
      readSettings(kvs),
    ]);
    if (!settings.gateEnabled) return { result: true };
    const issue = issueRead.value;
    const log = await gateLog(issue?.id);
    const saved = withRecordedSaver(savedProp?.value ?? null, log);
    const changed = changedResultDecision({ saved, recorded: recordedSave(log), settings, issueKey: key });
    if (changed) return changed;
    if (!saved?.riskLabel) return { result: true };
    const rule = gatePolicyFor(settings, saved.riskLabel);
    const needsTwo = rule.review && rule.reviewers === 2;
    let independentReviews = [];
    let review = null;
    try {
      if (rule.review && issueRead.error) throw issueRead.error;
      if (needsTwo) independentReviews = await readIndependentReviews(issue?.id);
      else if (rule.review) review = await confirmedReview(issue?.id, await readReview(key, reviewRequest(true)));
    } catch (error) {
      if (!needsTwo && !rule.plan) throw error;
      console.error('ActPath workflow gate could not read the required reviews', key, error?.message);
      return { result: false, errorMessage: 'ActPath could not check the required reviews. Try the transition again.' };
    }
    const currentHash = fingerprint(describe(issue?.fields?.summary ?? '', adfToText(issue?.fields?.description)));
    const decision = gateDecision({
      saved, review, currentHash, settings, independentReviews, reporterId: issue?.fields?.reporter?.accountId, issueKey: key,
    });
    // A car or a machine follows the law of its own sector: there are no duties of the AI Act to plan. The app's own log
    // decides, because the label on the work item can be edited over REST.
    if (decision.result && rule.plan && !hasOwnSectorLaw((recordedSave(log) ?? saved).plainLabel)) {
      return planGateDecision(key, saved, (path, init) => app.requestJira(path, init));
    }
    return decision;
  } catch (error) {
    // Fail open on a read failure: a Jira or storage hiccup must not lock every transition on the site.
    console.error('ActPath workflow gate could not read the work item', key, error?.message);
    return { result: true };
  }
}

// Edit triggers: mark a saved result stale when the text it was for changes, and re-check the new text.
export { onIssueUpdated, onPageUpdated } from './freshness.js';

export { classifyJiraIssueWithContext, publishFindingToGraph, onConnectionChange as twgOnConnectionChange } from './twg/index.js';
