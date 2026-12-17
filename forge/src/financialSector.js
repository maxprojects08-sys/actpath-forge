// A copyable example, not another automatic write in the seven-item judge setup.
export const BANK_SAMPLE = {
  summary: 'Consumer credit scoring',
  description: 'Our bank builds an AI model that evaluates the creditworthiness of individual loan applicants and sets their credit score.',
};

// Only a site setting enables the optional question. A confirmed provider may have
// annotated duties beyond the compact API's first twelve, including Article 72.
export function financialPanelRequest(request, settings) {
  if (settings?.financialSectorEnabled === true) {
    const confirmed = ['regulated_direct', 'regulated_other'].includes(request.answers?.financial_sector);
    return { ...request, financial_sector_guidance: true, ...(confirmed ? { all_duties: true } : {}) };
  }
  if (!Object.hasOwn(request.answers ?? {}, 'financial_sector')) return request;
  // Do not reuse the previous answer if an admin switched off the setting.
  const { answers: { financial_sector: _ignored, ...answers }, ...rest } = request;
  return Object.keys(answers).length ? { ...rest, answers } : rest;
}
