// The kit's context menu (Dec 17; docs/context-menu.md): a right-click, the context-menu key (or Shift+F10) or a long press on a
// record or card opens a small menu with Copy link, Add a comment and Open in new tab, each only where it applies. The header
// loads this in every app, and nothing changes until an app marks a spot:
//   data-rec="store:C010447"  the record this row or card is (the link names it alone: the same word bindShare reads as rec)
//   data-open="so:SO123"      what opening it shows (open)
//   data-pin="goal-card"      a spot to light on this page (pin; the same attribute the comment pins use)
//   a comment button (comments.js) inside it, or on it, is "Add a comment" on that record; with none, the record it is marked as is
//   offered where umbrella says this person may see it (asked as the menu opens, comments.js may()), under the name the row reads as
//   data-m-href="/settings/?person=a@b.c"  the spot's own address, where the page's link words can't say it
//   data-m-record="promotion:12"  the comments' own word for the record, where it isn't the link's (or "none"); data-m-label its name
// Copy link is the link grabber's own (src/share.js: the address the page's bindShare gives that spot, the same honest copy and toast).
// Everywhere else the browser's menu stays: on a text field, a link inside the record, selected text, an element marked
// data-native-menu, and always with Shift held. The deciding is pure in src/context-menu.js (tested); this file walks the page and draws.
import { icon } from './src/icons.js';
import { shareAddress, shareLink } from './src/share.js';
import { recordOf } from './src/comments.js';
import { resolveTarget, marksOf, recordMark, realLink, menuItems, menuHead, menuKey, typeahead, opensMenu, placeMenu, moved, LONG_PRESS } from './src/context-menu.js';

// a spot's own comment button is the first one whose nearest row or card is the spot itself
const BOUNDARY = 'tr, li, [role="row"], [role="listitem"], .m-card, .m-rail__row, article, [data-rec], [data-open], [data-pin], [data-m-href], [data-m-record], [data-m-ctx]';
const MARKED = '[data-rec], [data-open], [data-m-record]';
const FIELD = 'input, textarea, select, video, audio, [contenteditable]:not([contenteditable="false"])';

const buttonData = (b) => {
  const d = b.dataset;
  let pin = d.mPin ?? null;
  if (typeof pin === 'string' && pin.startsWith('{')) { try { pin = JSON.parse(pin); } catch { /* it was text */ } }
  return { app: d.app, kind: d.kind, id: d.id, label: d.label || '', pin, hidden: b.hidden };
};
const ownButton = (el) => {
  for (const b of el.querySelectorAll('[data-m-comment]')) if (b.parentElement?.closest(BOUNDARY) === el) return buttonData(b);
  return null;
};
/** The spot an element is on, or null where the browser's own menu stays (src/context-menu.js resolveTarget). */
function spotOf(start) {
  if (!(start instanceof Element)) return null;
  const chain = [];
  for (let n = start; n && n !== document.documentElement; n = n.parentElement) {
    const marks = marksOf((a) => n.getAttribute(a));
    const record = recordMark((a) => n.getAttribute(a));
    const marked = !!(marks.rec || marks.open || marks.pin || marks.href || record);
    chain.push({
      el: n, ...marks, record,
      native: n.hasAttribute('data-native-menu'),
      field: n.matches(FIELD),
      link: n.matches('a[href]') && realLink(n.getAttribute('href')),
      comment: n.matches('[data-m-comment]') ? buttonData(n) : (marked || n.matches(BOUNDARY) ? ownButton(n) : null),
    });
  }
  const spot = resolveTarget(chain);
  return spot && offerComment(spot);
}
// what a marked spot is called: what the app says (data-m-label), the name that opens it, its heading, else the first words in it
function nameOf(el) {
  const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const said = tidy(el.getAttribute('data-m-label')) || tidy((el.matches('.m-rowlink') ? el : el.querySelector('.m-rowlink, h1, h2, h3'))?.textContent);
  if (said) return said;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (/\p{L}{2}/u.test(n.data) && !n.parentElement.closest('[data-m-comment], [aria-hidden="true"], [hidden], .m-label, .sr-only, style, script')) return tidy(n.data);
  }
  return tidy(el.getAttribute('aria-label') || el.querySelector('[role="img"][aria-label]')?.getAttribute('aria-label'));
}
// "Add a comment" on a marked record that has no comment button showing: the record itself, where umbrella says this person may see it
function offerComment(spot) {
  if (spot.record || spot.href) spot.name = nameOf(spot.el);
  if (!spot.record || (spot.comment && !spot.comment.hidden) || !canComment() || !window.mammoth.comments.may) return spot;
  const app = header()?.getAttribute('app') || '', own = spot.comment;   // a hidden button names the record best: it is the app's own
  const rec = recordOf(own ? { ...own } : { app, ...spot.record, label: spot.name, pin: spot.rec || spot.open ? null : spot.pin });
  if (!rec) return spot;
  const beside = [...document.querySelectorAll(MARKED)].map((el) => recordMark((a) => el.getAttribute(a))).map((r) => r && recordOf({ app, ...r })).filter(Boolean);
  const said = window.mammoth.comments.may(rec, beside);
  spot.comment = said === false ? null : { ...rec, hidden: false, waiting: said !== true };
  if (spot.comment?.waiting) spot.asked = said;
  return spot;
}
const selected = (target) => {
  const s = document.getSelection?.();
  try { return !!s && !s.isCollapsed && !!s.toString().trim() && s.containsNode(target, true); } catch { return false; }
};
const header = () => document.querySelector('mammoth-header');
const say = (text, o) => window.mammoth?.note?.(text, o);
const canComment = () => !!window.mammoth?.comments && !window.mammoth.comments.readOnly?.();

