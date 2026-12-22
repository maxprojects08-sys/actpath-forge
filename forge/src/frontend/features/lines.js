// One colour and one plain answer per verdict, shared by every feature in this folder, so the map, the versions you can
// ship, the graph comparison, the backlog X-ray and the quiz all tell the same story. Colour is never the only signal:
// each line also carries its words.
import { displayLabel, plural, riskStyle } from '../components/model.js';

const tone = (name) => ({
  bold: `color.background.${name}.bold`, soft: `color.background.${name}`, border: `color.border.${name}`, text: `color.text.${name}`,
  onBold: name === 'warning' ? 'color.text.warning.inverse' : 'color.text.inverse',
});
const grey = { bold: 'color.background.neutral.bold', soft: 'color.background.neutral', border: 'color.border', text: 'color.text.subtle', onBold: 'color.text.inverse' };

// rank: how far a design is from being shippable. 0 cannot ship as described, 3 only general duties are left.
const LINES = {
  PROHIBITED: { rank: 0, colors: tone('danger') },
  'POSSIBLY PROHIBITED': { rank: 0, colors: tone('danger') },
  'HIGH-RISK': { rank: 1, colors: tone('warning') },
  GPAI: { rank: 1, colors: tone('discovery') },
  TRANSPARENCY: { rank: 2, colors: tone('information') },
  'NOT HIGH-RISK': { rank: 3, colors: tone('success') },
  MINIMAL: { rank: 3, colors: tone('success') },
  'OUT OF SCOPE': { rank: 3, colors: grey },
};

const ship = {
  PROHIBITED: () => 'Do not ship as described',
  'POSSIBLY PROHIBITED': () => 'Do not ship as described',
  // Cars, aircraft and other Section B products are high-risk with no duty listed here, so "once 0 duties are met" would be nonsense.
  'HIGH-RISK': (duties, count) => (count ? `Can ship once ${duties} are met` : 'High-risk, under the approval rules of its own sector'),
  GPAI: (duties) => `Can ship once ${duties} are met`,
  TRANSPARENCY: () => 'Can ship if people are told',
  'NOT HIGH-RISK': () => 'Can ship, with the assessment on file',
  MINIMAL: () => 'Can ship, only general duties apply',
  'OUT OF SCOPE': () => 'Outside the AI Act as described',
};

/**
 * How a classified result is drawn: { key, short, rank, ship, colors: { bold, soft, border, text, onBold } }.
 * Null when there is no verdict (an open question), so callers must show the question instead of a colour.
 * @param {any} result a result of POST /api/forge/classify
 */
export function verdictLine(result) {
  const label = result?.status === 'classified' ? displayLabel(result.verdict?.label, result.verdict?.plain_label) : null;
  const key = String(label ?? '').toUpperCase();
  const line = LINES[key];
  if (!line) return null;
  const count = result.duty_count ?? 0;
  return { key, short: riskStyle(key).short, ...line, ship: ship[key](plural(count, 'duty', 'duties'), count) };
}
