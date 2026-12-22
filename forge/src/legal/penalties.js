const url = 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02024R1689-20260727#art_99';
const prohibited = { amount: 35_000_000, percentage: 7, paragraph: '3' };
// Regulation (EU) 2026/1744, Article 1, point (38)(c), inserts Article 99(6a).
// For small mid-cap enterprises, “each fine referred to in paragraphs 4 and 5 shall be up
// to the percentages or amount referred therein, whichever is lower.”
// Official Journal: https://eur-lex.europa.eu/eli/reg/2026/1744/oj (English PDF, p. 35).
const duties = { amount: 15_000_000, percentage: 3, paragraph: '4' };
const tiers = new Map([
  ['PROHIBITED', prohibited],
  ['POSSIBLY PROHIBITED', prohibited],
  ['HIGH-RISK', duties],
  ['TRANSPARENCY', duties],
]);
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/**
 * Whether a high-risk product follows the law of its own sector: machines, vehicles, trains, ships and aircraft (Annex I,
 * Section B). Article 2(2) leaves only Articles 6(1), 60a and 102 to 112 of the AI Act for them, so its duties and its
 * fines (Article 99) do not apply. The legal label of the verdict says so, and a saved result keeps that label.
 */
export const hasOwnSectorLaw = (plainLabel) => /Annex I, Section B/.test(String(plainLabel ?? ''));

export function penaltyFor(verdict) {
  const label = String(verdict?.label ?? '').toUpperCase();
  const tier = tiers.get(label);
  if (!tier || hasOwnSectorLaw(verdict.plain_label)) return undefined;
  const hedged = label === 'POSSIBLY PROHIBITED' || (tier === prohibited && /potential|possibl|may /i.test(verdict?.plain_label ?? ''));
  const condition = tier === duties ? 'for a breach covered by Article 99(4)' : hedged ? 'if the prohibited practice is confirmed' : 'for a prohibited practice';
  const article = tier === duties ? 'Article 99(4), (6) and (6a)' : 'Article 99(3) and (6)';
  const lower = tier === duties ? 'SMEs (including start-ups) and small mid-cap enterprises' : 'SMEs (including start-ups)';
  const text = `Maximum fine ${condition}: ${euros.format(tier.amount)}, or ${tier.percentage}% of the previous financial year’s worldwide turnover for undertakings if higher. The lower cap applies to ${lower}.`;
  return { label, text, article, url };
}
