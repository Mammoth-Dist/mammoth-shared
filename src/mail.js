// Email settings every app shares (Settings > Email): one set of modes, the redirect list, and the days each scheduled
// email goes out. Each app keeps its own outbox and relay; what happens to a message is decided here, so the three
// modes mean the same in every app.
//
//   live       everyone gets their own
//   redirect   every message goes to the redirect addresses instead, its subject naming who it was for
//   dry_run    recorded with what it would have said, and sent to no one
//
// Pilot is gone (Dec 8): an app that still has it stored reads it as redirect, to the addresses it had.
// The time of day is umbrella's, not an app's: everything goes out together in the morning email.
//
// Nobody gets an app's emails until they have been sent its invite (Dec 8). Someone given an app without an invite can
// use it and hears nothing from it; an admin can switch their emails on by hand, or off for someone invited. The invite
// itself always goes. leads' routing (lead packets, asks, reminders) is not an app email in this sense and is left out.

export const MODES = Object.freeze(['live', 'redirect', 'dry_run']);
export const MODE_SAID = Object.freeze({ live: 'Live', redirect: 'Redirect', dry_run: 'Dry run' });
export const DAYS = Object.freeze(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
export const DAY_SAID = Object.freeze({ mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' });
export const WEEKDAYS = Object.freeze(['mon', 'tue', 'wed', 'thu', 'fri']);
export const SEND_TIME = '07:00';   // the morning email, Pacific, until someone changes it in umbrella
// whose role in an app lets them change its email (Sales Ops, umbrella's owners, can change every app's)
export const EMAIL_ADMINS = Object.freeze({ build: ['admin'], core: ['admin'], ecomm: ['admin'], leads: ['admin'], spiff: ['admin'], survey: ['sales_ops'] });

const ADDRESS = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const LONG = { monday: 'mon', tuesday: 'tue', wednesday: 'wed', thursday: 'thu', friday: 'fri', saturday: 'sat', sunday: 'sun' };

/** A stored mode as one of the three: pilot (any app's) is redirect; anything unknown is dry_run, which sends nothing. */
export function normalMode(v) {
  const s = String(v ?? '').replace(/"/g, '').trim().toLowerCase();
  if (s === 'pilot') return 'redirect';
  return MODES.includes(s) ? s : 'dry_run';
}

/** Addresses from a list or from text split by commas, semicolons, spaces or new lines: lowercased, valid, once each. */
export function addressList(v) {
  const parts = Array.isArray(v) ? v.flatMap((x) => String(x ?? '').split(/[\s,;]+/)) : String(v ?? '').split(/[\s,;]+/);
  return [...new Set(parts.map((x) => x.trim().toLowerCase()).filter((x) => ADDRESS.test(x)))];
}
/** The parts of a typed list that are not addresses, to say which ones were left out. */
export function notAddresses(v) {
  const parts = Array.isArray(v) ? v.flatMap((x) => String(x ?? '').split(/[\s,;]+/)) : String(v ?? '').split(/[\s,;]+/);
  return parts.map((x) => x.trim()).filter((x) => x && !ADDRESS.test(x));
}

/** A list of days as the short keys, in week order: 'Monday', 'mon', 'Mon' all read as mon; 'Off' and unknowns drop out. */
export function dayList(v) {
  const raw = Array.isArray(v) ? v : String(v ?? '').split(/[\s,;]+/);
  const keys = new Set(raw.map((x) => String(x ?? '').trim().toLowerCase()).map((x) => LONG[x] || x).filter((x) => DAYS.includes(x)));
  return DAYS.filter((d) => keys.has(d));
}
/** The weekday key of a YYYY-MM-DD day. */
export function dayKeyOf(iso) {
  const n = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).getUTCDay();
  return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][n];
}
/** Whether an email whose days are these goes out on this YYYY-MM-DD day. */
export const sendsOn = (days, iso) => dayList(days).includes(dayKeyOf(iso));
/** Days as words: Every day, Weekdays, Mondays, Mon, Wed and Fri, or Never. */
export function daysSaid(v) {
  const d = dayList(v);
  if (!d.length) return 'Never';
  if (d.length === 7) return 'Every day';
  if (d.length === 5 && WEEKDAYS.every((x) => d.includes(x))) return 'Weekdays';
  if (d.length === 1) return `${({ mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' })[d[0]]}s`;
  const s = d.map((x) => DAY_SAID[x]);
  return `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}`;
}
/** One email's days from an app's email_days setting (a JSON object of key to days), else the fallback. */
export function emailDays(stored, key, fallback = []) {
  let o = stored;
  if (typeof o === 'string') { try { o = JSON.parse(o || '{}'); } catch { o = {}; } }
  const v = o && typeof o === 'object' && !Array.isArray(o) ? o[key] : undefined;
  return v === undefined ? dayList(fallback) : dayList(v);
}

/**
 * Whether a person gets an app's emails (not its invite, which always goes): invited, unless switched off by hand; not
 * invited, only when switched on by hand. emailOn is the hand switch: true, false, or null for neither.
 * @param {{ invitedAt?: unknown, emailOn?: boolean | null }} p
 */
export function getsEmail(p) {
  if (p?.emailOn === true) return true;
  if (p?.emailOn === false) return false;
  return !!p?.invitedAt;
}
/** Why a person does or doesn't get an app's emails, for the recipient list. */
export function emailSaid(p) {
  if (p?.emailOn === true) return p.invitedAt ? 'Invited' : 'On by hand (not invited)';
  if (p?.emailOn === false) return 'Off by hand';
  return p?.invitedAt ? 'Invited' : 'Not invited yet: emails off';
}

/** A time of day as HH:MM (24 hours), or null: '7:00 AM', '7am', '07:00' and '19:30' all read. */
export function timeOf(v) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?\s*$/i.exec(String(v ?? ''));
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0); }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
/** HH:MM as 7:00 AM. */
export function timeSaid(v) {
  const t = timeOf(v);
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * What happens to one message in a mode: sent to whom, with what subject, or held.
 * @param {{ to: string, toName?: string, subject: string }} msg
 * @param {{ mode: string, redirect?: string[] | string }} s
 * @returns {{ action: 'send', to: string[], subject: string } | { action: 'suppress', reason: string } | { action: 'fail', error: string }}
 */
export function resolveDelivery(msg, s) {
  const mode = normalMode(s.mode);
  if (mode === 'dry_run') return { action: 'suppress', reason: 'Dry run: recorded, not sent.' };
  if (mode === 'redirect') {
    const to = addressList(s.redirect);
    if (!to.length) return { action: 'fail', error: 'Redirect needs at least one address (Settings, Email). Nothing was sent.' };
    const who = msg.toName && msg.toName !== msg.to ? `${msg.toName} <${msg.to}>` : msg.to;
    return { action: 'send', to, subject: `[For ${who}] ${msg.subject}` };
  }
  return { action: 'send', to: [msg.to], subject: msg.subject };
}

/** What a mode needs and lacks, in words for Settings, Email. */
export function modeProblems(s) {
  const mode = normalMode(s.mode);
  return mode === 'redirect' && !addressList(s.redirect).length ? ['Redirect needs at least one address. Until it has one, nothing is sent.'] : [];
}

/**
 * A change to an app's email settings, as the Email page sends it, checked: only what is given and well formed.
 * { mode?, redirect?, emails?: { [key]: { on?: boolean, days?: string[], people?: { [email]: boolean | null } } },
 *   people?: { [email]: boolean | null } }
 * people at the top switches a person for every email of the app; under an email (a row marked perEmail, Dec 15), for
 * that email alone. null: back to following the invite.
 * Throws an Error with a sentence a person can read when something cannot be taken.
 * @param {any} raw
 * @param {string[] | null} [keys]
 * @returns {EmailChange}
 */
/**
 * @typedef {{ [email: string]: boolean | null }} PeopleSwitches  each address on, off, or null (back to the invite)
 * @typedef {{ mode?: string, redirect?: string[], emails?: { [key: string]: { on?: boolean, days?: string[], people?: PeopleSwitches } },
 *   people?: PeopleSwitches }} EmailChange
 * An email's row as an app describes it to the Email page (GET /api/umbrella/email emails[]), the fields the page reads:
 * @typedef {{ key: string, label: string, scheduled?: boolean, days?: string[], when?: string, to?: string, on?: boolean | null,
 *   canSwitch?: boolean, perPerson?: boolean, perEmail?: boolean,
 *   who?: { email?: string, id?: string, name?: string, role?: string, gets?: boolean, can?: boolean, said?: string }[] }} EmailRow
 *   perEmail: true, the switch beside each person in its "who gets it" list is for this email alone (sent as
 *   emails[key].people), not the app-wide person switch (people). Without it, as before.
 */
// each address in a change's people, checked: on, off or null
function peopleSwitches(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('That change could not be read.');
  const out = {};
  for (const [email, on] of Object.entries(raw)) {
    const a = addressList(email)[0];
    if (!a) throw new Error(`${email} is not an email address.`);
    out[a] = on === null ? null : !!on;   // null: back to following the invite
  }
  return out;
}
export function cleanEmailChange(raw, keys = null) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  if (b.mode !== undefined) {
    const m = String(b.mode);
    if (!MODES.includes(m)) throw new Error('Pick Live, Redirect or Dry run.');
    out.mode = m;
  }
  if (b.redirect !== undefined) {
    const bad = notAddresses(b.redirect);
    if (bad.length) throw new Error(`${bad.slice(0, 3).join(', ')} ${bad.length === 1 ? 'is not an email address' : 'are not email addresses'}.`);
    out.redirect = addressList(b.redirect);
  }
  if (b.emails !== undefined) {
    if (!b.emails || typeof b.emails !== 'object' || Array.isArray(b.emails)) throw new Error('That change could not be read.');
    out.emails = {};
    for (const [k, v] of Object.entries(b.emails)) {
      if (keys && !keys.includes(k)) throw new Error('That email is not one of this app’s.');
      const e = {};
      if (v && v.on !== undefined) e.on = !!v.on;
      if (v && v.days !== undefined) e.days = dayList(v.days);
      if (v && v.people !== undefined) e.people = peopleSwitches(v.people);
      out.emails[k] = e;
    }
  }
  if (b.people !== undefined) out.people = peopleSwitches(b.people);
  if (out.mode === 'redirect' && out.redirect && !out.redirect.length) throw new Error('Redirect needs at least one address.');
  return out;
}

