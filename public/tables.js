// Every app's tables sort and filter by their column headers, the same way (Jared, Dec 2026: filters and sorts go in
// the headers, not in buttons beside the table). One script, loaded with the header (/kit/v1/tables.js), for the table
// every app draws from the design system: .tbl > .tr.th > .c, then .tr rows with the same cells.
//
// A header with words in it sorts: once up, twice down, a third time back to the table's own order. Its funnel opens
// a filter under it (the rows whose cell contains what is typed, the column's values offered as you type). A filtered
// table says how many rows match. Rows are put in order with CSS (order) and hidden with an attribute, never moved or
// removed, so the app that drew them (React or its own code) goes on owning them; when the app draws a table again its
// sort and filter are put back.
//
// Left alone: a table whose header already has its own controls (ecomm's, spiff's team table), one with fewer than
// two rows, one that draws only part of its rows ("show 20 more"), one whose rows are not all the header's shape (a
// tree of brands, lines and SKUs), and any table or header cell marked data-plain. window.mammothTables may add
// { skip: 'selectors', band: 'selectors of section rows, hidden while sorted', follow: 'rows that travel with the
// row above' }.
import { sortValue, compareValues, matches, distinctValues, nextSort } from './src/table.js';

const CSS = `
.tbl[data-mt-on] { display: flex; flex-direction: column; }
.tbl[data-mt-on] > [data-mt-out] { display: none !important; }
.tbl > .tr.th > .c[data-mt] { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; cursor: pointer; user-select: none; }
.tbl > .tr.th > .c.n[data-mt] { justify-content: flex-end; }
/* a column of figures keeps its label flush right, over the figures: its arrow and funnel sit before the label */
.tbl > .tr.th > .c.n[data-mt] > .mt-arrow, .tbl > .tr.th > .c.n[data-mt] > .mt-funnel { order: -1; }
.tbl > .tr.th > .c[data-mt]:hover, .tbl > .tr.th > .c[data-mt][data-mt-dir] { color: var(--m-ink, #000); }
.mt-arrow { font-size: 8px; display: none; }
.c[data-mt][data-mt-dir] > .mt-arrow { display: inline; }
.mt-funnel { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 16px; cursor: pointer; color: var(--m-grey, #9a9da4); opacity: 0; transition: opacity .12s; }
.tr.th:hover .mt-funnel, .mt-funnel[aria-expanded="true"], .mt-funnel:focus-visible { opacity: 1; }
.mt-funnel:hover, .mt-funnel[aria-expanded="true"] { color: var(--m-navy, #24337a); }
.mt-in { flex: 1 0 100%; width: 100%; min-width: 64px; box-sizing: border-box; padding: 3px 6px; border: 1px solid var(--m-line, #d9dbdf); background: var(--m-card, #fff); color: var(--m-ink, #000); font: 400 12px/1.3 var(--m-sans, 'Public Sans', sans-serif); letter-spacing: 0; text-transform: none; cursor: text; }
.mt-in:focus { outline: none; box-shadow: var(--m-focus, 0 0 0 2px #fff, 0 0 0 4px #24337a); }
.mt-count { flex: 1 0 100%; font-size: 10px; letter-spacing: .08em; color: var(--m-navy, #24337a); }
.c.n > .mt-count { text-align: right; }
@media (hover: none) { .mt-funnel { opacity: 1; } }
`;
const FUNNEL = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 3.5h11l-4.2 5v4l-2.6 1.2V8.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const OWN = 'button, input, select, textarea, a[href], [role="switch"], .thc';
const MORE = /\b(show|see|load) (all|\d[\d,]*) ?(more|of)?\b|\bmore of\b/i;

