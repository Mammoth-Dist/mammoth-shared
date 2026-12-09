// The email kit: what every app's emails are built from, so they look like one family.
// Tables and inline styles only, as email clients need. Each part is its own card on a grey page; the header is
// built like every app's (the logo and the kind of email on top, the animation on the left, the name and one line); the
// footer is one line: Email settings (no "From Sales Ops", Jared, Dec 2026). Small labels are the body font in semi-bold capitals (Gmail
// shows a web mono as Courier). The app's mark and name, and each row, are links that don't look like links; an email's
// main action is a button (buttons, Jared, Dec 9: square, black for the main one as the apps' own, the label in the body font).
import { LIGHT as C, scale, toneOf } from './colors.js';

const F_BODY = "'Public Sans',Arial,Helvetica,sans-serif";
const F_DISPLAY = "Poppins,'Public Sans',Arial,sans-serif";
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plain = 'color:inherit;text-decoration:none';
const link = (href, inner) => (href ? `<a href="${esc(href)}" style="${plain}">${inner}</a>` : inner);
export const label = (t, color = C.muted, size = 10) => `<span style="font-family:${F_BODY};font-weight:600;font-size:${size}px;letter-spacing:.05em;text-transform:uppercase;color:${color}">${esc(t)}</span>`;

/** The header: the app's animation as a GIF on the left (exported from the same animation), its name and one line. */
export function header({ app, line, kind, gif, logo, base = '' }) {
  return `<table ${T} width="100%" bgcolor="#000000" style="background:#000000"><tr><td style="padding:22px 28px 0">
<table ${T} width="100%"><tr><td>${logo ? `<img src="${esc(logo)}" height="20" alt="Mammoth" style="display:block;border:0;height:20px">` : ''}</td>
<td align="right">${label(kind, '#8b8f97', 10)}</td></tr></table></td></tr>
<tr><td style="padding:18px 28px 24px"><table ${T}><tr>
<td valign="middle" style="padding-right:22px">${gif ? `<img src="${esc(gif)}" width="200" alt="" style="display:block;border:0;width:200px">` : ''}</td>
<td valign="middle"><div style="font-family:${F_DISPLAY};font-weight:700;font-size:46px;line-height:1;letter-spacing:-1.4px;color:#ffffff">${esc(app)}<span style="color:${C.blue}">.</span></div>
<div style="padding-top:8px;font-family:${F_BODY};font-size:13px;color:#a8abb2;white-space:nowrap">${esc(line)}</div></td></tr></table></td></tr></table>`;
}

/** A row of three figures, centred, each over a thin black rule. tone: ok | late | bad | navy. */
export function figures(items) {
  const w = Math.floor(100 / Math.max(1, items.length));
  const col = (t) => ({ ok: C.ok, late: C.late, bad: C.bad, navy: C.navy }[t] || C.ink);
  return `<table ${T} width="100%" style="margin-top:12px;table-layout:fixed"><tr>${items.map((s) => `<td valign="top" align="center" width="${w}%" style="padding:8px 6px 4px;border-top:2px solid ${C.ink}">
<div style="font-family:${F_DISPLAY};font-size:22px;font-weight:600;letter-spacing:-.4px;line-height:1;color:${col(s.tone)}">${esc(s.value)}</div>
<div style="padding-top:4px">${label(s.label, C.muted, 9)}</div></td>`).join('')}</tr></table>`;
}

/** One bar: coloured parts (width %, colour), black ticks (%), a caption under it. */
export function bar({ parts = [], ticks = [], caption = '', top = '' }) {
  const cells = parts.filter(([w]) => w > 0).map(([w, c]) => `<td width="${w}%" height="8" style="height:8px;background:${c};font-size:0;line-height:0">&nbsp;</td>`).join('');
  const rest = 100 - parts.reduce((t, [w]) => t + w, 0);
  const tickRow = ticks.length ? `<div style="position:relative;height:0">${ticks.map((x) => `<span style="position:absolute;left:${x}%;top:-11px;width:2px;height:14px;background:${C.ink}"></span>`).join('')}</div>` : '';
  return `<div style="padding-top:14px">${top}<table ${T} width="100%" style="background:${C.track}"><tr>${cells}${rest > 0 ? `<td height="8" style="height:8px;font-size:0;line-height:0">&nbsp;</td>` : ''}</tr></table>${tickRow}
${caption ? `<div style="padding-top:4px;font-family:${F_BODY};font-size:11px;color:${C.muted}">${esc(caption)}</div>` : ''}</div>`;
}
/** A goal bar coloured by pace: actual, goal, the share of selling days gone. */
export function goalBar({ name, actualText, goalText, actual, goal, pace, caption }) {
  const pct = goal ? Math.min(100, (actual / goal) * 100) : 0;
  const colour = goal && pace > 0 ? scale('pace', actual / (goal * pace)) : C.navy;
  const top = `<table ${T} width="100%"><tr><td style="font-family:${F_BODY};font-size:12px;color:${C.muted}">${esc(name)}</td><td align="right" style="font-family:${F_BODY};font-size:12.5px;color:${C.ink}"><b>${esc(actualText)}</b> of ${esc(goalText)}</td></tr></table><div style="height:4px"></div>`;
  return bar({ parts: [[pct, colour]], ticks: pace > 0 && pace < 1 ? [pace * 100] : [], caption, top });
}

