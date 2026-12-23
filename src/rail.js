// The rail's logic (Jared, Dec 16): a side list with search and groups that folds away, as core's store list has it,
// made a kit piece. Everything here is plain data in, text out, so it is tested without a page (test/rail.test.js);
// public/rail.js draws it, wires the events and keeps the folded state. docs/rail.md is the guide.
//
// An item is { id, name, detail?, detailHtml?, tag?, done?, group?, keys? }:
//   name         what the row is (it wraps; never cut off)
//   detail       the small line under it (plain text)       detailHtml  the same, as your own markup (you escape it)
//   tag          'C4' or { text: 'C4', tone: 'navy' }; tone is ok, late, bad, navy or state (the default)
//   done         true draws the small check at the row's end; false (rather than left out) keeps its place, so the tags line up
//   group        a group's name; rows with the same group sit together under its head, with a count
//   keys         more words the search finds (a store number, a chain), not drawn
import { icon } from './icons.js';

/** Every word the rail says; an app passes words: { ... } to change any (a translation, a different noun). */
export const WORDS = Object.freeze({
  title: 'List',
  noun: Object.freeze(['item', 'items']),
  search: '',            // the search box's words; empty says "Find a <noun>"
  fold: 'Fold the list away',
  unfold: 'Open the list',
  none: 'Nothing matches',
  clear: 'Clear the search',
  done: 'Done',
  of: 'of',
});

export const TONES = Object.freeze(['ok', 'late', 'bad', 'navy', 'state']);
const ROWS_PER_PAGE = 8;   // PageUp and PageDown

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Words as the search compares them: lower case, no accents, one space between. */
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** An item as the rail keeps it (ids are text, a tag is { text, tone }). */
export function railItem(it) {
  const t = it.tag == null || it.tag === '' ? null : typeof it.tag === 'object' ? it.tag : { text: it.tag };
  const keys = Array.isArray(it.keys) ? it.keys.join(' ') : it.keys || '';
  return {
    id: String(it.id), name: String(it.name ?? ''), detail: it.detail == null ? '' : String(it.detail), detailHtml: it.detailHtml == null ? '' : String(it.detailHtml),
    tag: t && String(t.text ?? '') ? { text: String(t.text), tone: TONES.includes(t.tone) ? t.tone : 'state' } : null,
    rec: it.rec == null ? '' : String(it.rec), href: it.href == null ? '' : String(it.href), done: !!it.done, marked: typeof it.done === 'boolean', group: it.group == null || it.group === '' ? null : String(it.group), keys: String(keys), raw: it,
  };
}

const haystack = (it) => norm([it.name, it.detail, it.group, it.tag?.text, it.keys].filter(Boolean).join(' '));

/** Whether an item matches what was typed: every word typed is somewhere in its name, detail, group, tag or keys. */
export function railMatch(item, q) {
  const terms = norm(q).split(' ').filter(Boolean);
  if (!terms.length) return true;
  const hay = haystack(item);
  return terms.every((t) => hay.includes(t));
}
export const railFilter = (items, q) => (norm(q) ? items.filter((it) => railMatch(it, q)) : items);

/**
 * Items in groups, in the order given: a group sits where its first item is (core: "the group placed where its best-ranked
 * store would be"), its rows together in their own order; an item with no group stands alone, with no head. order: ['C4',
 * 'C3'] puts those groups first, in that order, the rest after in the order given. -> [{ key, items }] (key null: alone).
 */