const cfg = () => (typeof window !== 'undefined' && window.mammothTables) || {};
const cellsOf = (row) => [...row.children].filter((c) => c.classList.contains('c'));
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// a cell's words; a field's value where the cell is one
function cellText(cell) {
  if (!cell) return '';
  const sw = cell.querySelector('[role="switch"], input[type="checkbox"]');
  if (sw && !squash(cell.textContent)) return (sw.getAttribute('aria-checked') ?? String(sw.checked)) === 'true' ? 'on' : 'off';
  const f = cell.querySelector('select, input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])');
  if (f) return squash(f.tagName === 'SELECT' ? f.selectedOptions?.[0]?.textContent : f.value);
  return squash(cell.textContent);
}
// what a cell sorts by: its own data-sort, else its main figure without the small second line under it (.sub)
function sortText(cell) {
  if (!cell) return '';
  if (cell.hasAttribute('data-sort')) return cell.getAttribute('data-sort');
  if (!cell.querySelector('.sub')) return cellText(cell);
  const main = (n) => [...n.childNodes].map((k) => (k.nodeType === 3 ? k.textContent : k.nodeType === 1 && !k.classList.contains('sub') ? main(k) : '')).join(' ');
  return squash(main(cell)) || cellText(cell);
}
// a header cell's own words, without what this script put in it
const labelOf = (cell) => squash([...cell.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains('mt'))).map((n) => n.textContent).join(''));

const states = new Map();   // table key -> { sort, filters: { col: text }, open: Set<col> }
const stateOf = (key) => { let s = states.get(key); if (!s) states.set(key, (s = { sort: null, filters: {}, open: new Set() })); return s; };
const filtering = (s) => Object.values(s.filters).some((v) => String(v).trim());
const tooled = (s) => !!s.sort || filtering(s);

// The table as this script reads it, or null where it is left alone.
function read(tbl) {
  const c = cfg();
  if (tbl.hasAttribute('data-plain') || (c.skip && tbl.matches(c.skip))) return null;
  const head = [...tbl.children].find((el) => el.classList.contains('tr') && el.classList.contains('th'));
  if (!head) return null;
  const heads = cellsOf(head);
  // a header that sorts already (ecomm's, spiff's team table) is the app's own
  if (heads.some((h) => h.classList.contains('thc') || (h.hasAttribute('aria-sort') && !h.hasAttribute('data-mt')) || h.querySelector('[data-act*="sort"], .sorter, .sorthead'))) return null;
  const band = c.band || '.tr--band', follow = c.follow || '.tr--sub, .tr--edit';
  const groups = [], bands = [], others = [];
  for (const el of tbl.children) {
    if (el === head) continue;
    if (!el.classList.contains('tr')) {
      // a "show 20 more" foot means the table draws only part of its rows; anything else under a row (the stores an
      // open row lists) travels with that row, and what sits above the first row stays there
      if (el === tbl.lastElementChild && MORE.test(el.textContent || '')) return null;
      if (groups.length) groups[groups.length - 1].rows.push(el); else others.push(el);
      continue;
    }
    if (el.classList.contains('th')) return null;                        // a second header row: sections of its own
    if (el.matches(band)) { bands.push(el); continue; }
    if (el.matches(follow)) { if (!groups.length) return null; groups[groups.length - 1].rows.push(el); continue; }
    if (cellsOf(el).length !== heads.length) return null;                // not every row is the header's shape
    if (MORE.test(el.textContent || '') && el.querySelector('button') && cellsOf(el).every((x, i) => i === 0 || !squash(x.textContent))) return null;
    groups.push({ lead: el, rows: [el] });
  }
  if (groups.length < 2) return null;
  // the same foot, drawn just under the table instead of in it
  const foot = tbl.nextElementSibling;
  if (foot && !foot.classList.contains('tbl') && (foot.textContent || '').length < 80 && MORE.test(foot.textContent || '')) return null;
  return { head, heads, groups, bands, others };
}

function keyOf(tbl, heads) {
  const sig = `${tbl.className.replace(/\s+/g, ' ').trim()}|${heads.map(labelOf).join('|')}`;
  const same = [...document.querySelectorAll('.tbl')].filter((t) => t.dataset.mtSig === sig);
  tbl.dataset.mtSig = sig;
  const at = same.indexOf(tbl);
  return `${sig}#${at < 0 ? same.length : at}`;
}

