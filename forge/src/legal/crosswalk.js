// Related provisions for a human to review. These tags do not establish conformity with another framework.
const isoSource = 'https://www.iso.org/standard/81230.html';
const gdprSource = 'https://eur-lex.europa.eu/eli/reg/2016/679/oj';
const iso = (clause, title) => ({ label: `ISO/IEC 42001 ${clause}`, title, source: isoSource, needs_review: true });
const gdpr = (article, title) => ({
  label: `GDPR Art. ${article}`, title, source: `${gdprSource}#art_${article}`, needs_review: true,
});

export const DUTY_CROSSWALK = Object.freeze({
  risk_management: [iso('6.1', 'Risk assessment and risk treatment'), gdpr(35, 'Data protection impact assessment')],
  data_governance: [iso('A.7', 'Data used by AI systems'), gdpr(5, 'Principles for processing personal data')],
  technical_documentation: [iso('7.5', 'Documented information')],
  record_keeping: [iso('7.5', 'Documented information'), gdpr(30, 'Records of processing activities')],
  transparency_instructions: [iso('A.8', 'Information for interested parties')],
  human_oversight: [gdpr(22, 'Automated individual decisions')],
  accuracy_robustness_cybersecurity: [iso('A.6', 'AI system life cycle'), gdpr(32, 'Security of processing')],
  provider_obligations: [iso('8.1', 'Operational planning and control')],
  provider_quality_management: [iso('4.4', 'AI management system')],
  deployer_human_oversight: [gdpr(22, 'Automated individual decisions')],
  deployer_input_data: [gdpr(5, 'Principles for processing personal data')],
  deployer_log_retention: [iso('7.5', 'Documented information'), gdpr(5, 'Storage limitation')],
  deployer_monitoring_and_notice: [iso('9.1', 'Monitoring, measurement, analysis and evaluation')],
  deployer_use_as_instructed: [iso('A.9', 'Use of AI systems')],
  deployer_fundamental_rights_assessment: [iso('A.5', 'AI system impact assessment'), gdpr(35, 'Data protection impact assessment')],
  deployer_explanation_right: [gdpr(15, 'Access and information'), gdpr(22, 'Automated individual decisions')],
  ai_interaction_notice: [iso('A.8', 'Information for interested parties')],
  synthetic_content_marking: [iso('A.8', 'Information for interested parties')],
  emotion_biometric_notice: [gdpr(13, 'Information when collecting personal data'), gdpr(14, 'Information when data comes from elsewhere')],
  deepfake_disclosure: [iso('A.8', 'Information for interested parties')],
});

export function dutyCrosswalk(id) {
  return Object.hasOwn(DUTY_CROSSWALK, id) ? DUTY_CROSSWALK[id] : [];
}