/**
 * Whether an app's part of Settings > Email folds into its one table: a part marked share: 'email' whose blocks are all
 * matrices, a row a person and a column an email (build's notifications, switched per person and role). Any other part
 * (leads' lists) is drawn under the table, as the app describes it.
 */
export const foldsIntoEmail = (page) => page?.share === 'email' && Array.isArray(page.blocks) && page.blocks.length > 0 && page.blocks.every((b) => b?.type === 'matrix');

/**
 * Such a part's emails, as the table has every app's: each column an email that goes when it happens (when, to, from the
 * column), with no switch of its own; who gets it is each row whose cell it has, their switch the cell (off: their role
 * can't have it). A person's switch presses the block's cellAction with { column, on } for their row, as the app's own
 * matrix does.
 * @param {{ key: string, blocks: any[] }} page
 * @param {Record<string, any[]>} blocks the part's read: rows by block key
 */
export function matrixEmails(page, blocks = {}) {
  return (page?.blocks || []).flatMap((b) => (b.columns || []).map((c) => ({
    key: `${b.key}:${c.key}`, label: c.label, scheduled: false, when: c.when || '', to: c.to || '', on: null, canSwitch: false, perPerson: true,
    page: page.key, action: b.cellAction, column: c.key,
    who: (blocks[b.key] || []).filter((r) => r?.cells?.[c.key]).map((r) => {
      const x = r.cells[c.key];
      return { id: String(r.id), email: r.email || '', name: r.label || r.email || '', role: r.sub || '', gets: !!x.on && !x.off, can: !x.off, said: x.title || '' };
    }),
  })));
}
