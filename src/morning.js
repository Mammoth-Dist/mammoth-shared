// The morning email (Jared, Dec 7: "strips, umbrella in the top line"): one email a person gets each morning from
// umbrella, with a card for each app they're in that has something for them today. A slim black top line (the Mammoth
// logo | umbrella, and the day), then each app's card, its own header animation as a strip across its top, then one
// footer line. It replaces each app's own scheduled email (spiff's nightly, core's weekly, ecomm's daily and weekly);
// an app's invite and leads' routing still go on their own.
//
// The apps make the cards; umbrella gathers them, puts each person's together and sends one email (umbrella/server/
// morning.mjs). What an app hands umbrella for today, POST /api/umbrella/morning { op: 'cards', day } (answerMorning in
// umbrella-server.js):
//
//   { id, app, to, for?: { name, email }, dry?: true, key, strip, label, weekly?, href, subject, preheader, html, text }
//
//   to       the address it goes to, after the app's own mode: the person (Live), or each redirect address with for set
//            to whom it was for (Redirect); dry is set in Dry run, and umbrella sends it to no one
//   key      which of the app's emails it is (spiff.rep, core.weekly), for the person's own switches in umbrella
//   strip    the strip GIF across the card's top (strip-<strip>.gif in the kit), the app's animation
//   html     the card's body only: the kit's email parts (email.js), no page, no header, no footer
//
// Then { op: 'sent', results: [{ id, status: 'sent'|'failed'|'held', to, subject, error? }] }, so the app keeps its
// own outbox and never makes the same card twice.
import { LIGHT as C } from './colors.js';
import { esc, appCard, banner } from './email.js';

const F_BODY = "'Public Sans',Arial,Helvetica,sans-serif";
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
// the order the cards come in: the one most people get first
export const CARD_ORDER = Object.freeze(['spiff', 'core', 'ecomm', 'leads', 'build', 'survey']);
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A YYYY-MM-DD day as the top line says it: "Wednesday, Dec 9". */
export function daySaid(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  return `${DAY_NAMES[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** The top line: the umbrella banner with the day on the right (email.js banner). base: umbrella's address. */
export const topLine = ({ day, base }) => banner({ right: daySaid(day), base });

/** One app's card: its strip (a link to the app), then the label on the right, the body, and how to stop it (email.js appCard). */
export const card = appCard;

const STOP_WHAT = { 'spiff.rep': 'your spiff numbers, every morning', 'spiff.team': 'the spiff team summary', 'core.weekly': 'the core weekly', 'ecomm.daily': 'ecomm’s work waiting', 'ecomm.weekly': 'the ecomm weekly summary' };

/**
 * One person's morning email from their cards (any order; drawn in CARD_ORDER).
 * @param {{ day: string, cards: any[], base: string, settingsUrl: string, forWhom?: { name: string, email: string } | null }} o
 * @returns {{ subject: string, html: string, text: string, preheader: string }}
 */
export function morningEmail({ day, cards, base, settingsUrl, forWhom = null }) {
  const sorted = cards.slice().sort((a, b) => CARD_ORDER.indexOf(a.app) - CARD_ORDER.indexOf(b.app) || String(a.key).localeCompare(String(b.key)));
  const said = daySaid(day);
  // one card: its own subject, as the app would have said it; more: the apps, in order
  const apps = [...new Set(sorted.map((c) => c.app))];
  const base0 = sorted.length === 1 && sorted[0].subject ? sorted[0].subject : `Your morning · ${apps.join(', ')}`;
  const subject = forWhom ? `[For ${forWhom.name || forWhom.email}${forWhom.email ? ` <${forWhom.email}>` : ''}] ${base0}` : base0;
  const preheader = sorted.map((c) => c.preheader).filter(Boolean).join(' · ') || said;
  const parts = [topLine({ day, base }), ...sorted.map((c) => card({ ...c, base, stop: { href: settingsUrl, what: STOP_WHAT[c.key] || `${c.app}’s card` } }))];
  const rows = parts.map((p) => `<tr><td style="padding:0 0 10px">${p}</td></tr>`).join('');
  const footer = `<div style="padding:4px 4px 0;font-family:${F_BODY};font-size:11px;color:${C.muted}"><a href="${esc(settingsUrl)}" style="color:${C.muted};text-decoration:underline">Email settings</a></div>`;
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>'
    + `<body style="margin:0;padding:0;background:#eceef1"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>`
    + `<table ${T} width="100%" bgcolor="#eceef1" style="background:#eceef1"><tr><td align="center" style="padding:24px 10px">`
    + `<table ${T} width="100%" style="max-width:600px">${rows}<tr><td>${footer}</td></tr></table></td></tr></table></body></html>`;
  const text = [`${said}`, ...sorted.map((c) => `${c.app.toUpperCase()}${c.label ? ` · ${c.label}` : ''}\n${c.text || ''}${c.href ? `\n${c.href}` : ''}`), `Email settings: ${settingsUrl}`].join('\n\n');
  return { subject, html, text, preheader };
}

/** Cards as one email each: grouped by where they go and whom they're for (a redirect address gets each person's apart). */
export function groupCards(cards) {
  const m = new Map();
  for (const c of cards) {
    const to = String(c.to || '').trim().toLowerCase();
    if (!to) continue;
    const k = `${to}|${String(c.for?.email || '').toLowerCase()}`;
    if (!m.has(k)) m.set(k, { to, for: c.for || null, cards: [] });
    m.get(k).cards.push(c);
  }
  return [...m.values()];
}

/** A card as an app hands it over, checked: anything not a card is dropped (an app's mistake never sends half an email). */
export function cleanCard(c, app) {
  if (!c || typeof c !== 'object' || !c.to || !c.html || !c.id) return null;
  return {
    id: String(c.id), app, to: String(c.to).trim().toLowerCase(), for: c.for && c.for.email ? { name: String(c.for.name || ''), email: String(c.for.email).toLowerCase() } : null,
    dry: c.dry === true, key: String(c.key || `${app}.card`), strip: String(c.strip || app).replace(/[^a-z0-9-]/g, ''), label: String(c.label || ''),
    weekly: c.weekly === true, href: c.href ? String(c.href) : null, subject: String(c.subject || ''), preheader: String(c.preheader || ''), html: String(c.html), text: String(c.text || ''),
    person: String(c.for?.email || c.to).toLowerCase(),
  };
}
