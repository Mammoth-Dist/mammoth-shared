// The design system's colours, light and dark, each with one meaning everywhere (tags, charts, emails):
//   ink: text, rules, the header      navy: our number, links in the app, what is picked
//   blue: the marks and the one newest thing (in dark, navy and blue share one blue, as the design system sets it)
//   ok (green): done, fine, goal met   late (amber): needs someone, late   bad (red): a problem, failed, out
//   grey: everything else, tracks
// Tag text uses each tone's darker ink: amber on its tint is too faint otherwise.
export const LIGHT = {
  page: '#ffffff', card: '#ffffff', sunken: '#f6f7f8', ink: '#000000', body: '#2a2c30', muted: '#55585f', line: '#d9dbdf', track: '#eef0f4',
  navy: '#24337a', blue: '#6b7cd4', ok: '#1f7a3d', late: '#a86a00', bad: '#a12626', grey: '#9a9da4',
  okTint: '#e6f2ea', lateTint: '#f7efdd', badTint: '#f7e4e4', navyTint: '#e9ecf6',
  okInk: '#14532d', lateInk: '#5d3b00', badInk: '#6d1a1a', navyInk: '#24337a',
};
export const DARK = {
  page: '#000000', card: '#0b0c0d', sunken: '#131416', ink: '#ffffff', body: '#e2e3e6', muted: '#9a9da4', line: '#26282c', track: '#1b1d21',
  navy: '#6b7cd4', blue: '#6b7cd4', ok: '#54b878', late: '#d9a03c', bad: '#e06a6a', grey: '#7a7f89',
  okTint: '#12261a', lateTint: '#2b2110', badTint: '#2e1414', navyTint: '#171b33',
  okInk: '#9fe0b4', lateInk: '#f2d08a', badInk: '#f0a0a0', navyInk: '#c3cbf2',
};
export const palette = (dark = false) => (dark ? DARK : LIGHT);

// ---- the four scales: smooth between their stops, anchored on the palette (core's goal bars, made general)
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function mix(a, b, t) { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); }
function along(stops, v) {
  if (!(v > stops[0][0])) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [x0, c0] = stops[i - 1], [x1, c1] = stops[i];
    if (v <= x1) return mix(c0, c1, (v - x0) / (x1 - x0));
  }
  return stops[stops.length - 1][1];
}
/**
 * A scale's colour for a value.
 *  pace:   actual over where it should be by today (1 = on pace): red at 0.6, amber at 0.8, green at 1 or more
 *  amount: 0..1 of the most: pale to deep navy (dark: dark navy to light blue), no good or bad
 *  change: -1..1 of the biggest move: red down, grey for none, green up
 *  cover:  days of stock: red at 0, amber at 7, green at the target (30 unless given)
 */
export function scale(name, value, { dark = false, target = 30 } = {}) {
  const P = palette(dark);
  const stops = {
    pace: [[0.6, P.bad], [0.8, P.late], [1, P.ok]],
    amount: [[0, P.navyTint], [1, P.navy]],
    change: [[-1, P.bad], [0, dark ? '#3a3d44' : '#d9dbdf'], [1, P.ok]],
    cover: [[0, P.bad], [7, P.late], [target, P.ok]],
  }[name];
  if (!stops) throw new Error(`No scale called ${name}`);
  return along(stops, Number(value));
}
/** Black or white text, whichever reads on the given background. */
export const textOn = (bg) => (hex(bg).reduce((a, b) => a + b, 0) > 420 ? '#000000' : '#ffffff');

// ---- tags: five meanings, a fixed list of which word gets which
export const TAG_TONE = {
  ok: ['Ready', 'Approved', 'Live', 'Goal hit', 'On pace', 'Checked', 'Written', 'Complete', 'Warning on file'],
  late: ['Missing', 'Not ready', 'Unmapped', 'Pilot', 'Changed since live', 'Close', 'Low confidence', 'Not in', 'Invite pending', 'Check in'],
  bad: ['Urgent', 'Behind', 'Dropped', 'No email', 'Failed', 'Not recognized', 'Not started', 'No warning'],
  navy: ['Central buyer', 'From an event', 'Can add', 'In use', 'Open order', 'Has a contact'],
  state: ['Waiting', 'Pending', 'Off', 'Archived', 'Removed', 'Not listed', 'Confirmed', 'Corrected'],
};
const TONE_OF = new Map(Object.entries(TAG_TONE).flatMap(([tone, words]) => words.map((w) => [w.toLowerCase(), tone])));
/** The tone a tag word takes: ok | late | bad | navy | state. Unknown words are just a state. */
export const toneOf = (word) => TONE_OF.get(String(word).trim().toLowerCase()) || 'state';
