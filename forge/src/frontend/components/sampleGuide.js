// The sample work items as a newcomer meets them, shared by "Start here" in the register and the guided tour in the
// panel. Pure data and helpers: no React and no Forge imports, so both are unit-tested as they are.

/**
 * In the order to open them. `title` is the summary of the work item (src/sample.js) and `shows` what it is there for,
 * in one short line. `waiting` is the state of a sample that ActPath does not check by itself, and `short` a name that
 * fits on a button in a narrow panel.
 */
export const SAMPLE_GUIDE = [
  { role: 'epic', title: 'Hiring assistant', shows: 'The full answer: risk level, duties, dates and the law behind it.' },
  { role: 'workplaceEmotion', title: 'Help team leads look after support agents', short: 'Help team leads', shows: 'A kind idea, not checked yet. Open it to see the verdict.', waiting: 'Waiting for your check' },
  { role: 'task', title: 'Customer support chatbot', shows: 'ActPath asks one question. Your answer decides the verdict.', waiting: 'Needs your answer' },
  { role: 'loanScoring', title: 'Loan approval scoring', shows: 'Turn its duties into sub-tasks, and see who has to review it.' },
  { role: 'story', title: 'Train the scoring model for the new ranking service', short: 'Train the scoring model', shows: 'Only linked work mentions hiring: see what Teamwork Graph adds.', waiting: 'Waiting for your check' },
  { role: 'modelProvider', title: 'General-purpose AI model provider', shows: 'What applies to a company that offers its own AI model.' },
  { role: 'spamFilter', title: 'Internal email spam filter', shows: 'A low-risk result, and what is still left to do.' },
  { role: 'payrollExport', title: 'Rules-only payroll export', shows: 'The text says it uses no AI, so there is nothing to check.', waiting: 'No AI to check' },
];
/** The samples left for the user to check, in the order of the tour. */
const YOUR_TURN = ['workplaceEmotion', 'task', 'story'];
export const isYourTurn = ({ role, verdict }) => YOUR_TURN.includes(role) && !verdict;

/** What "Start here" is about to do, counted from the guide: how many are made, checked at once and left to the user. */
export const SAMPLE_PLAN = {
  total: SAMPLE_GUIDE.length,
  checked: SAMPLE_GUIDE.filter(({ waiting }) => !waiting).length,
  waiting: YOUR_TURN.length,
};

/** The samples that exist, in guide order, each with its guide text. */
export function sampleRows(items) {
  return SAMPLE_GUIDE.flatMap((guide) => {
    const item = (items ?? []).find(({ role }) => role === guide.role);
    // A sample from an earlier version keeps the title it has in Jira.
    return item ? [{ ...guide, ...item, title: item.summary ?? guide.title }] : [];
  });
}

/**
 * Where to go next: the first sample until one of the user's own checks is saved, then the next one that waits for
 * them, then nothing (all done).
 */
export function nextSample(items) {
  const rows = sampleRows(items);
  const started = rows.some(({ role, verdict }) => YOUR_TURN.includes(role) && verdict);
  return (started ? rows.find(isYourTurn) : rows[0]) ?? null;
}

/** What the register's block says about the samples in one line. */
export function sampleCounts(items) {
  const rows = sampleRows(items);
  return { total: rows.length, checked: rows.filter(({ verdict }) => verdict).length, waiting: rows.filter(isYourTurn).length };
}

/**
 * The guided tour: one step per work item, then the register. Each step says what to do now and why it matters. The
 * controls are named as the panel names them (action row, then the tabs To do, Why, Review and Linked work).
 */
export const TOUR_STEPS = [
  {
    role: 'epic',
    title: 'Read the verdict',
    todo: 'The card at the top says how risky this system is, what your role is and when its duties start. Open the Why tab to see the words in this work item next to the words of the law.',
    why: 'Every claim links to its article on EUR-Lex, so you can check it yourself.',
    tip: 'Jira admins: open the ••• menu of this panel and choose Show for all work items. The check is then already open on the next samples.',
  },
  {
    role: 'workplaceEmotion',
    title: 'Check a system nobody has checked',
    todo: 'ActPath checked this work item when you opened the panel. Read the verdict, then choose Save to work item.',
    why: 'The verdict is then on the work item, in Jira search and in the AI Act register, while the feature is still a ticket.',
  },
  {
    role: 'task',
    title: 'Answer one question',
    todo: 'The text does not say who built this chatbot, so ActPath asks. Choose an answer, read the verdict and save it.',
    why: 'Those who build an AI system and those who use it have different duties. Choose Change answers to compare the two.',
  },
  {
    role: 'loanScoring',
    title: 'Turn the duties into work',
    todo: 'Choose Plan the duties as sub-tasks to see one sub-task per duty, with its due date and its article. Then open the Review tab to see who has to review the result.',
    why: 'An admin can add the ActPath rule to the workflow. This work item then stays out of Done until the review is there.',
  },
  {
    role: 'story',
    title: 'See what linked work adds',
    todo: 'This story never says what the scoring model is for. ActPath also reads the work it is linked to, Hiring assistant, through Teamwork Graph. Open the Linked work tab to see what it used.',
    why: 'One ticket rarely holds all the facts. ActPath names the linked work behind a verdict, and says so when it could not read it.',
  },
  {
    role: 'register',
    title: 'See every system in one place',
    todo: 'Open the AI Act register. What you saved is there, most serious first, with the date of its next duties. Export evidence (CSV) gives you a file an auditor can check.',
    why: 'It covers Jira and Confluence. To try Confluence, open a page that describes an AI system and choose EU AI Act check under its title.',
  },
];

/** The step for a sample, or -1 for one the tour does not stop at. */
export const tourStepFor = (role) => TOUR_STEPS.findIndex((step) => step.role === role);

/** The page of a work item in Jira. */
export const issueUrl = (key) => (/^[A-Z][A-Z0-9_]+-\d+$/.test(String(key ?? '')) ? `/browse/${key}` : null);