/** A tag, tinted by its word's meaning (the fixed list in colors.js). */
export function tag(text) {
  const tone = toneOf(text);
  const [bg, fg, bd] = { ok: [C.okTint, C.okInk, C.okTint], late: [C.lateTint, C.lateInk, C.lateTint], bad: [C.badTint, C.badInk, C.badTint], navy: [C.navyTint, C.navyInk, C.navyTint], state: ['#ffffff', C.ink, C.line] }[tone];
  return `<span style="display:inline-block;padding:1px 6px;background:${bg};color:${fg};border:1px solid ${bd};font-family:${F_BODY};font-weight:600;font-size:10px;letter-spacing:.05em;text-transform:uppercase">${esc(text)}</span>`;
}

/** A list under a small heading: each row a name (a link), a grey line under it, and a figure or tag on the right. */
export function list({ title, extra = '', rows }) {
  const head = title ? `<div style="margin-top:16px;padding-bottom:6px;font-family:${F_DISPLAY};font-weight:600;font-size:14px;color:${C.ink}">${esc(title)}${extra ? ` &nbsp;${extra}` : ''}</div>` : '<div style="height:10px"></div>';
  return head + `<table ${T} width="100%" style="border-collapse:collapse">${rows.map((r) => `<tr>
<td style="padding:6px 10px 6px 0;border-top:1px solid ${C.line};font-family:${F_BODY};font-size:12.5px;line-height:1.35;color:${C.body}">${link(r.href, esc(r.name))}${r.sub ? `<div style="font-size:10.5px;color:${C.muted}">${esc(r.sub)}</div>` : ''}</td>
<td align="right" valign="top" style="padding:6px 0;border-top:1px solid ${C.line};font-family:${F_BODY};font-size:12.5px;font-weight:600;color:${C.ink};white-space:nowrap">${r.tag ? tag(r.tag) : esc(r.value ?? '')}</td></tr>`).join('')}</table>`;
}

/** An app's card: its mark and name (a link to the app), the label on the right, then the body. */
export function section({ app, label: what, href, body, weekly = false, base = '' }) {
  return `<table ${T} width="100%" bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${C.line}"><tr><td style="padding:16px 20px">
<table ${T} width="100%"><tr><td>${link(href, `<table ${T}><tr><td style="padding-right:8px">${markImg(app, base)}</td><td style="font-family:${F_DISPLAY};font-weight:600;font-size:17px;color:${C.ink}">${esc(app)}<span style="color:${C.navy}">.</span></td>${weekly ? `<td style="padding-left:8px">${tag('Weekly')}</td>` : ''}</tr></table>`)}</td>
<td align="right">${what ? label(what, C.muted, 9) : ''}</td></tr></table>${body}</td></tr></table>`;
}
// Email clients don't draw SVG: the mark comes as a PNG from umbrella's kit when a base address is given.
const markImg = (app, base) => (base ? `<img src="${esc(base)}/kit/v1/marks/${esc(app)}.png" width="18" height="18" alt="" style="display:block;border:0;width:18px;height:18px">` : '');

/** The umbrella banner every email opens with: the Mammoth logo | umbrella, and a small label on the right (the kind of
 *  email, or the morning's day). base: umbrella's address, where the kit's images are served. */
export function banner({ right = '', base }) {
  return `<table ${T} width="100%" bgcolor="#000000" style="background:#000000"><tr>
<td style="padding:18px 0 18px 24px" valign="middle"><table ${T}><tr>
<td valign="middle"><img src="${esc(base)}/kit/v1/img/logo-primary-white-blue.png" height="18" alt="Mammoth" style="display:block;border:0;height:18px"></td>
<td valign="middle" style="padding:0 14px"><div style="width:1px;height:22px;background:#4a4d55;font-size:0;line-height:0">&nbsp;</div></td>
<td valign="middle"><img src="${esc(base)}/kit/v1/email/umbrella-lockup.png" width="113" height="22" alt="umbrella." style="display:block;border:0;width:113px;height:22px"></td>
</tr></table></td>
<td align="right" valign="middle" style="padding:18px 24px">${right ? label(right, '#8b8f97', 10) : ''}</td></tr></table>`;
}

/** One app's card under the banner: the app's banner (its animation strip, a link to the app), the label on the right,
 *  the body, and how to stop it. */
