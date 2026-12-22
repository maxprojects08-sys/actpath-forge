// Date-only helpers shared by the Forge resolver and UI. The legal maximum is parsed from the quoted graph text.
import { INCIDENT_QUOTES } from './article-73.js';
import { hasOwnSectorLaw } from './penalties.js';

export const INCIDENT_LABEL = 'actpath-incident';
export const PRACTICE_LABEL = 'actpath-incident-practice';
export const INCIDENT_DISCLAIMER = 'Legal information, not legal advice.';
const WORDS = { two: 2 };
export function daysFromQuote(text) {
  const match = /\bnot later than (\d+|two) days\b/.exec(text);
  if (!match) throw new Error('Article 73 reporting maximum is missing from the legal text.');
  return WORDS[match[1]] ?? Number(match[1]);
}
export const INCIDENT_TYPES = [
  { id: 'standard', paragraph: '2', label: 'Other serious incident (Article 73(2))' },
  { id: 'widespread', paragraph: '3', label: 'Widespread infringement or serious, irreversible disruption of critical infrastructure (Article 73(3))' },
  { id: 'death', paragraph: '4', label: 'Death of a person (Article 73(4))' },
].map((type) => ({ ...type, ...INCIDENT_QUOTES[type.paragraph], days: daysFromQuote(INCIDENT_QUOTES[type.paragraph].text) }));

export function dayNumber(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const time = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== iso) return null;
  return time / 86_400_000;
}
export function dueDate(awareness, typeId) {
  const day = dayNumber(awareness);
  const type = INCIDENT_TYPES.find((item) => item.id === typeId);
  if (day === null || !type) return null;
  return new Date((day + type.days) * 86_400_000).toISOString().slice(0, 10);
}
export function incidentEligibility(saved) {
  if (saved?.riskLabel !== 'HIGH-RISK' || hasOwnSectorLaw(saved.plainLabel)) return 'none';
  const roles = Array.isArray(saved.role) ? saved.role : saved.role === 'both' ? ['provider', 'deployer'] : [saved.role];
  return roles.includes('provider') ? 'provider' : roles.includes('deployer') ? 'deployer' : 'none';
}
export function dutyApplication(saved) {
  // The backend's saved dated duty, not an aggregate schedule or a globally hard-coded date.
  const duty = saved?.datedDuties?.find((item) => item.id === 'provider_serious_incidents' && item.article === 'Article 73');
  return dayNumber(duty?.date) === null ? null : duty.date;
}
export function countdown(report, today) {
  if (report.done) return { text: 'Reported', urgent: false };
  const end = dayNumber(report.dueDate);
  const start = dayNumber(today);
  if (end === null || start === null) return { text: 'Due date unavailable', urgent: false };
  const days = end - start;
  return {
    text: days < 0 ? 'Overdue' : days === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}`,
    urgent: days < 2,
  };
}
