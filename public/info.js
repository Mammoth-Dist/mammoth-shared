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
// One tooltip system (Dec 17, docs/tips.md): the same card also shows data-tip="words" on any element, and a native
// title="words" is upgraded to it the first time the pointer or the keyboard reaches it (moved to data-tip, with an
// aria-label or aria-describedby kept), so every app gets the kit's card without editing each title.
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

/* ---------- one tooltip system: data-tip, and the title upgrade (Dec 17, docs/tips.md) ---------- */
const HOVER = 400;   // ms the pointer rests before a data-tip or title tip shows (a delay, not motion); the keyboard shows it at once
// a native title on these is not a tooltip (a form field's hint, an iframe's name, the page's own head)
const SKIP = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'OPTGROUP', 'IFRAME', 'FRAME', 'EMBED', 'OBJECT', 'HTML', 'HEAD', 'BODY', 'META', 'LINK', 'STYLE', 'SCRIPT', 'BASE', 'TITLE', 'NOSCRIPT', 'TEMPLATE']);
const XHTML = 'http://www.w3.org/1999/xhtml';
/** A tooltip's words: spaces tidied, line breaks kept (a title may run to several lines). */
export const tipWordsOf = (v) => String(v ?? '').replace(/[ \t\f\v\u00a0]+/g, ' ').replace(/ ?\r?\n ?/g, '\n').trim();
/** Whether a native title may become the kit's card: not a form field, not the browser's own (iframe...), not an SVG shape, not marked data-native-title, and with words. */
export function upgradable({ tag, title, native = false, svg = false } = {}) {
  if (native || svg || !tipWordsOf(title)) return false;
  return !SKIP.has(String(tag || '').toUpperCase());
}
/** How a title's words stay for a screen reader once the title is gone: as the element's name when it has none (an icon), else as its description. */
export const keptAs = ({ hasName = false, hasText = false } = {}) => (hasName || hasText ? 'describe' : 'label');
/** A name that may be cut short on screen (data-tip-cut): its own width, or a child's, runs past its box. */
export const isCut = (el) => el.scrollWidth > el.clientWidth + 1 || [...(el.children || [])].some((c) => c.scrollWidth > c.clientWidth + 1);
/**
 * Moves an element's title into data-tip (the card draws it; the browser's box can't be styled) and keeps its words for a
 * screen reader: aria-label when the element has no name, else aria-describedby (describe(words) gives the id of a hidden
 * copy of them; aria-description when it can't). Returns the words, or '' when the element is left alone. `attr` is where
 * they go (data-tip; data-m-title on a page whose own engine already answers data-tip).
 */