// a header cell with words in it and nothing of the app's own to press (a select-all box, an info button)
const usable = (h) => !!labelOf(h) && !h.hasAttribute('data-plain') && ![...h.querySelectorAll(OWN)].some((x) => !x.classList.contains('mt'));
let serial = 0;
function dress(tbl, t, s) {
  const first = t.heads.findIndex(usable);
  t.heads.forEach((h, i) => {
    const label = labelOf(h);
    if (!usable(h)) return;
    const dir = s.sort?.col === i ? s.sort.dir : null;
    const q = s.filters[i] ?? '', open = s.open.has(i) || !!q;
    if (!h.hasAttribute('data-mt')) { h.setAttribute('data-mt', ''); h.tabIndex = 0; }
    h.dataset.mtCol = String(i);
    if (dir) h.dataset.mtDir = dir; else delete h.dataset.mtDir;
    h.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none');
    h.title = dir === 'asc' ? `${label}: A to Z, low to high. Again for the other way.` : dir === 'desc' ? `${label}: Z to A, high to low. Again for the table's own order.` : `Sort by ${label}`;
    let arrow = h.querySelector(':scope > .mt-arrow');
    if (!arrow) { arrow = Object.assign(document.createElement('span'), { className: 'mt mt-arrow' }); arrow.setAttribute('aria-hidden', 'true'); h.appendChild(arrow); }
    const mark = dir === 'desc' ? '▼' : '▲';
    if (arrow.textContent !== mark) arrow.textContent = mark;
    let funnel = h.querySelector(':scope > .mt-funnel');
    if (!funnel) { funnel = Object.assign(document.createElement('button'), { type: 'button', className: 'mt mt-funnel', innerHTML: FUNNEL }); h.appendChild(funnel); }
    funnel.setAttribute('aria-label', open ? `Stop filtering by ${label}` : `Filter by ${label}`);
    funnel.setAttribute('aria-expanded', String(open));
    let input = h.querySelector(':scope > .mt-in'), list = h.querySelector(':scope > datalist.mt');
    if (open && !input) {
      const id = `mt-values-${serial += 1}`;
      input = Object.assign(document.createElement('input'), { className: 'mt mt-in', placeholder: 'contains', value: q });
      input.setAttribute('aria-label', `${label} contains`);
      input.setAttribute('list', id);
      list = Object.assign(document.createElement('datalist'), { className: 'mt', id });
      list.innerHTML = distinctValues(t.groups.map((g) => sortText(cellsOf(g.lead)[i]))).map((v) => `<option value="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"></option>`).join('');
      h.append(input, list);
    } else if (!open && input) { input.remove(); list?.remove(); }
    else if (input && input.value !== q && document.activeElement !== input) input.value = q;
    let count = h.querySelector(':scope > .mt-count');
    const said = i === first && filtering(s) ? `${t.shown.toLocaleString('en-US')} of ${t.groups.length.toLocaleString('en-US')}` : '';
    if (said && !count) { count = Object.assign(document.createElement('span'), { className: 'mt mt-count' }); h.appendChild(count); }
    if (count && !said) count.remove(); else if (count && count.textContent !== said) count.textContent = said;
  });
}

function strip(tbl) {
  if (!tbl.hasAttribute('data-mt-key')) return;
  tbl.removeAttribute('data-mt-key'); tbl.removeAttribute('data-mt-on');
  for (const el of tbl.querySelectorAll(':scope > .tr.th > .c > .mt')) el.remove();
  for (const h of tbl.querySelectorAll(':scope > .tr.th > .c[data-mt]')) { for (const a of ['data-mt', 'data-mt-col', 'data-mt-dir', 'aria-sort', 'title', 'tabindex']) h.removeAttribute(a); }
  for (const el of tbl.children) { el.style.removeProperty('order'); el.removeAttribute('data-mt-out'); }
}

