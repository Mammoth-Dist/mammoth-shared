// The menu a table's column header opens (Jared, Dec 8: a spreadsheet's, the same in every app). Each column that
// filters or sorts has a small icon beside its name; the icon opens this menu:
//
//   Sort A to Z / Z to A        (smallest to largest for figures); applied at once
//   a list of the column's values, each ticked, with a search over them and Select all      (a column of words)
//   Min and Max                                                                              (a column of figures)
//   Clear and Apply
//
// The icon is faint until the column is sorted or filtered, then navy (a funnel once filtered). Pressing the column's
// name still sorts it (up, down, the table's own order). One menu is open at a time; Escape or a click outside closes
// it, Enter applies. The menu is drawn in the page's body, so a table's scroll or overflow never clips it.
//
//   import { headCell, openColMenu } from '/kit/v1/colmenu.js';
//   headCell({ label: 'Open', key: 'open', sort: 'desc', on: false })      the header cell's inside, as HTML
//   headCell({ ..., end: true })                                            a column of figures: icon and arrow before the label, flush right
//   openColMenu(button, { label, kind: 'text' | 'number', values: [{ v, n }], sort, filter, onSort, onFilter })

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CARET = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 6.5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';
const FUNNEL = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 3h11l-4.2 5.2v4.3l-2.6 1.3V8.2z" fill="currentColor"/></svg>';
const LIST_MAX = 300;   // values listed at once; the search finds the rest

/**
 * The values whose text has every word of what was typed, in any order ("dream blue" finds "Blue Dream 1g"), as ecomm's
 * header filters search does. A blank value reads as "(blanks)". Nothing typed: all of them.
 */