export function appCard({ app, strip, bannerSrc, label: what, href, html, weekly = false, stop, base }) {
  const stopLine = stop ? `<div style="padding-top:12px;font-family:${F_BODY};font-size:11px"><a href="${esc(stop.href)}" style="color:${C.muted};text-decoration:underline">Stop these</a> <span style="color:${C.muted}">· ${esc(stop.what)}</span></div>` : '';
  return `<table ${T} width="100%" bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${C.line}">
<tr><td style="padding:0;background:#000000">${href ? `<a href="${esc(href)}" style="text-decoration:none">` : ''} <img src="${esc(bannerSrc || `${base}/kit/v1/email/strip-${strip || app}.gif`)}" width="600" alt="${esc(app)}." style="display:block;width:100%;max-width:600px;height:auto;border:0">${href ? '</a>' : ''}</td></tr>
<tr><td style="padding:14px 20px 16px"><table ${T} width="100%"><tr><td>${weekly ? tag('Weekly') : ''}</td><td align="right">${what ? label(what, C.muted, 9) : ''}</td></tr></table>${html}${stopLine}</td></tr></table>`;
}

/**
 * Any one email an app sends (an invite, goals, an approval, a test): the same shape as the morning email, so every
 * email from every app looks alike (Jared, Dec 9: "all emails under the umbrella banner, a larger banner for the app
 * underneath"). The umbrella banner with the kind of email on the right, the app's card, the footer.
 * @param {{ app: string, strip?: string, kind?: string, label?: string, href?: string, html: string, base: string, settingsUrl: string, preheader?: string, stop?: { href: string, what: string } }} o
 */
export function appEmail({ app, strip, bannerSrc, kind = '', label: what = '', href, html, base, settingsUrl, preheader = '', stop }) {
  return page({ preheader, settingsUrl, parts: [banner({ right: kind, base }), appCard({ app, strip, bannerSrc, label: what, href, html, stop, base })] });
}

/** Buttons: square, black for the main one (the apps' m-btn--primary), outlined for the rest, drawn as tables so every
 *  email client shows them.
 *  [{ href, label, primary? }] */
export function buttons(list) {
  const one = (b) => b.primary
    ? `<td bgcolor="${C.ink}" style="background:${C.ink}"><a href="${esc(b.href)}" style="display:inline-block;padding:11px 18px;font-family:${F_BODY};font-size:13px;font-weight:600;color:#ffffff;text-decoration:none">${esc(b.label)}</a></td>`
    : `<td style="border:1px solid ${C.ink}"><a href="${esc(b.href)}" style="display:inline-block;padding:10px 17px;font-family:${F_BODY};font-size:13px;font-weight:600;color:${C.ink};text-decoration:none">${esc(b.label)}</a></td>`;
  return `<table ${T} style="margin-top:16px"><tr>${list.map((b, i) => `${i ? '<td width="8" style="width:8px;font-size:0">&nbsp;</td>' : ''}${one(b)}`).join('')}</tr></table>`;
}
export const button = (href, text, primary = true) => buttons([{ href, label: text, primary }]);
/** A paragraph in the body of a card. */
export const para = (inner) => `<p style="margin:12px 0 0;font-family:${F_BODY};font-size:13.5px;line-height:1.5;color:${C.body}">${inner}</p>`;
/** A heading in a card's body: lowercase, as the apps write them. */
export const heading = (t) => `<div style="padding-top:6px;font-family:${F_DISPLAY};font-weight:700;font-size:24px;line-height:1.15;letter-spacing:-.4px;color:${C.ink}">${esc(t)}</div>`;
/** A plain link line: the only kind of action an email has (no buttons). */
export const linkLine = (href, t) => `<p style="margin:14px 0 0;font-family:${F_BODY};font-size:13.5px;font-weight:600"><a href="${esc(href)}" style="color:${C.navy};text-decoration:underline">${esc(t)}</a></p>`;

/** The footer: one line, and the only real link in the email. */
export const footer = (settingsUrl) => `<div style="padding:4px 4px 0;font-family:${F_BODY};font-size:11px;color:${C.muted}"><a href="${esc(settingsUrl)}" style="color:${C.muted};text-decoration:underline">Email settings</a></div>`;

/** The whole email: a grey page, each part its own card with a small gap, the footer as plain text under them. */
export function page({ preheader = '', parts, settingsUrl }) {
  const cards = parts.map((p) => `<tr><td style="padding:0 0 10px">${p}</td></tr>`).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>'
    + `<body style="margin:0;padding:0;background:#eceef1"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>`
    + `<table ${T} width="100%" bgcolor="#eceef1" style="background:#eceef1"><tr><td align="center" style="padding:24px 10px">`
    + `<table ${T} width="100%" style="max-width:600px">${cards}<tr><td>${footer(settingsUrl)}</td></tr></table></td></tr></table></body></html>`;
}
