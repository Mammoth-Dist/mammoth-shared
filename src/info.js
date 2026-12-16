// The "i" every app uses (Dec 9): the circled i build, ecomm and leads already draw (their .info__i), its words shown by
// the tooltip public/info.js installs. INFO_ICON stays for anything that wants the icon set's square version. info('Dropped Dec 9: off the shelf') gives the markup; the words are escaped.
// Richer form (Dec 16, docs/tips.md): info({ head, body, rows: [{ label, value, tone }], status: { tone, text }, link: { label, href } })
// shows the structured card (.m-tip). A plain string still works, and still sits in data-m-info as the words.
import { day, time, ago } from './format.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const INFO_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M4 4h16v16H4zM12 11v6M12 7v1.5"/></svg>';
/** The words of a tip as one plain line (a label for a screen reader, and data-m-info for anything that only reads that). */
export function tipWords(x) {
  if (!x) return '';
  if (typeof x === 'string') return x;
  const rows = (x.rows || []).map((r) => `${r.label}: ${r.value}`);
  return [x.head, x.body, ...rows, x.status?.text].filter(Boolean).map((p) => String(p).replace(/\.$/, '')).join('. ');
}
export function info(x) {
  const words = tipWords(x);
  if (!words) return '';
  const rich = typeof x === 'object' ? ` data-m-tip="${esc(JSON.stringify(x))}"` : '';
  return `<span class="m-info" tabindex="0" role="button" aria-label="${esc(`More: ${words}`)}" data-m-info="${esc(words)}"${rich}><span aria-hidden="true">i</span></span>`;
}
// What the header's data chip says in the same tooltip (Dec 9): current, late or failed; when the data loaded, in the
// person's time zone; and, for someone who can open it, that a click opens Data health.
//   dataSaid({ state: 'late', loaded: '2026-12-09T17:12:00Z', tz: 'America/Los_Angeles', open: true })
//   → 'Late. Last loaded Dec 9, 9:12 AM PT. Click to open Data health.'
const DATA_WORD = { fresh: 'Current', late: 'Late', failed: 'Failed' };
export function dataSaid({ state = 'fresh', loaded, tz = 'America/Los_Angeles', open = false, now = new Date() } = {}) {
  const known = DATA_WORD[state] ? state : 'fresh';
  const at = loaded ? `${day(loaded, { tz, now })}, ${time(loaded, { tz, zone: true })}` : '';
  return [`${DATA_WORD[known]}.`, at && `${known === 'fresh' ? 'Loaded' : 'Last loaded'} ${at}.`, open && 'Click to open Data health.'].filter(Boolean).join(' ');
}
/** "2 h ago": ago() from format.js, with the hours between 1 and 24 said (ago() says "today, 7:12 AM" there). */
export function since(d, { tz = 'America/Los_Angeles', now = new Date() } = {}) {
  const t = new Date(d).getTime(), s = (now.getTime() - t) / 1000;
  if (Number.isNaN(t)) return '';
  if (s >= 3600 && s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return ago(d, { tz, now });
}
const STATE_TONE = { fresh: 'pos', late: 'late', failed: 'neg' };
/**
 * The data chip's card (Dec 16): the source, how fresh it is, the exact time, where it stands, and a way to Data health.
 * Each piece the page doesn't know is left out (nothing invented): next (when the next run is due), sources and problems
 * (counts), source (its name; else "<app> data"), href (where Data health is; none, no link).
 *   dataTip({ app: 'core', state: 'late', loaded, now, sources: 8, problems: 1, href: '/settings/health?app=core' })
 */
export function dataTip({ app, source, state = 'fresh', loaded, next, sources, problems, href, tz = 'America/Los_Angeles', now = new Date() } = {}) {
  const known = DATA_WORD[state] ? state : 'fresh';
  const at = (d) => `${day(d, { tz, now })}, ${time(d, { tz, zone: true })}`;
  const valid = (d) => d && !Number.isNaN(new Date(d).getTime());
  const count = (n) => n !== undefined && n !== null && n !== '' && Number.isFinite(Number(n)) && Number(n) >= 0;
  const rows = [];
  if (valid(loaded)) rows.push({ label: known === 'fresh' ? 'Loaded' : 'Last loaded', value: at(loaded) });
  if (valid(next)) rows.push({ label: 'Next run', value: at(next) });
  if (count(sources)) rows.push({ label: 'Sources', value: String(Number(sources)) });
  if (count(problems)) rows.push(Number(problems) > 0 ? { label: 'With problems', value: String(Number(problems)), tone: 'neg' } : { label: 'With problems', value: 'None', tone: 'pos' });
  return {
    head: source || (app ? `${app} data` : 'Data'),
    ...(valid(loaded) ? { body: `Updated ${since(loaded, { tz, now })}` } : {}),
    rows,
    status: { tone: STATE_TONE[known], text: DATA_WORD[known] },
    ...(href ? { link: { label: 'Data health', href } } : {}),
  };
}
