const FRIA_DUTY = 'deployer_fundamental_rights_assessment';
const article27 = (article) => /^Article 27\b/i.test(String(article ?? ''));
const isDeployer = (role) => [role].flat().includes('deployer');

export function article27Duty(result) {
  return result?.duties?.find((duty) => duty.id === FRIA_DUTY || article27(duty.article));
}

// The engine decides whom Article 27 covers. The compact response may omit the duty
// details but still returns the complete list of duty IDs.
export function resultHasFria(result) {
  return result?.status === 'classified' && result.verdict?.label === 'HIGH-RISK'
    && isDeployer(result.system?.role)
    && Boolean(result.system?.annex_iii_points?.length)
    && Boolean(article27Duty(result) || result.duty_ids?.includes(FRIA_DUTY));
}

export function canCreateFria(saved) {
  return saved?.riskLabel === 'HIGH-RISK' && isDeployer(saved.role) && Boolean(saved.annexIiiPoints?.length)
    && (saved.friaEligible ?? Boolean(saved.articles?.some(article27)));
}
