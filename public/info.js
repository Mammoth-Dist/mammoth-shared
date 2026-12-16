// The "i" every app uses (Jared, Dec 9): <span class="m-info" data-m-info="what it says">…</span>, made by info() in
// src/info.js. Its words show in the kit's tooltip card (.m-tip) on hover, on keyboard focus and on a tap, placed on the
// page itself (fixed) so a list that scrolls or a card that clips can't cut it off; Escape, a scroll or a tap elsewhere
// hides it. The header installs this once in every app; an app without the header can import it too.
// A plain tip is its words (data-m-info). A richer one (Dec 16, docs/tips.md) adds data-m-tip, JSON:
//   { head, body, rows: [{ label, value, tone }], status: { tone, text }, link: { label, href } }
// drawn as a small label, the main line, key and value rows, a status line with a dot, and a link. A tip with a link is a
// dialog the pointer can move into (it waits a moment before it goes), and Tab from its i goes to the link.
// Inside a shadow root (the header's data chip), events reach the page as the root's host, so the root listens too:
// install(shadowRoot). An element that is also a link (data-m-info on an <a href>, the data chip) keeps its click: a
// mouse click or Enter follows it; on a touch screen the first tap shows the words and a second follows it.
const ID = 'm-info-tip';
const GRACE = 140;   // ms a tip with a link waits before it goes, so the pointer can cross the gap into it (a delay, not motion)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TONES = { pos: 'pos', ok: 'pos', late: 'late', warn: 'late', neg: 'neg', bad: 'neg', muted: 'muted' };
const tone = (t) => TONES[t] || 'muted';
// a link only goes to this site, another page or a web address (never javascript:)
const safeHref = (h) => (/^(https?:\/\/|\/|#|\.{1,2}\/)/i.test(String(h || '').trim()) ? String(h).trim() : '');

/** What a tip is made of, from its string or its object: { head, body, rows, status, link }, each piece only if it has words. */
export function tipSpec(x) {
  const s = typeof x === 'string' ? { body: x } : (x && typeof x === 'object' ? x : {});
  const text = (v) => (v === undefined || v === null ? '' : String(v).trim());
  const rows = (Array.isArray(s.rows) ? s.rows : []).filter((r) => r && text(r.label) && text(r.value)).map((r) => ({ label: text(r.label), value: text(r.value), tone: r.tone ? tone(r.tone) : '' }));
  const status = s.status && text(s.status.text) ? { tone: tone(s.status.tone), text: text(s.status.text) } : null;
  const href = safeHref(s.link?.href);
  const link = href && text(s.link.label) ? { label: text(s.link.label), href } : null;
  return { head: text(s.head), body: text(s.body), rows, status, link };
}
/** The tip's inside, as markup: head, main line, rows, status, link. Every word is escaped. */
export function tipHtml(x) {
  const s = tipSpec(x);
  return [
    s.head && `<div class="m-tip__head m-label">${esc(s.head)}</div>`,
    s.body && `<div class="m-tip__body">${esc(s.body)}</div>`,
    s.rows.length && `<dl class="m-tip__rows">${s.rows.map((r) => `<div class="m-tip__row"><dt>${esc(r.label)}</dt><dd class="m-tip__v${r.tone ? ` m-tip__v--${r.tone}` : ''}">${esc(r.value)}</dd></div>`).join('')}</dl>`,
    s.status && `<div class="m-tip__status"><i class="m-tip__dot m-tip__dot--${s.status.tone}" aria-hidden="true"></i><span>${esc(s.status.text)}</span></div>`,
    s.link && `<a class="m-tip__link" href="${esc(s.link.href)}">${esc(s.link.label)}</a>`,
  ].filter(Boolean).join('');
}
/**
 * Where a tip goes so it never leaves the screen. Everything in pixels: anchor and tip { top, left, width, height } (the
 * anchor's bottom is top + height), view { width, height }. Above the anchor if it fits, else below, else the side with
 * more room, kept inside the screen; sideways it is centred on the anchor and held inside, and `arrow` is where along the
 * tip the little point sits (still over the anchor, never in a corner).
 */
export function place({ anchor, tip, view, gap = 8, margin = 6, inset = 12 }) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const cx = anchor.left + anchor.width / 2, bottom = anchor.top + anchor.height;
  const left = clamp(cx - tip.width / 2, margin, Math.max(margin, view.width - tip.width - margin));
  const roomAbove = anchor.top - gap - margin, roomBelow = view.height - bottom - gap - margin;
  const below = tip.height <= roomAbove ? false : tip.height <= roomBelow ? true : roomBelow > roomAbove;
  const top = clamp(below ? bottom + gap : anchor.top - gap - tip.height, margin, Math.max(margin, view.height - tip.height - margin));
  return { left, top, below, arrow: clamp(cx - left, Math.min(inset, tip.width / 2), Math.max(tip.width - inset, tip.width / 2)) };
}

let tip = null, on = null, touch = false, pressedOn = null, at = null, grace = 0;
const hide = () => { clearTimeout(grace); if (tip) { tip.remove(); tip = null; } if (on) { on.removeAttribute('aria-describedby'); on = null; } };
const later = () => { clearTimeout(grace); grace = setTimeout(hide, GRACE); };
const specOf = (el) => {
  const raw = el.getAttribute('data-m-tip');
  if (raw) { try { const s = tipSpec(JSON.parse(raw)); if (s.head || s.body || s.rows.length || s.status) return s; } catch { /* its words are in data-m-info */ } }
  return tipSpec(el.getAttribute('data-m-info') || '');
};
const show = (el) => {
  const spec = specOf(el); if (!spec.head && !spec.body && !spec.rows.length && !spec.status) return;
  if (on === el) return;
  hide(); on = el;
  tip = Object.assign(document.createElement('div'), { id: ID, className: `m-tip m-tip--info${spec.link ? ' m-tip--link' : ''}`, role: spec.link ? 'dialog' : 'tooltip', innerHTML: tipHtml(spec) });
  if (spec.link) tip.setAttribute('aria-label', spec.head || 'Details');
  tip.addEventListener('pointerenter', () => clearTimeout(grace));
  tip.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && on && !on.contains(e.relatedTarget)) later(); });
  tip.addEventListener('focusout', (e) => { if (on && !tip.contains(e.relatedTarget) && !on.contains(e.relatedTarget) && e.relatedTarget !== on) hide(); });
  document.body.append(tip);
  // an id can't be pointed at from inside a shadow root: an element there carries its words in its own label
  if (el.getRootNode() === document) el.setAttribute('aria-describedby', ID);
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  at = { top: r.top, left: r.left };
  const p = place({ anchor: { top: r.top, left: r.left, width: r.width, height: r.height }, tip: { width: t.width, height: t.height }, view: { width: window.innerWidth, height: window.innerHeight } });
  tip.style.left = `${p.left}px`;
  tip.style.top = `${p.top}px`;
  tip.classList.toggle('m-tip--below', p.below);
  tip.style.setProperty('--m-tip-x', `${p.arrow}px`);
};
const isLink = (el) => el.matches('a[href]');
const inTip = (e) => !!tip && e.composedPath().includes(tip);
// root: the document, or a shadow root its host put it in
function listen(root) {
  if (root.__mammothInfo) return;
  root.__mammothInfo = true;
  const target = (e) => (e.target instanceof Element ? e.target.closest('[data-m-info]') : null);
  root.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; pressedOn = on; }, true);
  root.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const el = target(e); if (el) { if (on === el) clearTimeout(grace); show(el); } });
  root.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const el = target(e);
    if (el && el === on && !el.contains(e.relatedTarget)) { if (tip?.classList.contains('m-tip--link')) later(); else hide(); }
  });
  root.addEventListener('focusin', (e) => { const el = target(e); if (el) show(el); });
  root.addEventListener('focusout', (e) => { const el = target(e); if (el && el === on && !(tip && tip.contains(e.relatedTarget))) hide(); });
  // a tap shows it (and doesn't press what the i sits in); a tap anywhere else hides it, but not one inside it (its
  // link). A link: a click goes through (on a touch screen, once its words were showing before the tap)
  root.addEventListener('click', (e) => {
    const el = target(e);
    if (el) {
      if (isLink(el) && (e.detail === 0 || !touch || pressedOn === el)) { hide(); return; }
      e.preventDefault(); e.stopPropagation();
      // shown before this press: the press hides it; shown by it (a tap focuses first), it stays
      if (on === el && (pressedOn === el || e.detail === 0)) hide(); else show(el);
    } else if (on && !e.composedPath().includes(on) && !inTip(e)) hide();
  }, true);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && on) {   // closing a tip is all Escape does then: a row page under it stays
      const back = tip?.contains(document.activeElement) ? on : null;
      hide(); e.preventDefault(); if (back) back.focus?.();
    }
    const el = target(e);
    if (el && !isLink(el) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); if (on === el) hide(); else show(el); }
    // Tab from the i goes to the tip's link (the tip sits at the end of the page, out of the tab order)
    if (el && el === on && e.key === 'Tab' && !e.shiftKey) { const a = tip?.querySelector('a'); if (a) { e.preventDefault(); a.focus(); } }
  }, true);
}
function install(root) {
  if (typeof document === 'undefined') return;
  if (root && root !== document) { listen(root); return; }
  if (window.__mammothInfo) return;
  window.__mammothInfo = true;
  listen(document);
  // a scroll that moves what it points at hides it (a tap's focus can send a scroll that moves nothing)
  window.addEventListener('scroll', () => { if (!on) return; const r = on.getBoundingClientRect(); if (Math.abs(r.top - at.top) > 2 || Math.abs(r.left - at.left) > 2) hide(); }, true);
  window.addEventListener('resize', hide);
}
install();
export { install };
