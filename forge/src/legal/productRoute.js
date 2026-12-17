// Presentation shared by the issue/page panel and the Confluence dossier.
// The classification, law, date and quotations always come from the backend.
export function productGuide(route) {
  if (!route) return null;
  const date = route.applies_from ? `Article 6(1) schedule: ${route.applies_from}` : null;
  if (route.status !== 'matched') {
    return {
      heading: 'Annex I: product law not confirmed',
      description: route.status === 'unavailable'
        ? 'No matching edition of the product legislation is available for this date. Check the law in force then.'
        : 'Check which product law applies before relying on the provisional duties below.',
      date, quotes: [],
    };
  }
  const amendment = route.section === 'B' ? route.quotes[1]?.article : null;
  return {
    heading: `Annex I, Section ${route.section}, point ${route.point}: ${route.product}`,
    act: route.act, url: route.url, date, dateUrl: route.date_url,
    description: route.section === 'A'
      ? 'The provider follows the product law’s conformity procedure, including the AI Act requirements. Prepare one set of technical documentation covering both.'
      : `${amendment ? amendment + ' amends this sector law. ' : ''}Check the applicable sector rules. ActPath does not perform an AI Act conformity assessment for this product.`,
    quotes: route.quotes,
  };
}

export function onlySectorDuties(result) {
  return result.product_route?.section === 'B' && result.duty_count === 0;
}
