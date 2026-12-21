// What starts to apply on each date of the EU AI Act, in plain words. The dates and the provisions behind them are
// those of the legal graph (data/ai_act.json, listed in docs/DATES.md); test/law-dates.test.js compares the two.

/** By date: `starts` is what a reader sees (\u00a0 keeps an article or annex with its number), `nodes` are the entries of the legal graph it stands for. */
export const LAW_DATES = {
  '2025-02-02': { starts: 'Prohibited practices and AI literacy', nodes: ['date_article4', 'date_article5_general'] },
  '2025-08-02': { starts: 'General-purpose AI models', nodes: ['date_gpai_application'] },
  '2026-07-27': { starts: 'New wording on AI literacy', nodes: ['date_article4_amended'] },
  '2026-08-02': { starts: 'Transparency (Article\u00a050)', nodes: ['date_article50'] },
  '2026-12-02': { starts: 'More prohibited practices, and marking of AI content by systems already on the market', nodes: ['date_article5_new', 'date_art50_transition'] },
  '2027-08-02': { starts: 'General-purpose AI models already on the market', nodes: ['date_gpai_transition'] },
  '2027-12-02': { starts: 'High-risk uses (Annex\u00a0III)', nodes: ['date_annex_iii'] },
  '2028-08-02': { starts: 'High-risk products (Annex\u00a0I)', nodes: ['date_annex_i'] },
};

/** What the AI Act starts to apply on a day, or null for a day the legal graph does not list. */
export const lawStartsOn = (date) => LAW_DATES[date]?.starts ?? null;