export function railGroups(items, { order = [] } = {}) {
  const by = new Map(), out = [];
  for (const it of items) {
    if (it.group == null) { out.push({ key: null, items: [it] }); continue; }
    let g = by.get(it.group);
    if (!g) { g = { key: it.group, items: [] }; by.set(it.group, g); out.push(g); }
    g.items.push(it);
  }
  if (!order.length) return out;
  const rank = (g) => { const i = g.key == null ? -1 : order.indexOf(g.key); return i < 0 ? order.length : i; };
  return out.map((g, i) => [g, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
}

/**
 * What the rail shows for the typed words: { groups: [{ key, items, meta }], ids: every shown id in order, shown, total }.
 * meta(key, items) is a small line on a group's head ("3 open"), for the items that match.
 */
export function railView(items, { q = '', order = [], meta } = {}) {
  const hit = railFilter(items, q);
  const groups = railGroups(hit, { order }).map((g) => ({ ...g, meta: g.key != null && meta ? String(meta(g.key, g.items) ?? '') : '' }));
  return { groups, ids: groups.flatMap((g) => g.items.map((it) => it.id)), shown: hit.length, total: items.length, marks: items.some((it) => it.marked) };
}

/** "24", or "3 of 24" while the search narrows it. */
export const countText = (shown, total, of = WORDS.of) => (shown === total ? String(total) : `${shown} ${of} ${total}`);

/** The row that holds the one tab stop: the one last on, else the current one, else the first. */
export function tabStop(ids, active, current) {
  if (ids.includes(active)) return active;
  if (ids.includes(current)) return current;
  return ids[0] ?? null;
}

/**
 * The keyboard, as data. at is where focus is: 'search', a row's id, or null. Returns what to do:
 * { focus: 'search' | id, open: id, clear: true } (any of them, or {} for "leave the key alone").
 *   Down and Up move a row (Up from the first row goes to the search; Down from the search goes to the current row, or the first);
 *   Home, End, PageUp and PageDown move on a row; Enter opens the row (from the search: the first match);
 *   Escape clears the search, and with nothing to clear leaves it for the current row; "/" goes to the search.
 */
export function railStep({ ids = [], at = null, key, current = null, q = '' } = {}) {
  const n = ids.length, i = ids.indexOf(at), inSearch = at === 'search';
  const row = (k) => ids[Math.max(0, Math.min(n - 1, k))];
  switch (key) {
    case 'ArrowDown':
      if (!n) return {};
      return inSearch || i < 0 ? { focus: ids.includes(current) ? current : ids[0] } : { focus: row(i + 1) };
    case 'ArrowUp':
      if (inSearch) return {};
      return i <= 0 ? { focus: 'search' } : { focus: row(i - 1) };
    case 'Home': return n && i >= 0 ? { focus: ids[0] } : {};
    case 'End': return n && i >= 0 ? { focus: ids[n - 1] } : {};
    case 'PageDown': return n && i >= 0 ? { focus: row(i + ROWS_PER_PAGE) } : {};
    case 'PageUp': return n && i >= 0 ? { focus: row(i - ROWS_PER_PAGE) } : {};
    case 'Enter':
      if (inSearch) return n && norm(q) ? { open: ids[0] } : {};
      return i >= 0 ? { open: ids[i] } : {};
    case 'Escape':
      if (norm(q) || q) return { clear: true };
      return inSearch && n ? { focus: ids.includes(current) ? current : ids[0] } : {};
    case '/': return inSearch ? {} : { focus: 'search' };
    default: return {};
  }
}

/* ---------- the folded state, remembered per app (and per rail, where an app has more than one) ---------- */
export const storeKey = (app, id = '') => `mammoth-rail:${app}${id ? `:${id}` : ''}`;
/** Whether it was left folded; fallback is the app's first-visit choice. storage is localStorage (or anything with getItem). */
export function readFolded(storage, app, id = '', fallback = false) {
  try { const v = storage?.getItem(storeKey(app, id)); return v === '1' ? true : v === '0' ? false : !!fallback; } catch { return !!fallback; }
}
export function saveFolded(storage, app, id = '', folded = false) {
  try { storage?.setItem(storeKey(app, id), folded ? '1' : '0'); } catch { /* private mode: it just isn't remembered */ }
}

/* ---------- the pieces, as HTML ---------- */
const noun = (words, n) => (n === 1 ? words.noun[0] : words.noun[1]);
export const searchWords = (words) => words.search || `Find a ${words.noun[0]}`;

/** One row. tab: whether it holds the tab stop; current: whether it is the open one. */
export function rowHtml(it, { tab = false, current = false, words = WORDS, slot = false } = {}) {
  return `<button type="button" class="m-rail__row" data-id="${esc(it.id)}"${it.rec ? ` data-rec="${esc(it.rec)}"` : ''}${it.href ? ` data-m-href="${esc(it.href)}"` : ''} tabindex="${tab ? 0 : -1}"${current ? ' aria-current="true"' : ''}>`
    + `<span class="m-rail__text"><span class="m-rail__name">${esc(it.name)}</span>${it.detailHtml ? `<span class="m-rail__detail">${it.detailHtml}</span>` : it.detail ? `<span class="m-rail__detail">${esc(it.detail)}</span>` : ''}</span>`
    + (it.tag ? `<span class="m-tag m-tag--${it.tag.tone}">${esc(it.tag.text)}</span>` : '')
    + (it.done ? `<span class="m-rail__done" role="img" aria-label="${esc(words.done)}">${icon('check', { size: 16 })}</span>` : slot ? '<span class="m-rail__done" aria-hidden="true"></span>' : '')
    + '</button>';
}

/** The list inside the box: groups with heads and counts, or the rows alone, or the empty line. uid keeps the heads' ids apart. */
export function listHtml(view, { current = null, tab = null, words = WORDS, q = '', uid = 'r' } = {}) {
  if (!view.groups.length) {
    return `<div class="m-rail__none">${esc(words.none)}${norm(q) ? ` <button type="button" class="m-link" data-rail="clear">${esc(words.clear)}</button>` : ''}</div>`;
  }
  return view.groups.map((g, k) => {
    const rows = g.items.map((it) => rowHtml(it, { tab: it.id === tab, current: it.id === current, words, slot: view.marks })).join('');
    if (g.key == null) return rows;
    const id = `m-rail-${uid}-g${k}`;
    return `<div class="m-rail__group" role="group" aria-labelledby="${id}"><div class="m-rail__ghead" id="${id}"><span class="m-rail__gname">${esc(g.key)}</span><span class="m-rail__gcount m-figure">${g.items.length}</span>${g.meta ? `<span class="m-rail__gmeta">${esc(g.meta)}</span>` : ''}</div>${rows}</div>`;
  }).join('');
}

/** The whole rail: the panel (head, search, list) and the strip it folds into. */
export function railHtml(view, { title = WORDS.title, words = WORDS, current = null, tab = null, q = '', folded = false, search = true, uid = 'r' } = {}) {
  const sw = esc(searchWords(words));
  return `<div class="m-rail__panel">`
    + `<div class="m-rail__head"><span class="m-label m-rail__title">${esc(title)}</span><span class="m-rail__count m-figure" role="status" aria-live="polite" data-rail="count">${countText(view.shown, view.total, words.of)}</span>`
    + `<button type="button" class="m-rail__fold" data-rail="fold" aria-expanded="${!folded}" aria-label="${esc(words.fold)}" title="${esc(words.fold)}">${icon('next', { size: 16 })}</button></div>`
    + (search ? `<div class="m-rail__tools"><input class="m-input m-rail__search" type="search" data-rail="search" placeholder="${sw}" aria-label="${sw}" value="${esc(q)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-keyshortcuts="/"><kbd class="m-rail__kbd" aria-hidden="true">/</kbd></div>` : '')
    + `<div class="m-rail__list m-scrollbar" data-rail="list">${listHtml(view, { current, tab, words, q, uid })}</div></div>`
    + `<button type="button" class="m-rail__strip" data-rail="unfold" aria-expanded="${!folded}" aria-label="${esc(words.unfold)}" title="${esc(words.unfold)}"><span class="m-rail__arrow">${icon('back', { size: 16 })}</span><span class="m-label m-rail__stripname">${esc(title)}</span><span class="m-rail__count m-figure">${view.total}</span></button>`;
}
