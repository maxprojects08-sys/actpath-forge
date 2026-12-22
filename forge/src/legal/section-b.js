/**
 * True for a product of Annex I, Section B, such as a car or a machine. Article 2(2) leaves the provider's duties of the
 * AI Act out for these: there is no compliance plan to create and Article 11(1) asks for no technical documentation.
 * Reads the backend's headline, which the decision log keeps as well (`plainLabel`).
 */
export function isSectionBProduct(plainLabel) {
  return /\(Article 2\(2\) and Annex I, Section B\)/.test(plainLabel ?? '');
}