let menu = null, state = null;   // the open menu, and { spot, items, i, from }
let ignoreNativeUntil = 0;       // the browser's own contextmenu event that follows our key or long press
const close = ({ restore = false } = {}) => {
  if (!menu) return;
  const from = state?.from;
  menu.remove(); menu = null; state = null;
  if (restore && from?.isConnected) from.focus?.({ preventScroll: true });
};
const focusItem = (i) => { state.i = i; menu.querySelectorAll('.m-ctx__item')[i]?.focus({ preventScroll: true }); };

async function pick(key, spot) {
  if (key === 'copy') { await shareLink(header(), { note: say, target: spot }); return; }
  if (key === 'open') {
    const got = await shareAddress(header(), { target: spot });
    if (got.url) window.open(got.url, '_blank', 'noopener');
    else say('That link is too long to open.', { tone: 'bad' });
    return;
  }
  if (key === 'comment' && spot.comment) {
    const c = spot.comment;
    // the thread keeps the record's own address (Copy link's), not the page it was made from; a spot on the page keeps the page's
    const href = spot.rec || spot.open || spot.href ? (await shareAddress(header(), { target: spot })).url : null;
    window.mammoth?.comments?.open({ app: c.app, kind: c.kind, id: c.id, label: c.label, pin: c.pin ?? (spot.pin || undefined), href: href || undefined, from: spot.el, compose: true });
  }
}

// umbrella's answer to an open menu: Add a comment comes on where it waited, or goes
async function settle(m, spot) {
  const yes = await spot.asked;
  if (menu !== m || !state) return;
  const i = state.items.findIndex((it) => it.key === 'comment'), el = m.querySelector('[data-k="comment"]');
  if (yes) {
    spot.comment.waiting = false; state.items[i].waiting = false;
    el.removeAttribute('aria-disabled');
    if (state.want) { close({ restore: true }); void pick('comment', spot); }
    return;
  }
  const had = el.contains(document.activeElement);
  el.remove(); state.items.splice(i, 1);
  if (!state.items.length) { close({ restore: true }); return; }
  if (had) focusItem(0); else if (state.i > i) state.i -= 1;
}

/** Opens the menu for a spot at a point (client pixels). how: 'mouse', 'key' or 'touch'. Returns whether there was a menu to open. */
function openMenu(spot, { x, y, how, from }) {
  const items = menuItems(spot, { comments: canComment() });
  if (!items.length) return false;
  close();
  const head = menuHead(spot);
  menu = document.createElement('div');
  menu.className = 'm-ctx';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', head || 'Actions');
  menu.setAttribute('popover', 'manual');   // the top layer, so a modal dialog doesn't hide it
  menu.innerHTML = `${head ? `<div class="m-ctx__head m-label" role="presentation"></div>` : ''}${items.map((it) => `<button type="button" class="m-ctx__item" role="menuitem" tabindex="-1" data-k="${it.key}"${it.waiting ? ' aria-disabled="true"' : ''}>${icon(it.icon, { size: 16 })}<span>${it.label}</span></button>`).join('')}`;
  if (head) menu.querySelector('.m-ctx__head').textContent = head;
  state = { spot, items, i: 0, from: from || document.activeElement };
  // inside an open dialog when the spot is in one (it makes the rest of the page inert)
  (spot.el?.closest?.('dialog[open]') || document.body).append(menu);
  try { menu.showPopover?.(); } catch { /* no popover here: it stays a fixed menu */ }
  const r = menu.getBoundingClientRect();
  const p = placeMenu({ x, y, width: r.width, height: r.height, view: { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight } });
  menu.style.left = `${p.left}px`;
  menu.style.top = `${p.top}px`;
  focusItem(0);
  if (spot.asked) settle(menu, spot);
  menu.addEventListener('keydown', (e) => {
    if (!state) return;
    const k = menuKey({ i: state.i, n: state.items.length }, e.key);
    if (!k.handled && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const j = typeahead(state.items.map((it) => it.label), state.i, e.key);
      if (j !== state.i) { e.preventDefault(); e.stopPropagation(); focusItem(j); return; }
    }
    if (!k.handled) return;
    e.preventDefault(); e.stopPropagation();
    if (k.act === 'close') { close({ restore: true }); return; }
    if (k.act === 'pick' && state.items[k.i].waiting) { state.want = true; return; }   // it opens as soon as umbrella says yes
    if (k.act === 'pick') { const s = state.spot, key = state.items[k.i].key; close({ restore: true }); void pick(key, s); return; }
    focusItem(k.i);
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest?.('.m-ctx__item');
    if (!b || !state) return;
    const s = state.spot, key = b.dataset.k;
    if (b.getAttribute('aria-disabled') === 'true') { state.want = true; return; }
    close({ restore: how !== 'mouse' });   // a click leaves the focus where it went; the keyboard gets it back on the record
    void pick(key, s);
  });
  menu.addEventListener('contextmenu', (e) => e.preventDefault());
  return true;
}

