// Shared by the workflow validator, settings page and register.
export const POLICY_LEVELS = ['PROHIBITED', 'HIGH-RISK', 'TRANSPARENCY', 'MINIMAL'];

export function normaliseGatePolicy(raw, settings) {
  return Object.fromEntries(POLICY_LEVELS.map((level) => {
    const rule = raw?.[level];
    return [level, {
      review: typeof rule?.review === 'boolean' ? rule.review : level === 'PROHIBITED' || level === 'HIGH-RISK',
      reviewers: rule?.reviewers === 2 ? 2 : 1,
      plan: typeof rule?.plan === 'boolean' ? rule.plan : level === 'HIGH-RISK' && settings?.requireCompliancePlan !== false,
    }];
  }));
}

export function gatePolicyFor(settings, riskLabel) {
  const level = String(riskLabel ?? '').toUpperCase();
  const rule = normaliseGatePolicy(settings?.policy, settings)[level] ?? { review: false, reviewers: 1, plan: false };
  return { ...rule, independent: rule.reviewers === 2 || settings?.requireIndependentReviewer !== false };
}

export function policySnapshot(settings) {
  return JSON.stringify({
    enabled: settings.gateEnabled,
    independent: settings.requireIndependentReviewer,
    levels: normaliseGatePolicy(settings.policy, settings),
  });
}