function arrangeRows(tbl, t, s) {
  const on = tooled(s);
  if (on !== tbl.hasAttribute('data-mt-on')) tbl.toggleAttribute('data-mt-on', on);
  const put = (el, order, out) => {
    if (el.style.order !== order) { if (order) el.style.order = order; else el.style.removeProperty('order'); }
    if (out !== el.hasAttribute('data-mt-out')) el.toggleAttribute('data-mt-out', out);
  };
  if (!on) { for (const el of tbl.children) put(el, '', false); t.shown = t.groups.length; return; }
  const fs = Object.entries(s.filters).filter(([, q]) => String(q).trim()).map(([c, q]) => [Number(c), q]);
  let list = t.groups.map((g, i) => ({ g, i, cells: cellsOf(g.lead) })).map((x) => ({ ...x, keep: fs.every(([c, q]) => matches(cellText(x.cells[c]), q)) }));
  if (s.sort) {
    const { col, dir } = s.sort;
    list = list.map((x) => ({ ...x, k: sortValue(sortText(x.cells[col])) })).sort((a, b) => compareValues(a.k, b.k, dir) || a.i - b.i);
  }
  put(t.head, '-1', false);
  t.shown = 0;
  list.forEach((x, n) => { for (const r of x.g.rows) put(r, String(n), !x.keep); if (x.keep) t.shown += 1; });
  for (const b of t.bands) put(b, String(list.length), true);            // section rows mean nothing once sorted
  for (const o of t.others) put(o, '-1', false);                        // above the first row, where the app put it
}

function tend(tbl) {
  const t = read(tbl);
  if (!t) { strip(tbl); return; }
  const key = tbl.dataset.mtKey || (tbl.dataset.mtKey = keyOf(tbl, t.heads));
  const s = stateOf(key);
  arrangeRows(tbl, t, s);
  dress(tbl, t, s);
}

export function tendAll(root = document) { for (const tbl of root.querySelectorAll('.tbl')) { try { tend(tbl); } catch (e) { console.error('tables:', e); } } }

function act(tbl, change) {
  const key = tbl.dataset.mtKey;
  if (!key) return;
  change(stateOf(key));
  tend(tbl);
}

export function start() {
  if (typeof document === 'undefined' || document.documentElement.dataset.mtTables) return;
  document.documentElement.dataset.mtTables = '1';
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  const colOf = (el) => { const h = el.closest('.c[data-mt]'); return h ? { h, col: Number(h.dataset.mtCol), tbl: h.closest('.tbl') } : null; };
  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const x = target && colOf(target);
    if (!x || !x.tbl) return;
    if (target.closest('.mt-in')) return;
    if (target.closest('.mt-funnel')) {
      e.preventDefault(); e.stopPropagation();
      act(x.tbl, (s) => { if (s.open.has(x.col) || s.filters[x.col]) { s.open.delete(x.col); delete s.filters[x.col]; } else s.open.add(x.col); });
      x.h.querySelector(':scope > .mt-in')?.focus();
      return;
    }
    act(x.tbl, (s) => { s.sort = nextSort(s.sort, x.col); });
  });
  document.addEventListener('keydown', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target.classList.contains('mt-in') && e.key === 'Escape') { const x = colOf(target); if (x?.tbl) { act(x.tbl, (s) => { s.open.delete(x.col); delete s.filters[x.col]; }); x.h.focus(); } return; }
    if (target.matches('.c[data-mt]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const x = colOf(target); if (x?.tbl) act(x.tbl, (s) => { s.sort = nextSort(s.sort, x.col); }); }
  });
  document.addEventListener('input', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target?.classList.contains('mt-in')) return;
    const x = colOf(target);
    if (x?.tbl) act(x.tbl, (s) => { s.filters[x.col] = target.value; });
  });
  // tables the app draws, or draws again: looked over a moment after the page stops changing
  let timer = 0;
  const soon = () => { if (!timer) timer = setTimeout(() => { timer = 0; tendAll(); }, 120); };
  const ours = (n) => n.nodeType === 1 && n.classList.contains('mt');
  new MutationObserver((ms) => { if (ms.some((m) => !(m.target instanceof Element && m.target.closest('.mt')) && [...m.addedNodes, ...m.removedNodes].some((n) => !ours(n)))) soon(); })
    .observe(document.body, { childList: true, subtree: true });
  tendAll();
}

if (typeof document !== 'undefined') { if (document.body) start(); else document.addEventListener('DOMContentLoaded', start); }