export function upgradeTitle(el, { attr = 'data-tip', describe } = {}) {
  if (!el?.getAttribute) return '';
  const words = tipWordsOf(el.getAttribute('title'));
  const svg = !!el.namespaceURI && el.namespaceURI !== XHTML;
  if (!upgradable({ tag: el.tagName, title: words, native: !!el.closest?.('[data-native-title]'), svg })) return '';
  if (!el.hasAttribute(attr)) el.setAttribute(attr, words);
  el.removeAttribute('title');
  const named = !!(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('alt'));
  if (keptAs({ hasName: named, hasText: !!String(el.textContent ?? '').trim() }) === 'label') el.setAttribute('aria-label', words);
  else {
    const id = describe ? describe(words) : '';
    if (!id) el.setAttribute('aria-description', words);
    else { const was = el.getAttribute('aria-describedby') || ''; if (!was.split(/\s+/).includes(id)) el.setAttribute('aria-describedby', was ? `${was} ${id}` : id); }
  }
  return words;
}
// the hidden copies of titles' words that aria-describedby points at: one per distinct words, so a redrawn list doesn't grow the page
const descs = new Map();
function describeWords(words) {
  let id = descs.get(words);
  if (id && document.getElementById(id)) return id;
  if (!id && descs.size >= 400) return '';
  let host = document.getElementById('m-tip-descs');
  if (!host) { host = Object.assign(document.createElement('div'), { id: 'm-tip-descs', hidden: true }); document.body.append(host); }
  id = id || `m-tipd-${descs.size + 1}`;
  host.append(Object.assign(document.createElement('span'), { id, textContent: words }));
  descs.set(words, id);
  return id;
}
// A page with its own data-tip engine (build's and ecomm's tipInit, the #appTip card) keeps answering data-tip: the kit leaves
// those elements alone, and what it upgrades from a title goes to data-m-title instead, so one thing never shows two cards.
const ownEngine = () => typeof document !== 'undefined' && (!!document.getElementById('appTip') || document.documentElement.hasAttribute('data-own-tips'));
const wordsOf = (el) => el.getAttribute('data-m-title') || (ownEngine() ? '' : el.getAttribute('data-tip')) || '';
// a hand-made card that already draws this element's words (a CSS ::after with attr(data-tip)): not drawn twice
function drawnByCss(el, words) {
  try {
    const first = words.split('\n')[0];
    return ['::after', '::before'].some((p) => { const c = getComputedStyle(el, p).content; return !!c && c !== 'none' && c !== 'normal' && c.replace(/\\(.)/g, '$1').includes(first); });
  } catch { return false; }
}
// a tap on a data-tip thing that does nothing else shows its words; a button or link keeps its tap
const INTERACTIVE = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [contenteditable], [tabindex]:not([tabindex="-1"])';

