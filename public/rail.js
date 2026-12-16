// The kit's side rail (Jared, Dec 16; docs/rail.md): core's store list as a kit piece. A list beside a page, with
// search, groups with counts, the open row marked, the keyboard, and a fold that is remembered. survey uses it first for a
// rep's stores. The app draws the shell and gives it data:
//
//   <div class="m-railed">
//     <div class="m-railed__main"> ...the open row's page; on a phone it has a [data-rail-back] button ... </div>
//     <aside class="m-rail"></aside>
//   </div>
//
//   import { railMount } from '/kit/v1/rail.js';
//   const rail = railMount(document.querySelector('.m-rail'), {
//     app: 'survey', title: 'stores', noun: ['store', 'stores'],
//     items: [{ id: '123', name: 'Green Leaf', detail: 'Ventura, 3 of 8 answered', tag: 'C4', done: false, group: 'C4' }],
//     current: '123', onOpen: (item) => go(item.id),
//   });
//   rail.set({ items, current });   // after the data changed: keeps the search, the scroll and the focus
//
// The keyboard: Up and Down move between the search and the rows, Home, End, PageUp and PageDown on a row, Enter opens,
// "/" goes to the search from anywhere, Escape clears the search. Folding remembers itself in localStorage, per app.
// Up to 720 px (a phone) the rail is the list page; picking a row opens its page (data-page on .m-railed), and a
// [data-rail-back] button, or Escape, returns to the list. Everything about the look is kit.css (.m-rail...).
import { WORDS, railItem, railView, railStep, tabStop, countText, listHtml, railHtml, readFolded, saveFolded } from './src/rail.js';
import { mDur, mJustAdded } from './motion.js';

export { railMatch, railFilter, railGroups, railView, railStep, WORDS } from './src/rail.js';

const PHONE = 720;   // the kit's small-screen line
const phone = () => typeof matchMedia === 'function' && matchMedia(`(max-width: ${PHONE}px)`).matches;
const memory = new Map();   // the search and the scroll, kept when an app redraws its whole page (innerHTML) and mounts again
const live = new Set();     // mounted rails, for the one listener on the document
let flag = null;            // a page that was just opened or closed on a phone: { key, kind: 'in' | 'back', at }
let wired = false, uids = 0;

const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const shown = (r) => r.el.getClientRects().length > 0;

// "/" reaches the search of the first rail on the screen, and Escape on a phone's row page goes back to the list
function onDocKey(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  for (const r of [...live]) {
    if (!r.el.isConnected) { live.delete(r); continue; }
    if (e.key === '/' && !typing(e.target) && shown(r)) { e.preventDefault(); r.focus(); return; }
    if (e.key === 'Escape' && r.onPage() && phone() && !typing(e.target) && !document.querySelector('dialog[open]')) { e.preventDefault(); r.back(); return; }
  }
}

/**
 * Fills host (an <aside class="m-rail">) with the rail and wires it. Options:
 *   app (required)   the app's name, for the remembered folded state       id    a second rail in the same app
 *   title, noun      'stores', ['store', 'stores']                              words: { fold, unfold, none, clear, done, of, search }
 *   items            [{ id, name, detail, detailHtml, tag, done, group, keys }] in the order to show (src/rail.js says what each is)
 *   current          the open row's id                                       groupOrder: ['C4', 'C3']   groupMeta: (group, items) => '3 open'
 *   onOpen(item, { via })  a row was picked (via 'click' or 'key', the item as given)    onBack()  the phone's page was closed
 *   onFold(folded)   folded: true | false (the first visit's choice; what a person did last wins)   remember: false  start as `folded` every visit   search: false  no search box
 *   page             on a phone, whether the row's page shows (true) or the list (false); the app says it when it draws
 *   query            starts with these words in the search (otherwise what it was last)
 * Returns { set({ items, current, q }), fold(on), focus(), justAdded(id), page(open), back(), onPage(), destroy(), el, folded, query }.
 */
