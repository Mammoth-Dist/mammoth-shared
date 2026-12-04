// Numbers, dates and times, the same in every app.
// Numbers: short in summaries ($41.2K), exact in tables ($41,206); whole percents (one decimal under 1%);
// a true minus sign; a dot where there is no value.
// Times: in each person's own time zone, marked where it matters (5:12 AM PT, 8:12 AM ET).
export const NONE = '·';
export const MINUS = '−';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function shortNum(v) {
  const a = Math.abs(v);
  if (a >= 1e9) return (a / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
  if (a >= 1e6) return (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (a >= 1e4) return (a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
  if (a >= 1e3) return (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(Math.round(a));
}
const sign = (v) => (v < 0 ? MINUS : '');

/** Money. short: true for summary figures and cards ($41.2K); false for tables ($41,206). */
export function money(v, { short = false, cents = false } = {}) {
  if (!isNum(v)) return NONE;
  if (short) return `${sign(v)}$${shortNum(v)}`;
  return `${sign(v)}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}
/** A count. short: 1.3K in summaries; exact with commas in tables. */
export function count(v, { short = false } = {}) {
  if (!isNum(v)) return NONE;
  return short ? `${sign(v)}${shortNum(v)}` : `${sign(v)}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
}
/** A share (0..1) as a percent: whole numbers, one decimal under 1%. */
export function percent(share) {
  if (!isNum(share)) return NONE;
  const p = share * 100, a = Math.abs(p);
  if (a > 0 && a < 1) return `${sign(p)}${a.toFixed(1)}%`;
  return `${sign(p)}${Math.round(a)}%`;
}
/** A change, always signed: +6, −3, 0. */
export function change(v, fmt = (x) => count(x)) {
  if (!isNum(v)) return NONE;
  if (v === 0) return '0';
  return `${v > 0 ? '+' : MINUS}${fmt(Math.abs(v))}`;
}

// ---- dates and times
const ZONES = { 'America/Los_Angeles': 'PT', 'America/New_York': 'ET', 'America/Chicago': 'CT', 'America/Denver': 'MT', 'America/Phoenix': 'MT' };
export const zoneLabel = (tz) => ZONES[tz] || new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || '';
const parts = (d, tz, opts) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(d);
const asDate = (d) => (d instanceof Date ? d : new Date(d));
const ymd = (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

/** A day: "Dec 3"; weekday: "Thu, Dec 3"; another year: "Dec 3, 2025". */
export function day(d, { tz = 'America/Los_Angeles', weekday = false, now = new Date() } = {}) {
  d = asDate(d); if (Number.isNaN(d.getTime())) return NONE;
  const sameYear = parts(d, tz, { year: 'numeric' }) === parts(now, tz, { year: 'numeric' });
  return parts(d, tz, { ...(weekday ? { weekday: 'short' } : {}), month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}
/** A time: "5:12 AM", or "5:12 AM PT" with the zone. */
export function time(d, { tz = 'America/Los_Angeles', zone = false } = {}) {
  d = asDate(d); if (Number.isNaN(d.getTime())) return NONE;
  const t = parts(d, tz, { hour: 'numeric', minute: '2-digit' });
  return zone ? `${t} ${zoneLabel(tz)}` : t;
}
/** How long ago: just now, 12 min ago, today, 2:41 PM, yesterday, 3 days ago, then the day. */
export function ago(d, { tz = 'America/Los_Angeles', now = new Date() } = {}) {
  d = asDate(d); if (Number.isNaN(d.getTime())) return NONE;
  const s = (now.getTime() - d.getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const days = Math.round((Date.parse(ymd(now, tz)) - Date.parse(ymd(d, tz))) / 86400000);
  if (days <= 0) return `today, ${time(d, { tz })}`;
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return day(d, { tz, now });
}
/** A range of days: "Dec 1–15", "Nov 28 – Dec 3". */
export function range(a, b, { tz = 'America/Los_Angeles', now = new Date() } = {}) {
  a = asDate(a); b = asDate(b);
  const sameMonth = parts(a, tz, { month: 'short', year: 'numeric' }) === parts(b, tz, { month: 'short', year: 'numeric' });
  return sameMonth ? `${day(a, { tz, now })}–${parts(b, tz, { day: 'numeric' })}` : `${day(a, { tz, now })} – ${day(b, { tz, now })}`;
}

/** The browser tab: app first, a dot, then the page; a count in brackets when something is waiting. */
export const tabTitle = (app, page, waiting = 0) => `${waiting > 0 ? `(${waiting}) ` : ''}${app}.${page ? ` · ${page}` : ''}`;
