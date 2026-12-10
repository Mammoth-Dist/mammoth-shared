// The "i" every app uses (Dec 9): the circled i build, ecomm and leads already draw (their .info__i), its words shown by
// the tooltip public/info.js installs. INFO_ICON stays for anything that wants the icon set's square version. info('Dropped Dec 9: off the shelf') gives the markup; the words are escaped.
import { day, time } from './format.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const INFO_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M4 4h16v16H4zM12 11v6M12 7v1.5"/></svg>';
export function info(text) {
  if (!text) return '';
  return `<span class="m-info" tabindex="0" role="button" aria-label="${esc(`More: ${text}`)}" data-m-info="${esc(text)}"><span aria-hidden="true">i</span></span>`;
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