let tip = null, on = null, kind = 'info', by = null, touch = false, pressedOn = null, at = null, grace = 0, timer = 0, want = null, watcher = 0, described = null;
const hide = () => {
  clearTimeout(grace); clearTimeout(timer); clearInterval(watcher); want = null; by = null;
  if (tip) { tip.remove(); tip = null; }
  if (described) { described.removeAttribute('aria-describedby'); described = null; }
  on = null;
};
const later = () => { clearTimeout(grace); grace = setTimeout(hide, GRACE); };
const specOf = (el) => {
  const raw = el.getAttribute('data-m-tip');
  if (raw) { try { const s = tipSpec(JSON.parse(raw)); if (s.head || s.body || s.rows.length || s.status) return s; } catch { /* its words are in data-m-info */ } }
  return tipSpec(el.getAttribute('data-m-info') || wordsOf(el));
};
const show = (el) => {
  const spec = specOf(el); if (!spec.head && !spec.body && !spec.rows.length && !spec.status) return;
  if (on === el) return;
  hide(); on = el;
  kind = el.hasAttribute('data-m-info') ? 'info' : 'tip';
  tip = Object.assign(document.createElement('div'), { id: ID, className: `m-tip m-tip--info${spec.link ? ' m-tip--link' : ''}`, role: spec.link ? 'dialog' : 'tooltip', innerHTML: tipHtml(spec) });
  tip.setAttribute('popover', 'manual');   // the top layer: over a modal dialog too (kit.css .m-tip[popover])
  if (spec.link) tip.setAttribute('aria-label', spec.head || 'Details');
  tip.addEventListener('pointerenter', () => clearTimeout(grace));
  tip.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && on && !on.contains(e.relatedTarget)) later(); });
  tip.addEventListener('focusout', (e) => { if (on && !tip.contains(e.relatedTarget) && !on.contains(e.relatedTarget) && e.relatedTarget !== on) hide(); });
  // inside an open dialog when the thing is in one (a modal dialog is its own layer, and makes the rest of the page inert)
  (el.closest?.('dialog[open]') || document.body).append(tip);
  try { tip.showPopover?.(); } catch { /* no popover here: it stays a fixed card */ }
  // an id can't be pointed at from inside a shadow root: an element there carries its words in its own label. A data-tip or
  // title tip already has its words as its label or description (upgradeTitle), so it points at nothing
  if (kind === 'info' && el.getRootNode() === document) { el.setAttribute('aria-describedby', ID); described = el; }
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  at = { top: r.top, left: r.left };
  const p = place({ anchor: { top: r.top, left: r.left, width: r.width, height: r.height }, tip: { width: t.width, height: t.height }, view: { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight } });
  tip.style.left = `${p.left}px`;
  tip.style.top = `${p.top}px`;
  tip.classList.toggle('m-tip--below', p.below);
  tip.style.setProperty('--m-tip-x', `${p.arrow}px`);
  // a page that redraws what the pointer rests on, or a pointer that left without a word, takes the tip away
  watcher = setInterval(() => { if (!on || !on.isConnected || (kind === 'tip' && by === 'pointer' && !on.matches(':hover'))) hide(); }, 500);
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
    } else {
      // a tap on a data-tip thing that does nothing else (a bar, a label) shows its words; a second tap, or a tap elsewhere, hides them
      const t = touch && e.target instanceof Element ? e.target.closest('[data-tip]') : null;
      if (t && !t.closest('[data-m-info]') && wordsOf(t) && !t.closest(INTERACTIVE)) { if (on === t) hide(); else { show(t); by = 'tap'; } return; }
      if (on && !e.composedPath().includes(on) && !inTip(e)) hide();
    }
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
// data-tip and title (document only): the pointer rests on it for HOVER ms, or the keyboard reaches it, and the card shows
function listenTips() {
  const nearest = (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest('[data-m-info]')) return null;
    return t.closest('[data-tip], [data-m-title], [title]');
  };
  // a title becomes data-tip the first time the pointer or focus reaches it, before the browser's own box would show
  const ready = (el) => {
    if (el.hasAttribute('title')) upgradeTitle(el, { attr: ownEngine() ? 'data-m-title' : 'data-tip', describe: describeWords });
    const words = wordsOf(el);
    if (!words) return '';
    if (el.hasAttribute('data-tip-cut') && !isCut(el)) return '';
    return words;
  };
  const arm = (el, how, now) => {
    clearTimeout(timer); want = el;
    const go = () => { if (want !== el || !el.isConnected) return; if (how === 'pointer' && !el.matches(':hover')) return; if (drawnByCss(el, wordsOf(el))) return; show(el); by = how; };
    if (now) go(); else timer = setTimeout(go, HOVER);
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = nearest(e);
    if (!el || el === on || el === want) return;
    if (ready(el)) arm(el, 'pointer');
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const el = nearest(e);
    if (el && (el === on || el === want) && kind !== 'info' && !el.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target instanceof Element && e.target.matches('[data-tip], [data-m-title], [title]') && !e.target.closest('[data-m-info]') ? e.target : null;
    if (!el || el === on) return;
    let seen = false;
    try { seen = el.matches(':focus-visible'); } catch { /* an older browser: no tip on focus */ }
    if (seen && ready(el)) arm(el, 'focus', true);
  });
  document.addEventListener('focusout', (e) => { if (e.target === on && by === 'focus') hide(); else if (e.target === want) { clearTimeout(timer); want = null; } });
  // pressing it, like the browser's own box, takes the tip away
  document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') { clearTimeout(timer); want = null; if (on && kind === 'tip' && by !== 'tap') hide(); } }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { clearTimeout(timer); want = null; } }, true);
}
function install(root) {
  if (typeof document === 'undefined') return;
  if (root && root !== document) { listen(root); return; }
  if (window.__mammothInfo === 2) return;
  // an older copy of this file (core bundles it) may have installed first and can't be taken out: it keeps the i, this one adds the rest
  const older = !!window.__mammothInfo;
  window.__mammothInfo = 2;
  if (older) document.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, true); else listen(document);
  listenTips();
  // a scroll that moves what it points at hides it (a tap's focus can send a scroll that moves nothing)
  window.addEventListener('scroll', () => { if (!on) return; const r = on.getBoundingClientRect(); if (Math.abs(r.top - at.top) > 2 || Math.abs(r.left - at.left) > 2) hide(); }, true);
  window.addEventListener('resize', hide);
}
install();
export { install };
