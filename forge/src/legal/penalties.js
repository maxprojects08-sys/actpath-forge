const url = 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02024R1689-20260727#art_99';
const prohibited = { amount: 35_000_000, percentage: 7, paragraph: '3' };
const duties = { amount: 15_000_000, percentage: 3, paragraph: '4' };
const tiers = new Map([
  ['PROHIBITED', prohibited],
  ['POSSIBLY PROHIBITED', prohibited],
  ['HIGH-RISK', duties],
  ['TRANSPARENCY', duties],
]);
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export function penaltyFor(verdict) {
  const label = String(verdict?.label ?? '').toUpperCase();
  const tier = tiers.get(label);
  if (!tier) return undefined;
  const hedged = label === 'POSSIBLY PROHIBITED' || (tier === prohibited && /potential|possibl|may /i.test(verdict?.plain_label ?? ''));
  const condition = tier === duties ? 'for a breach covered by Article 99(4)' : hedged ? 'if the prohibited practice is confirmed' : 'for a prohibited practice';
  const article = tier === duties ? 'Article 99(4), (6) and (6a)' : 'Article 99(3) and (6)';
  const lower = tier === duties ? 'SMEs (including start-ups) and small mid-cap enterprises' : 'SMEs (including start-ups)';
  const text = `Maximum fine ${condition}: ${euros.format(tier.amount)}, or ${tier.percentage}% of the previous financial year’s worldwide turnover for undertakings if higher. The lower cap applies to ${lower}.`;
  return { label, text, article, url };
}