/**
 * Listens for the menu's openers on a page (the header calls this once; call it yourself only on a page without the header).
 * Returns the undo.
 */
export function bindContextMenu(doc = document, win = window) {
  if (doc.__mammothCtx) return () => {};
  doc.__mammothCtx = true;
  let press = null, swallow = 0;
  const cancelPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
  const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); return () => t.removeEventListener(type, fn, opt); };
  const undo = [];

  // a mouse (or a touch screen that sends it): the spot under the pointer
  undo.push(on(doc, 'contextmenu', (e) => {
    if (Date.now() < ignoreNativeUntil) { e.preventDefault(); return; }
    cancelPress();
    if (e.defaultPrevented || e.shiftKey) { close(); return; }   // the app's own, or Shift: the browser's menu
    const target = e.target instanceof Element ? e.target : null;
    if (menu && target && menu.contains(target)) return;   // the menu has none of its own
    if (!target || selected(target)) { close(); return; }
    const spot = spotOf(target);
    if (spot && openMenu(spot, { x: e.clientX, y: e.clientY, how: 'mouse', from: doc.activeElement })) e.preventDefault();
    else close();
  }));

  // the keyboard: the context-menu key or Shift+F10 on what has the focus
  undo.push(on(doc, 'keydown', (e) => {
    if (!opensMenu(e) || e.defaultPrevented) return;
    const at = doc.activeElement;
    if (!(at instanceof Element) || at === doc.body || at === doc.documentElement) return;
    const spot = spotOf(at);
    if (!spot) return;
    const r = at.getBoundingClientRect();
    const x = r.left + Math.min(24, r.width / 2), y = r.top + Math.min(r.height, 28);
    if (openMenu(spot, { x, y, how: 'key', from: at })) { e.preventDefault(); e.stopPropagation(); ignoreNativeUntil = Date.now() + 1000; }
  }, true));

  // a long press on a touch screen: not when the finger moves (a scroll), lifts, or a second finger comes
  undo.push(on(doc, 'pointerdown', (e) => {
    if (menu && !menu.contains(e.target)) close();
    if (e.pointerType !== 'touch' || !e.isPrimary) { cancelPress(); return; }
    cancelPress();
    const from = { x: e.clientX, y: e.clientY }, target = e.target;
    press = { from, timer: setTimeout(() => {
      press = null;
      if (!(target instanceof Element) || !target.isConnected || selected(target)) return;
      const spot = spotOf(target);
      if (!spot || !openMenu(spot, { x: from.x, y: from.y, how: 'touch', from: doc.activeElement })) return;
      ignoreNativeUntil = Date.now() + 800;   // the browser's own long-press menu, and the click that lifting would send
      swallow = Date.now() + 800;
    }, LONG_PRESS) };
  }, true));
  undo.push(on(doc, 'pointermove', (e) => { if (press && moved(press.from, { x: e.clientX, y: e.clientY })) cancelPress(); }, true));
  for (const t of ['pointerup', 'pointercancel']) undo.push(on(doc, t, cancelPress, true));
  undo.push(on(doc, 'click', (e) => { if (Date.now() < swallow) { e.preventDefault(); e.stopPropagation(); swallow = 0; } }, true));

  // anything that moves the page, or leaves it, takes the menu away
  undo.push(on(win, 'scroll', (e) => { cancelPress(); if (menu && !menu.contains(e.target)) close(); }, true));
  undo.push(on(win, 'resize', () => close()));
  undo.push(on(win, 'blur', () => close()));
  undo.push(on(doc, 'keydown', (e) => { if (e.key === 'Escape' && menu && !menu.contains(e.target)) { e.preventDefault(); close({ restore: true }); } }, true));
  return () => { for (const u of undo) u(); close(); doc.__mammothCtx = false; };
}
if (typeof document !== 'undefined') bindContextMenu();