export function railMount(host, opts = {}) {
  if (!host) return null;
  host._mRail?.destroy();
  if (!wired) { document.addEventListener('keydown', onDocKey); wired = true; }
  const o = opts, words = { ...WORDS, ...o.words, noun: o.words?.noun || o.noun || WORDS.noun };
  const title = o.title ?? words.title;
  const key = `${o.app}:${o.id || ''}`, uid = `${o.app}${o.id || ''}${uids += 1}`;
  let store = null; try { store = localStorage; } catch { /* no storage: the fold just isn't remembered */ }
  const wrap = host.closest('.m-railed'), main = wrap?.querySelector(':scope > .m-railed__main');
  const st = { items: (o.items || []).map(railItem), current: o.current == null ? null : String(o.current), q: o.query != null ? String(o.query) : memory.get(key)?.q || '', active: null, folded: o.remember === false ? !!o.folded : readFolded(store, o.app, o.id, !!o.folded), view: null };

  host.classList.add('m-rail');
  host.setAttribute('aria-label', title);
  const view = () => railView(st.items, { q: st.q, order: o.groupOrder, meta: o.groupMeta });
  st.view = view();
  host.classList.toggle('m-rail--folded', st.folded);
  host.innerHTML = railHtml(st.view, { title, words, current: st.current, tab: tabStop(st.view.ids, st.active, st.current), q: st.q, folded: st.folded, search: o.search !== false, uid });
  const list = host.querySelector('[data-rail="list"]'), search = host.querySelector('[data-rail="search"]'), count = host.querySelector('[data-rail="count"]');
  const foldBtn = host.querySelector('[data-rail="fold"]'), strip = host.querySelector('[data-rail="unfold"]');
  const rowOf = (id) => [...list.querySelectorAll('.m-rail__row')].find((r) => r.dataset.id === id) || null;

  // the open row in view, inside the list's own scroll (a phone's list is the page, so the page scrolls there)
  function reveal(id) {
    const row = id && rowOf(id);
    if (!row) return;
    if (list.scrollHeight > list.clientHeight + 1) {
      const top = row.offsetTop, bottom = top + row.offsetHeight;
      if (top < list.scrollTop || bottom > list.scrollTop + list.clientHeight) list.scrollTop = Math.max(0, top - (list.clientHeight - row.offsetHeight) / 3);
    } else if (phone() && shown(api) && !wrap?.hasAttribute('data-page')) row.scrollIntoView({ block: 'center' });
  }
  function draw() {
    const had = host.contains(document.activeElement) ? document.activeElement.closest?.('.m-rail__row')?.dataset.id : null;
    st.view = view();
    const ids = st.view.ids;
    if (!ids.includes(st.active)) st.active = null;
    list.innerHTML = listHtml(st.view, { current: st.current, tab: tabStop(ids, st.active, st.current), words, q: st.q, uid });
    count.textContent = countText(st.view.shown, st.view.total, words.of);
    if (had) rowOf(had)?.focus({ preventScroll: true });
  }
  const remember = () => memory.set(key, { ...memory.get(key), q: st.q });

  /* ---- opening, folding, the phone's page ---- */
  function open(id, via) {
    const it = st.items.find((x) => x.id === id);
    if (!it) return;
    st.current = id;
    for (const r of list.querySelectorAll('.m-rail__row')) { if (r.dataset.id === id) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current'); }
    if (phone() && wrap) {
      wrap.setAttribute('data-page', '');
      const at = Date.now();
      flag = { key, kind: 'in', at };
      // an app that doesn't redraw gets the slide here; one that redraws mounts again and finds the flag
      requestAnimationFrame(() => { if (flag?.at === at && main?.isConnected) { flag = null; slide(main, 'm-detail--in'); } });
    }
    o.onOpen?.(it.raw, { via });
  }
  function setFold(on) {
    on = on === undefined ? !st.folded : !!on;
    if (on === st.folded) return;
    st.folded = on;
    host.classList.toggle('m-rail--folded', on);
    foldBtn?.setAttribute('aria-expanded', String(!on)); strip.setAttribute('aria-expanded', String(!on));
    if (o.remember !== false) saveFolded(store, o.app, o.id, on);
    // focus moves to the other end of the fold once it is showing, so the keyboard doesn't land in what just went away
    requestAnimationFrame(() => (on ? strip : foldBtn)?.focus({ preventScroll: true }));
    o.onFold?.(on);
  }
  function setPage(openIt) { if (wrap) wrap.toggleAttribute('data-page', !!openIt); }
  function back() {
    if (!wrap?.hasAttribute('data-page')) return;
    setPage(false);
    const at = Date.now();
    flag = { key, kind: 'back', at };
    // an app that doesn't redraw gets the slide here; one that redraws mounts again and finds the flag
    requestAnimationFrame(() => {
      if (flag?.at === at && host.isConnected) { flag = null; slide(host, 'm-detail--back'); }
      rowOf(st.current)?.focus({ preventScroll: true });
    });
    o.onBack?.();
  }
  function slide(el, cls) {
    if (!el || !mDur()) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), mDur() + 80);
  }

  /* ---- events ---- */
  const onClick = (e) => {
    const t = e.target.closest?.('[data-rail], .m-rail__row'); if (!t) return;
    const act = t.dataset.rail;
    if (act === 'fold') setFold(true);
    else if (act === 'unfold') setFold(false);
    else if (act === 'clear') { st.q = ''; if (search) search.value = ''; remember(); draw(); search?.focus(); }
    else if (t.classList.contains('m-rail__row')) open(t.dataset.id, 'click');
  };
  const onInput = (e) => { if (e.target !== search) return; st.q = search.value; remember(); draw(); };
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const row = e.target.closest?.('.m-rail__row');
    const at = e.target === search ? 'search' : row ? row.dataset.id : null;
    if (!at) return;
    const r = railStep({ ids: st.view.ids, at, key: e.key, current: st.current, q: st.q });
    if (!Object.keys(r).length) return;
    e.preventDefault();
    if (r.clear) { st.q = ''; if (search) search.value = ''; remember(); draw(); }
    if (r.focus === 'search') search?.focus();
    else if (r.focus) { const el = rowOf(r.focus); if (el) { st.active = r.focus; for (const x of list.querySelectorAll('.m-rail__row')) x.tabIndex = x === el ? 0 : -1; el.focus(); } }
    if (r.open) open(r.open, 'key');
  };
  const onFocusIn = (e) => {
    const row = e.target.closest?.('.m-rail__row');
    if (!row) return;
    st.active = row.dataset.id;
    for (const x of list.querySelectorAll('.m-rail__row')) x.tabIndex = x === row ? 0 : -1;
  };
  const onScroll = () => { memory.set(key, { ...memory.get(key), q: st.q, top: list.scrollTop }); };
  const onWrapClick = (e) => { if (e.target.closest?.('[data-rail-back]')) back(); };
  host.addEventListener('click', onClick);
  host.addEventListener('input', onInput);
  host.addEventListener('keydown', onKey);
  host.addEventListener('focusin', onFocusIn);
  list.addEventListener('scroll', onScroll, { passive: true });
  wrap?.addEventListener('click', onWrapClick);

  /* ---- first draw: the page the app says shows, the slide it was just given, the list where it was ---- */
  if (o.page != null) setPage(o.page);
  const was = memory.get(key);
  if (was?.top) list.scrollTop = was.top;
  if (flag && flag.key === key && Date.now() - flag.at < 1500) {
    if (flag.kind === 'in' && wrap?.hasAttribute('data-page')) slide(main, 'm-detail--in');
    else if (flag.kind === 'back' && !wrap?.hasAttribute('data-page')) { slide(host, 'm-detail--back'); requestAnimationFrame(() => rowOf(st.current)?.focus({ preventScroll: true })); }
    flag = null;
  }

  const api = {
    el: host,
    get folded() { return st.folded; },
    get query() { return st.q; },
    /** Draws again for new data: items, current, q. The search, the scroll and the focus stay. */
    set(patch = {}) {
      if (patch.items) st.items = patch.items.map(railItem);
      if (patch.current !== undefined) st.current = patch.current == null ? null : String(patch.current);
      if (patch.q !== undefined) { st.q = String(patch.q); if (search) search.value = st.q; remember(); }
      draw();
      if (patch.current !== undefined) reveal(st.current);
    },
    fold: setFold,
    /** The search box, unfolding the rail first if it is folded. */
    focus() { if (st.folded) setFold(false); requestAnimationFrame(() => search?.focus({ preventScroll: true })); },
    /** Lights a row that was just saved or finished (the kit's m-just-added), where it sits. */
    justAdded(id) { const row = rowOf(String(id)); if (row) mJustAdded(row, { scroll: false }); },
    page(openIt) { setPage(openIt); },
    onPage() { return !!wrap?.hasAttribute('data-page'); },
    back,
    destroy() {
      live.delete(api);
      host.removeEventListener('click', onClick); host.removeEventListener('input', onInput); host.removeEventListener('keydown', onKey); host.removeEventListener('focusin', onFocusIn);
      list.removeEventListener('scroll', onScroll); wrap?.removeEventListener('click', onWrapClick);
      if (host._mRail === api) host._mRail = null;
    },
  };
  host._mRail = api;
  live.add(api);
  reveal(st.current);
  return api;
}

if (typeof window !== 'undefined') window.mammothRail = { railMount };