export function matchValues(values, typed) {
  const words = String(typed ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return values;
  return values.filter((x) => { const hay = String(x.v || '(blanks)').toLowerCase(); return words.every((w) => hay.includes(w)); });
}

/** The icon button beside a column's name. */
export function colButton({ key = '', label = '', sort = null, on = false, attrs = '' } = {}) {
  const said = `Sort and filter ${label}${on ? ', filtered' : ''}${sort === 'asc' ? ', sorted A to Z' : sort === 'desc' ? ', sorted Z to A' : ''}`;
  return `<button type="button" class="m-colbtn${on || sort ? ' is-on' : ''}" data-colmenu="${esc(key)}" aria-haspopup="dialog" aria-label="${esc(said)}" title="Sort and filter"${attrs}>${on ? FUNNEL : CARET}</button>`;
}

/** A header cell's inside: the name (pressing it sorts), the arrow when sorted, and the menu's icon. */
export function headCell({ key, label, sort = null, on = false, sortable = true, menu = true, end = false } = {}) {
  const arrow = sort ? `<span class="m-colhead__arrow" aria-hidden="true">${sort === 'desc' ? '▼' : '▲'}</span>` : '';
  const lead = end ? arrow : '';   // a column of figures: the arrow goes before the label too
  const name = sortable ? `<button type="button" class="sortbtn" data-sort="${esc(key)}">${lead}${esc(label)}${end ? '' : arrow}</button>` : `<span>${esc(label)}</span>`;
  const icon = menu ? colButton({ key, label, sort, on }) : '';
  return `<div class="th m-colhead${end ? ' m-colhead--end' : ''}">${end ? icon + name : name + icon}</div>`;
}

let current = null;   // { el, anchor, close }

export function closeColMenu() {
  if (!current) return;
  const { el, anchor, cleanup } = current;
  current = null;
  cleanup();
  el.remove();
  anchor?.setAttribute('aria-expanded', 'false');
}

const CSS = `
.m-colmenu { position: fixed; z-index: 1000; width: 16.25rem; max-width: calc(100vw - 1rem); background: var(--m-card, #fff); color: var(--m-body, #222); border: 1px solid var(--m-line, #d9dbdf); box-shadow: 0 10px 28px rgba(0,0,0,.14); font: 400 .8125rem/1.3 var(--m-sans, 'Public Sans', sans-serif); text-transform: none; letter-spacing: 0; }
.m-colmenu button { font: inherit; }
.m-colmenu__sort { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: .625rem; width: 100%; padding: .5625rem .875rem; cursor: pointer; color: var(--m-ink, #000); }
.m-colmenu__sort:hover, .m-colmenu__sort:focus-visible { background: var(--m-sunken, #f3f4f6); }
.m-colmenu__sort[aria-pressed="true"] { color: var(--m-navy, #24337a); font-weight: 600; }
.m-colmenu__sort span { width: .875rem; text-align: center; color: var(--m-muted, #6b6f78); }
.m-colmenu__rule { border-top: 1px solid var(--m-line, #d9dbdf); }
.m-colmenu__body { padding: .625rem .875rem; display: flex; flex-direction: column; gap: .5rem; }
.m-colmenu__lab { font: 600 .625rem/1 var(--m-sans, sans-serif); letter-spacing: .05em; text-transform: uppercase; color: var(--m-muted, #6b6f78); }
.m-colmenu input[type="search"], .m-colmenu input[type="number"] { box-sizing: border-box; width: 100%; height: 1.875rem; padding: .25rem .5rem; border: 1px solid var(--m-line, #d9dbdf); border-radius: 0; background: var(--m-card, #fff); color: var(--m-ink, #000); font: 400 .8125rem var(--m-sans, sans-serif); }
.m-colmenu input:focus { outline: none; box-shadow: var(--m-focus, 0 0 0 2px #fff, 0 0 0 4px #24337a); }
.m-colmenu__list { max-height: 13.75rem; overflow: auto; border: 1px solid var(--m-line, #d9dbdf); }
.m-colmenu__opt { display: flex; align-items: center; gap: .5rem; padding: .3125rem .5rem; cursor: pointer; }
.m-colmenu__opt:hover { background: var(--m-sunken, #f3f4f6); }
.m-colmenu__opt b { flex: 1; font-weight: 400; color: var(--m-ink, #000); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.m-colmenu__opt i { font-style: normal; font: 400 .6875rem var(--m-mono, 'JetBrains Mono', monospace); color: var(--m-muted, #6b6f78); }
.m-colmenu__opt input { accent-color: var(--m-navy, #24337a); margin: 0; }
.m-colmenu__all { border-bottom: 1px solid var(--m-line, #d9dbdf); }
.m-colmenu__more { padding: .375rem .5rem; font-size: .75rem; color: var(--m-muted, #6b6f78); }
.m-colmenu__range { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
.m-colmenu__foot { display: flex; justify-content: space-between; gap: .5rem; padding: .625rem .875rem; border-top: 1px solid var(--m-line, #d9dbdf); }
.m-colmenu__btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; height: 1.875rem; padding: 0 .75rem; cursor: pointer; font: 600 .78125rem/1 var(--m-sans, 'Public Sans', sans-serif); color: var(--m-navy, #24337a); }
.m-colmenu__btn:hover { background: var(--m-sunken, #f3f4f6); }
.m-colmenu__btn--primary { background: var(--m-ink, #000); color: var(--m-page, #fff); }
.m-colmenu__btn--primary:hover { background: var(--m-navy, #24337a); }
.m-colmenu__btn:focus-visible { box-shadow: var(--m-focus, 0 0 0 2px #fff, 0 0 0 4px #24337a); }
/* the icon is 18 px; the button around it 24 (44 on a touch screen), its padding clear and outside the layout */
.m-colbtn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 3px; margin: -3px; background-clip: content-box; flex: none; cursor: pointer; color: var(--m-grey, #a3a7ae); }
.m-colbtn:hover, .m-colbtn[aria-expanded="true"] { color: var(--m-ink, #000); background-color: var(--m-line, #e6e7ea); }
@media (pointer: coarse) { .m-colbtn { width: 44px; height: 44px; padding: 13px; margin: -13px -10px; } }
.m-colbtn.is-on { color: var(--m-navy, #24337a); }
.m-colbtn:focus-visible { box-shadow: var(--m-focus, 0 0 0 2px #fff, 0 0 0 4px #24337a); }
.m-colhead { display: flex; align-items: center; gap: .25rem; white-space: nowrap; }
.m-colhead--end { justify-content: flex-end; }
.m-colhead--end .m-colhead__arrow { margin: 0 .25rem 0 0; }
.m-colhead__arrow { font-size: .5rem; margin-left: .25rem; color: var(--m-navy, #24337a); }
`;
function styles() {
  if (typeof document === 'undefined' || document.getElementById('m-colmenu-css')) return;
  document.head.appendChild(Object.assign(document.createElement('style'), { id: 'm-colmenu-css', textContent: CSS }));
}
styles();

/**
 * Open the menu under a column's icon.
 * @param {Element} anchor the icon button
 * @param {{ label: string, kind?: 'text'|'number', values?: {v: string, n: number}[], sort?: 'asc'|'desc'|null,
 *   filter?: any, sortable?: boolean, onSort?: (dir: 'asc'|'desc'|null) => void, onFilter?: (f: any) => void }} o
 */
export function openColMenu(anchor, o) {
  const again = current?.anchor === anchor;
  closeColMenu();
  if (again) return;
  styles();
  const kind = o.kind || 'text', values = o.values || [], f = o.filter && typeof o.filter === 'object' ? o.filter : null;
  const words = kind === 'number' ? ['Smallest to largest', 'Largest to smallest'] : ['Sort A to Z', 'Sort Z to A'];
  const kept = new Set(f && Array.isArray(f.keep) ? f.keep : values.map((x) => x.v));
  const el = document.createElement('div');
  el.className = 'm-colmenu';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `Sort and filter ${o.label}`);
  const sorts = o.sortable === false ? '' : `<button type="button" class="m-colmenu__sort" data-cm-sort="asc" aria-pressed="${o.sort === 'asc'}"><span>↑</span>${words[0]}</button>
<button type="button" class="m-colmenu__sort" data-cm-sort="desc" aria-pressed="${o.sort === 'desc'}"><span>↓</span>${words[1]}</button>
${o.sort ? '<button type="button" class="m-colmenu__sort" data-cm-sort=""><span>↺</span>The table\'s own order</button>' : ''}<div class="m-colmenu__rule"></div>`;
  const body = kind === 'number'
    ? `<div class="m-colmenu__lab">Show values between</div><div class="m-colmenu__range"><input type="number" step="any" data-cm-min placeholder="Min" aria-label="${esc(o.label)} at least" value="${esc(f?.min ?? '')}"><input type="number" step="any" data-cm-max placeholder="Max" aria-label="${esc(o.label)} at most" value="${esc(f?.max ?? '')}"></div>`
    : `<div class="m-colmenu__lab">Show</div><input type="search" data-cm-q placeholder="Search" aria-label="Search ${esc(o.label)}"><div class="m-colmenu__list m-scrollbar" data-cm-list></div>`;
  el.innerHTML = `${sorts}<div class="m-colmenu__body">${body}</div>
<div class="m-colmenu__foot"><button type="button" class="m-colmenu__btn" data-cm-clear>Clear</button><button type="button" class="m-colmenu__btn m-colmenu__btn--primary" data-cm-apply>Apply</button></div>`;
  document.body.appendChild(el);

  const list = el.querySelector('[data-cm-list]'), q = el.querySelector('[data-cm-q]');
  const shownValues = () => matchValues(values, q?.value);
  const drawList = () => {
    if (!list) return;
    const xs = shownValues(), some = xs.slice(0, LIST_MAX), allOn = xs.length > 0 && xs.every((x) => kept.has(x.v));
    list.innerHTML = `<label class="m-colmenu__opt m-colmenu__all"><input type="checkbox" data-cm-all${allOn ? ' checked' : ''}><b>${q?.value.trim() ? 'Select all shown' : 'Select all'}</b></label>`
      + some.map((x, i) => `<label class="m-colmenu__opt"><input type="checkbox" data-cm-v="${i}"${kept.has(x.v) ? ' checked' : ''}><b title="${esc(x.v || '(Blanks)')}">${x.v ? esc(x.v) : '<span style="color:var(--m-muted)">(Blanks)</span>'}</b><i>${x.n}</i></label>`).join('')
      + (xs.length > some.length ? `<div class="m-colmenu__more">${xs.length - some.length} more. Search to find them.</div>` : '')
      + (!xs.length ? '<div class="m-colmenu__more">Nothing matches.</div>' : '');
    list._shown = some;
  };
  drawList();

  const done = (fn) => { closeColMenu(); fn?.(); anchor.focus?.(); };
  const apply = () => {
    if (kind === 'number') {
      const min = el.querySelector('[data-cm-min]').value.trim(), max = el.querySelector('[data-cm-max]').value.trim();
      done(() => o.onFilter?.(min === '' && max === '' ? null : { min: min === '' ? null : Number(min), max: max === '' ? null : Number(max) }));
      return;
    }
    // searching narrows the list: Apply keeps only what is ticked among what's shown, as a spreadsheet does
    const t = (q?.value || '').trim();
    const pool = t ? shownValues() : values;
    const keep = pool.filter((x) => kept.has(x.v)).map((x) => x.v);
    done(() => o.onFilter?.(!t && keep.length === values.length ? null : { keep }));
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-cm-sort')) { const d = b.getAttribute('data-cm-sort') || null; done(() => o.onSort?.(d)); return; }
    if (b.hasAttribute('data-cm-clear')) { done(() => o.onFilter?.(null)); return; }
    if (b.hasAttribute('data-cm-apply')) apply();
  });
  el.addEventListener('change', (e) => {
    const c = e.target;
    if (c.hasAttribute('data-cm-all')) { for (const x of shownValues()) { if (c.checked) kept.add(x.v); else kept.delete(x.v); } drawList(); return; }
    if (c.hasAttribute('data-cm-v')) { const x = list._shown[Number(c.getAttribute('data-cm-v'))]; if (c.checked) kept.add(x.v); else kept.delete(x.v); const all = list.querySelector('[data-cm-all]'); if (all) all.checked = shownValues().every((y) => kept.has(y.v)); }
  });
  q?.addEventListener('input', drawList);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
    else if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); apply(); }
  });

  // under the icon, kept on screen
  const place = () => {
    const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 8), top = r.bottom + 4;
    if (top + h > window.innerHeight - 8 && r.top - h - 4 > 8) top = r.top - h - 4;
    el.style.left = `${Math.max(8, left)}px`; el.style.top = `${Math.max(8, top)}px`;
  };
  place();
  const outside = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closeColMenu(); };
  const moved = (e) => { if (!el.contains(e.target)) closeColMenu(); };
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
  window.addEventListener('scroll', moved, true);
  window.addEventListener('resize', closeColMenu);
  anchor.setAttribute('aria-expanded', 'true');
  current = { el, anchor, cleanup: () => { document.removeEventListener('mousedown', outside, true); window.removeEventListener('scroll', moved, true); window.removeEventListener('resize', closeColMenu); } };
  (q || el.querySelector('[data-cm-min]') || el.querySelector('button'))?.focus();
  return el;
}

