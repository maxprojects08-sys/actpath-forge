// Why a provision applies, in one plain sentence. The names of the practices and uses are short forms of the law's own
// (Article 5(1), Article 6(1) and Annex III of Regulation (EU) 2024/1689). The full text is one click away, on EUR-Lex.
const BANNED = 'is on the law’s list of banned practices.';
const LISTED = 'is on the law’s high-risk list.';
const REASONS = [
  ['Article 5(1)(a)', `Manipulating or deceiving people ${BANNED}`], ['Article 5(1)(b)', `Exploiting a vulnerability ${BANNED}`],
  ['Article 5(1)(ba)', `Making intimate images without consent ${BANNED}`], ['Article 5(1)(bb)', `Child sexual abuse material ${BANNED}`],
  ['Article 5(1)(c)', `Social scoring ${BANNED}`], ['Article 5(1)(d)', `Predicting crime from a profile ${BANNED}`],
  ['Article 5(1)(e)', `Scraping faces from the internet ${BANNED}`], ['Article 5(1)(f)', `Reading emotions at work or school ${BANNED}`],
  ['Article 5(1)(g)', `Reading sensitive traits from biometrics ${BANNED}`], ['Article 5(1)(h)', `Live biometric identification by the police ${BANNED}`],
  ['Annex III point 1(a)', `Identifying people from a distance ${LISTED}`], ['Annex III point 1(b)', `Sorting people by biometrics ${LISTED}`],
  ['Annex III point 1(c)', `Reading people’s emotions ${LISTED}`], ['Annex III point 2', `Keeping traffic, water, gas, heating or electricity safe ${LISTED}`],
  ['Annex III point 3(a)', `Deciding who gets a place in education ${LISTED}`], ['Annex III point 3(b)', `Grading what people have learned ${LISTED}`],
  ['Annex III point 3(c)', `Deciding which level of education someone gets ${LISTED}`], ['Annex III point 3(d)', `Watching students during tests ${LISTED}`],
  ['Annex III point 4(a)', `Choosing job applicants ${LISTED}`], ['Annex III point 4(b)', `Managing or monitoring workers ${LISTED}`],
  ['Annex III point 5(a)', `Deciding on public benefits and services ${LISTED}`], ['Annex III point 5(b)', `Deciding who gets credit ${LISTED}`],
  ['Annex III point 5(c)', `Pricing life or health insurance ${LISTED}`], ['Annex III point 5(d)', `Sorting emergency calls ${LISTED}`],
  ['Annex III point 6', `Law enforcement ${LISTED}`], ['Annex III point 7', `Migration, asylum and border control ${LISTED}`],
  ['Annex III point 8(a)', `Helping a court to apply the law ${LISTED}`], ['Annex III point 8(b)', `Influencing how people vote ${LISTED}`],
];
/** The sentence for a provision such as "Annex III point 4(a)", or null for one that needs no more than its verdict. */
export const reasonFor = (provision) => REASONS.find(([start]) => provision?.startsWith(start))?.[1] ?? null;
