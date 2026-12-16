const PROVIDER = 'provider_registration';
const DEPLOYER = 'deployer_public_registration';

const applicablePoints = (points) => points.some((point) => point && !/^2(?:\b|\()/.test(point));
const hasRole = (role, expected) => [role].flat().includes(expected);

export function registrationDuties(result) {
  if (result?.status !== 'classified' || result.verdict?.label !== 'HIGH-RISK') return [];
  if (!applicablePoints((result.system?.annex_iii_points ?? []).map(({ point_code }) => point_code))) return [];
  const duties = result.duties ?? [];
  return [
    { section: 'A', role: 'provider', id: PROVIDER },
    { section: 'C', role: 'deployer', id: DEPLOYER },
  ].flatMap(({ section, role, id }) => {
    if (!hasRole(result.system?.role, role)) return [];
    const duty = duties.find((item) => item.id === id);
    return duty || result.duty_ids?.includes(id) ? [{ section, appliesFrom: duty?.applies_from ?? null }] : [];
  });
}

export function savedRegistrationEligible(saved) {
  if (saved?.riskLabel !== 'HIGH-RISK' || !applicablePoints(String(saved.annexIiiPoints ?? '').split(',').map((point) => point.trim()))) return false;
  if (typeof saved.registrationEligible === 'boolean') return saved.registrationEligible;
  return hasRole(saved.role, 'provider')
    || (hasRole(saved.role, 'deployer') && Array.isArray(saved.articles) && saved.articles.some((article) => /^Article 49\(3\)(?!\d)/.test(article)));
}
