// The kit's context menu, the half that is plain data in and text out (Dec 17; docs/context-menu.md). A right-click, the
// context-menu key (or Shift+F10) or a long press on a record or card opens a small menu: Copy link, Add a comment, Open in
// new tab, each only where it applies. public/context-menu.js walks the page and draws; this file decides, so test/context-menu.test.js
// runs it in node: what a spot is (a chain of plain descriptions, innermost first), which items it gets, how the keys move,
// and where the menu goes so it never leaves the screen.

/** How long a finger rests before a long press opens the menu (ms), and how far it may drift before it is a scroll (px). */
export const LONG_PRESS = 500;
export const MOVE_SLOP = 10;

const clean = (v, n) => { const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim(); return s ? s.slice(0, n) : ''; };

/**
 * The words an element carries about itself: data-rec (kind:key), data-open (kind:key) and data-pin (text), cut to the link grabber's caps,
 * and data-m-href, the spot's own whole address where it has one the page's link words can't say (a person in Settings, a thread in its app).
 */
export function marksOf(get) {
  return { rec: clean(get('data-rec'), 160), open: clean(get('data-open'), 160), pin: clean(get('data-pin'), 120), href: clean(get('data-m-href'), 4000) };
}

/**
 * The record a comment on a marked spot is about: { kind, id }, or null. It is what the spot is (data-rec) or opens (data-open), as umbrella
 * and the app's can-see answer name it. Where the app's comments call it something else (build's link word is promo, its comments'
 * kind promotion), or a card marked only data-pin belongs to a record, the app says so: data-m-record="promotion:12"; "none" is no comments.
 */
export function recordMark(get) {
  const s = clean(get('data-m-record'), 160) || clean(get('data-rec'), 160) || clean(get('data-open'), 160);
  const i = s.indexOf(':');
  return i > 0 && i < s.length - 1 ? { kind: s.slice(0, i), id: s.slice(i + 1) } : null;
}
/** Whether a link goes anywhere. "#" and javascript: are buttons drawn as links (build's names): they don't keep the browser's menu. */
export const realLink = (href) => href !== null && href !== undefined && !/^\s*(#\s*$|javascript:)/i.test(href);

/**
 * What a right-click is on. chain: the clicked element and every ancestor, innermost first, each
 *   { el?, rec, open, pin, href, native (data-native-menu), field (a text field or media: its own menu), link (an a[href]),
 *     record: { kind, id } | null (recordMark), comment: { app, kind, id, label, pin, hidden } | null (the comment button it is, or owns) }.
 * The first element that is a record (it carries rec, open, pin, data-m-href or data-m-record, or owns a comment button) is the spot. The browser's own menu
 * stays (null) for: a spot marked data-native-menu, a text field, and a link inside the record (a link has menu needs of its own).
 */
export function resolveTarget(chain) {
  let sawLink = false;
  for (const n of chain || []) {
    if (!n) continue;
    if (n.native || n.field) return null;
    const marked = !!(n.rec || n.open || n.pin || n.href || n.record);
    if (n.link && !marked) { sawLink = true; continue; }
    if (marked || n.comment) {
      if (sawLink) return null;
      const comment = n.comment || null;
      // a comment's own pin is a spot too, so a card whose button names one can be linked
      const pin = n.pin || (comment && typeof comment.pin === 'string' ? clean(comment.pin, 120) : '');
      return { el: n.el ?? null, rec: n.rec || '', open: n.open || '', pin, href: n.href || '', record: n.record || null, comment };
    }
  }
  return null;
}

/** Whether the spot has an address: one the link grabber can write (a record, something that opens, a spot to light) or its own. */
export const hasAddress = (t) => !!(t && (t.rec || t.open || t.pin || t.href));

/**
 * The items this spot gets, in the order shown. `comments`: the page has the kit's comments and the person may write (not
 * View as); umbrella must also have said they may see the record (a button of its own is shown, not hidden). While umbrella is
 * being asked (comment.waiting) the item waits in its place, so nothing moves under the pointer. [] means no menu: the browser's stays.
 */
export function menuItems(t, { comments = false } = {}) {
  if (!t) return [];
  const items = [];
  if (hasAddress(t)) items.push({ key: 'copy', label: 'Copy link', icon: 'link' });
  if (comments && t.comment && !t.comment.hidden) items.push({ key: 'comment', label: 'Add a comment', icon: 'comment', ...(t.comment.waiting ? { waiting: true } : {}) });
  if (hasAddress(t)) items.push({ key: 'open', label: 'Open in new tab', icon: 'external' });
  return items;
}

/** What the menu is about, in its head: the name of the record, as its comment button has it or as the spot reads. */
export const menuHead = (t) => clean(t?.comment?.label || t?.name, 80);

/**
 * One key in an open menu. state { i: the item that has the focus, n: how many }. Returns { i, act, handled }: the next
 * item; act 'pick' (Enter, Space) or 'close' (Escape, Tab); handled false for a key the menu does not use (so the page keeps it).
 */
export function menuKey({ i = 0, n = 0 } = {}, key) {
  if (key === 'Escape' || key === 'Tab') return { i, act: 'close', handled: true };
  if (!n) return { i: 0, act: null, handled: false };
  switch (key) {
    case 'ArrowDown': return { i: (i + 1) % n, act: null, handled: true };
    case 'ArrowUp': return { i: (i - 1 + n) % n, act: null, handled: true };
    case 'Home': return { i: 0, act: null, handled: true };
    case 'End': return { i: n - 1, act: null, handled: true };
    case 'Enter': case ' ': return { i, act: 'pick', handled: true };
    default: return { i, act: null, handled: false };
  }
}
/** Typing a letter goes to the next item that starts with it (from after the current one, round the list); the same item if none does. */
export function typeahead(labels, i, ch) {
  const c = String(ch ?? '').toLowerCase();
  if (c.length !== 1 || !/\S/.test(c)) return i;
  const n = labels.length;
  for (let k = 1; k <= n; k += 1) { const j = (i + k) % n; if (String(labels[j]).toLowerCase().startsWith(c)) return j; }
  return i;
}
/** Whether a key opens the menu from the keyboard: the context-menu key, or Shift+F10. */
export const opensMenu = (e) => e.key === 'ContextMenu' || (e.key === 'F10' && !!e.shiftKey && !e.ctrlKey && !e.altKey);

/**
 * Where the menu goes so it never leaves the screen. Pixels: the point it was asked at, its size, the screen's. It opens down
 * and to the right of the point; where that doesn't fit it opens up and to the left of it; then it is held inside the margin.
 */
export function placeMenu({ x, y, width, height, view, margin = 6 }) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const left = x + width + margin <= view.width ? x : x - width;
  const top = y + height + margin <= view.height ? y : y - height;
  return { left: clamp(left, margin, Math.max(margin, view.width - width - margin)), top: clamp(top, margin, Math.max(margin, view.height - height - margin)) };
}

/** Whether a finger has moved far enough since it went down to be a scroll or a swipe, not a long press. */
export const moved = (a, b, slop = MOVE_SLOP) => Math.abs(a.x - b.x) > slop || Math.abs(a.y - b.y) > slop;
