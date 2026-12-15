// The tour every app shares (/kit/v1/tour.js). One thing at a time: the page dimmed except for what is being shown,
// and a black card beside it (the kit's .m-tip, larger) saying what it is for. Back and Next move it on, as do the
// arrow keys; Escape or Skip tour closes it. Focus moves into the card and stays there, and goes back to where it was
// when the tour ends. Each step is announced. With reduced motion nothing glides or fades.
//
// The steps are data, kept in each app:
//   { at: '.goalcard' | ['#a', '#b'] | () => element,   what it points at: the first one on the screen; none, a card alone
//     title: 'your goal', body: 'Sales this month against your goal.',
//     before: async () => {},   run first, to switch screens or open something; the step waits for its target
//     leave: () => {},          run as the tour moves off this step or ends (to close what before opened)
//     optional: true,           skipped when its target isn't on the screen (otherwise the card shows alone)
//     when: (ctx) => boolean,   shown only when true (ctx is startTour's ctx)
//     next: 'Show me around' }  its Next button's word
// 'host >>> inner' reaches into a shadow root: 'mammoth-header >>> [data-act="account"]' is the account button.
//
//   import { startTour, autoTour } from 'https://umbrella.woolyai.org/kit/v1/tour.js';
//   header.addEventListener('mammoth:tour', () => startTour({ app: 'spiff', id: 'rep-1', steps }));
//   autoTour({ app: 'spiff', id: 'rep-1', steps });   // once per person, app and tour, then never on its own again
// The same four are on window.mammothTour, for a page that loads this with a script tag.
//
// Seen is kept per person (their email, from the header), app and tour in localStorage, finished or skipped alike.
// An app that keeps it on its server passes seen: true or false to autoTour and saves it in onEnd.
// words: { next, back, done, skip, of, closed, label } for an app that translates its tour.

const CSS = `
.m-tour { position: fixed; inset: 0; z-index: 2000; }
.m-tour__veil { position: fixed; inset: 0; background: transparent; }
.m-tour--alone .m-tour__veil { background: rgba(0, 0, 0, .5); }
:root[data-theme="dark"] .m-tour--alone .m-tour__veil { background: rgba(0, 0, 0, .72); }
.m-tour__hole { position: fixed; pointer-events: none; box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .5); outline: 2px solid var(--m-blue, #6b7cd4); }
:root[data-theme="dark"] .m-tour__hole { box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .72); }
.m-tour--alone .m-tour__hole { display: none; }
.m-tour__card { position: fixed; left: 0; top: 0; box-sizing: border-box; width: min(340px, calc(100vw - 32px)); padding: 18px 16px 14px;
  background: #000; color: #fff; border: 1px solid #2a2c30; box-shadow: 0 10px 28px rgba(0, 0, 0, .35); font: 400 13px/1.5 var(--m-sans, 'Public Sans', Arial, sans-serif); text-align: left; }
.m-tour__card:focus { outline: none; }
:root[data-theme="dark"] .m-tour__card { border-color: #5b6170; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .m-tour__card { border-color: #5b6170; } }
.m-tour__card::before { content: ""; position: absolute; left: var(--arrow, 24px); margin-left: -6px; border: 6px solid transparent; display: none; }
.m-tour__card[data-side="below"]::before { display: block; bottom: 100%; border-bottom-color: #000; }
.m-tour__card[data-side="above"]::before { display: block; top: 100%; border-top-color: #000; }
.m-tour__bar { position: absolute; left: 0; right: 0; top: 0; height: 3px; background: #232529; }
.m-tour__bar i { display: block; height: 100%; width: 0; background: var(--m-blue, #6b7cd4); }
.m-tour__count { font: 600 10.5px/1 var(--m-sans, 'Public Sans', Arial, sans-serif); letter-spacing: .05em; text-transform: uppercase; color: #a8abb2; }
.m-tour__title { margin: 8px 0 6px; padding: 0; font: 600 17px/1.2 var(--m-display, Poppins, 'Public Sans', Arial, sans-serif); letter-spacing: -.01em; color: #fff; text-transform: none; }
.m-tour__body { margin: 0; padding: 0; color: #e2e3e6; font: inherit; }
.m-tour__foot { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
.m-tour__skip { all: unset; box-sizing: border-box; margin-right: auto; padding: 6px 0; cursor: pointer; color: #a8abb2; font: 500 12px/1 var(--m-sans, 'Public Sans', Arial, sans-serif); }
.m-tour__skip:hover { color: #fff; text-decoration: underline; }
.m-tour__btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; height: 28px; padding: 0 10px; cursor: pointer;
  font: 600 12px/1 var(--m-sans, 'Public Sans', Arial, sans-serif); border: 1px solid #5b6170; background: transparent; color: #fff; }
.m-tour__btn--primary { background: #fff; color: #000; border-color: #fff; }
.m-tour__btn[hidden] { display: none; }
.m-tour__btn:focus-visible, .m-tour__skip:focus-visible { outline: 2px solid var(--m-blue, #6b7cd4); outline-offset: 2px; }
.m-tour__live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.m-tour--glide .m-tour__hole, .m-tour--glide .m-tour__card { transition: left .3s ease, top .3s ease, width .3s ease, height .3s ease; }
.m-tour--glide .m-tour__bar i { transition: width .3s ease; }
.m-tour__words { animation: m-tour-words .25s ease both; }
@keyframes m-tour-words { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@media (max-width: 640px) {
  .m-tour__card { left: 12px !important; right: 12px; top: auto !important; bottom: 12px; width: auto; }
  .m-tour__card::before { display: none !important; }
}
@media (prefers-reduced-motion: reduce) {
  .m-tour--glide .m-tour__hole, .m-tour--glide .m-tour__card, .m-tour--glide .m-tour__bar i { transition: none; }
  .m-tour__words { animation: none; }
}`;

const WORDS = { next: 'Next', back: 'Back', done: 'Done', skip: 'Skip tour', of: 'of', closed: 'Find the tour again in your menu.', label: 'Tour' };
const PAD = 6;      // the hole's room round what it shows
const GAP = 12;     // between the hole and the card
const EDGE = 16;    // the card keeps this far from the window's edges

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** where a person's seen mark for an app's tour is kept */
export function tourKey(app, id, who) {
  return `mammoth-tour:${app || 'app'}:${id || 'intro-1'}:${String(who || 'someone').trim().toLowerCase()}`;
}

/** the steps that apply: those without a when, and those whose when(ctx) is true */
export function tourSteps(steps, ctx = {}) {
  return (steps || []).filter((s) => s && (typeof s.when !== 'function' || s.when(ctx)));
}

/** 'host >>> inner >>> deeper': each part looked up inside the shadow root of the one before */
export function targetParts(sel) {
  return String(sel).split('>>>').map((x) => x.trim()).filter(Boolean);
}

/**
 * Where the card goes beside what it shows: under it, over it, to its right or its left, whichever fits first, and
 * failing all of them over the page's bottom right. Nothing shown: the middle of the window.
 * r: the target's box (left, top, right, bottom), or null. card: { w, h }. view: { w, h }.
 * Returns { x, y, side, arrow } (arrow: where on the card's edge its point sits, for above and below).
 */
export function placeCard(r, card, view) {
  const { w, h } = card, W = view.w, H = view.h;
  if (!r) return { x: Math.max(EDGE, (W - w) / 2), y: Math.max(EDGE, (H - h) / 2), side: 'alone', arrow: null };
  const top = r.top - PAD, bottom = r.bottom + PAD, left = r.left - PAD, right = r.right + PAD;
  const clampX = (x) => Math.max(EDGE, Math.min(x, W - w - EDGE));
  const clampY = (y) => Math.max(EDGE, Math.min(y, H - h - EDGE));
  const arrowAt = (x) => Math.max(14, Math.min((r.left + r.right) / 2 - x, w - 14));
  if (bottom + GAP + h <= H - EDGE) { const x = clampX(r.left); return { x, y: bottom + GAP, side: 'below', arrow: arrowAt(x) }; }
  if (top - GAP - h >= EDGE) { const x = clampX(r.left); return { x, y: top - GAP - h, side: 'above', arrow: arrowAt(x) }; }
  if (right + GAP + w <= W - EDGE) return { x: right + GAP, y: clampY(r.top), side: 'right', arrow: null };
  if (left - GAP - w >= EDGE) return { x: left - GAP - w, y: clampY(r.top), side: 'left', arrow: null };
  return { x: W - w - EDGE, y: H - h - EDGE, side: 'over', arrow: null };
}

/** something taller than half the window is shown by its top part, so the card fits under it (view.top: where the
 *  window's stuck header ends) */
export function clipTall(r, view) {
  if (!r || r.bottom - r.top <= view.h * 0.5) return r;
  const top = Math.max(r.top, view.top || 0), bottom = Math.min(r.bottom, top + view.h * 0.42);
  return { left: r.left, right: r.right, top, bottom, width: r.right - r.left, height: bottom - top };
}

/** the hole round a target, kept inside the window */
export function holeFor(r, view) {
  const x1 = Math.max(2, r.left - PAD), y1 = Math.max(2, r.top - PAD);
  const x2 = Math.min(view.w - 2, r.right + PAD), y2 = Math.min(view.h - 2, r.bottom + PAD);
  return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
}

/* ---------- in the page ---------- */
const inPage = typeof document !== 'undefined' && typeof window !== 'undefined';
const quiet = () => inPage && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const frames = (n) => new Promise((res) => { const f = (i) => (i ? requestAnimationFrame(() => f(i - 1)) : res()); f(n); });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

function seenStore() { try { return window.localStorage; } catch { return null; } }
/** who is signed in, as the header has it: their email, or '' until it knows */
function whoNow() {
  const me = inPage ? document.querySelector('mammoth-header')?.me : null;
  return me?.person?.email || me?.email || '';
}
async function whoSoon(ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const w = whoNow(); if (w) return w; await wait(150); }
  return whoNow();
}

export function tourSeen({ app, id = 'intro-1', who } = {}) {
  const s = seenStore();
  return !!s && !!s.getItem(tourKey(app, id, who || whoNow()));
}
export function forgetTour({ app, id = 'intro-1', who } = {}) {
  seenStore()?.removeItem(tourKey(app, id, who || whoNow()));
}
function markSeen(app, id, who, outcome) {
  try { seenStore()?.setItem(tourKey(app, id, who || whoNow()), JSON.stringify({ outcome, at: new Date().toISOString() })); } catch { /* kept for this visit only */ }
}

function visible(el) {
  if (!el || !el.isConnected || el.hidden) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 3 || r.height < 3) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}
function lookUp(sel) {
  let root = document, el = null;
  for (const part of targetParts(sel)) {
    if (!root) return null;
    try { el = root.querySelector(part); } catch { return null; }
    root = el?.shadowRoot || null;
  }
  return el;
}
/** the first of a step's targets on the screen */
export function findTarget(at) {
  if (!inPage || !at) return null;
  if (typeof at === 'function') { try { const el = at(); return visible(el) ? el : null; } catch { return null; } }
  for (const sel of [].concat(at)) { const el = lookUp(sel); if (visible(el)) return el; }
  return null;
}

// what a header that stays put covers at the top of the window (sticky or fixed, the app's or umbrella's): its bottom
function stuckTop(skip) {
  let safe = 0;
  const x = Math.round(window.innerWidth / 2), most = window.innerHeight * 0.45;
  for (let y = 1; y < most; y += 8) {
    const hit = document.elementsFromPoint(x, y).find((el) => !skip.contains(el));
    let stuck = null;
    for (let e = hit; e && e !== document.body && e !== document.documentElement; e = e.parentElement || e.getRootNode?.().host) {
      const p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky') { stuck = e; break; }
    }
    if (!stuck) { if (y > safe) break; continue; }
    safe = Math.max(safe, stuck.getBoundingClientRect().bottom);
  }
  return Math.min(safe, most);
}
// a target inside something fixed (a popup) scrolls inside it, not the window
function inFixed(el) {
  for (let e = el; e && e !== document.body; e = e.parentElement || e.getRootNode?.().host) if (getComputedStyle(e).position === 'fixed') return true;
  return false;
}

let open = null;   // the tour on the screen

function addCss() {
  if (document.getElementById('m-tour-css')) return;
  const st = document.createElement('style');
  st.id = 'm-tour-css';
  st.textContent = CSS;
  document.head.append(st);
}

/**
 * Opens a tour. { app, id, steps, who, words, from: 'menu' | 'auto', ctx, onEnd(outcome, step) }.
 * Resolves with 'finished' or 'skipped' when it closes.
 */
export function startTour(opts = {}) {
  if (!inPage) return Promise.resolve('skipped');
  if (open) open.end('skipped', true);
  const steps = tourSteps(opts.steps, opts.ctx);
  if (!steps.length) return Promise.resolve('skipped');
  addCss();
  const words = { ...WORDS, ...(opts.words || {}) };
  const uid = `m-tour-${Math.random().toString(36).slice(2, 8)}`;
  const back = document.activeElement;
  const root = document.createElement('div');
  root.className = 'm-tour m-tour--alone';
  root.dataset.app = opts.app || '';
  root.innerHTML = `<div class="m-tour__veil"></div><div class="m-tour__hole"></div>
<div class="m-tour__card" role="dialog" aria-modal="true" aria-roledescription="${esc(words.label)}" aria-labelledby="${uid}-t" aria-describedby="${uid}-b" tabindex="-1">
  <div class="m-tour__bar" aria-hidden="true"><i></i></div>
  <div class="m-tour__words"><div class="m-tour__count" id="${uid}-n"></div><h2 class="m-tour__title" id="${uid}-t"></h2><p class="m-tour__body" id="${uid}-b"></p></div>
  <div class="m-tour__foot"><button type="button" class="m-tour__skip" data-tour="skip">${esc(words.skip)}</button><button type="button" class="m-tour__btn" data-tour="back">${esc(words.back)}</button><button type="button" class="m-tour__btn m-tour__btn--primary" data-tour="next"></button></div>
</div><div class="m-tour__live" aria-live="polite"></div>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);
  const card = $('.m-tour__card'), hole = $('.m-tour__hole');

  let i = 0, target = null, busy = false, raf = 0, done = false, resolve, left = -1, safe = 0;
  const finished = new Promise((res) => { resolve = res; });
  const shown = () => steps[i];
  // the step shown is being left: what its before opened is closed
  const leave = async () => { if (left === i) return; left = i; const s = steps[i]; if (typeof s?.leave === 'function') { try { await s.leave(); } catch { /* the app's to mind */ } } };

  function place() {
    raf = 0;
    if (done) return;
    const s = shown();
    if (s.at && (!target || !target.isConnected)) target = findTarget(s.at);   // the app may have drawn it again
    const view = { w: window.innerWidth, h: window.innerHeight, top: safe };
    const r = target ? clipTall(target.getBoundingClientRect(), view) : null;
    root.classList.toggle('m-tour--alone', !r);
    if (r) { const hb = holeFor(r, view); Object.assign(hole.style, { left: `${hb.x}px`, top: `${hb.y}px`, width: `${hb.w}px`, height: `${hb.h}px` }); }
    const p = placeCard(r, { w: card.offsetWidth, h: card.offsetHeight }, view);
    card.style.left = `${p.x}px`; card.style.top = `${p.y}px`;
    card.dataset.side = p.side;
    if (p.arrow != null) card.style.setProperty('--arrow', `${p.arrow}px`);
  }
  const soon = () => { if (!raf) raf = requestAnimationFrame(place); };
  const tick = setInterval(soon, 400);   // an app that redraws its page (core, spiff) replaces what is shown

  async function show(n, dir = 1) {
    if (busy || done) return;
    busy = true;
    try {
      let k = n;
      if (k !== i || left !== -1) await leave();
      for (;;) {
        if (k < 0 || k >= steps.length) { if (k >= steps.length) end('finished'); return; }
        const s = steps[k];
        if (typeof s.before === 'function') { try { await s.before(); } catch { /* the step shows as it can */ } }
        target = null;
        if (s.at) {
          // a screen just switched draws after a frame or two; give it a moment
          const tries = typeof s.before === 'function' ? 12 : s.optional ? 2 : 4;
          for (let t = 0; t < tries && !target; t += 1) { await frames(t ? 6 : 2); target = findTarget(s.at); }
        }
        if (target || !s.at || !s.optional) break;
        if (typeof s.leave === 'function') { try { await s.leave(); } catch { /* skipped */ } }
        k += dir;
      }
      i = k; left = -1;
      const s = shown();
      const words$ = $('.m-tour__words');
      words$.classList.remove('m-tour__words'); void words$.offsetWidth; words$.classList.add('m-tour__words');
      $(`#${uid}-n`).textContent = `${i + 1} ${words.of} ${steps.length}`;
      $(`#${uid}-t`).textContent = s.title || '';
      $(`#${uid}-b`).textContent = s.body || '';
      $('[data-tour="back"]').hidden = i === 0;
      $('[data-tour="next"]').textContent = s.next || (i === steps.length - 1 ? words.done : words.next);
      $('.m-tour__bar i').style.width = `${((i + 1) / steps.length) * 100}%`;
      $('.m-tour__live').textContent = `${i + 1} ${words.of} ${steps.length}: ${s.title || ''}`;
      safe = 0;
      if (target) {
        // into view, clear of a header that stays put, with room for the card under it where it fits
        if (inFixed(target)) target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
        else {
          safe = stuckTop(root);
          const r = target.getBoundingClientRect(), H = window.innerHeight, room = H - safe, ch = card.offsetHeight;
          if (r.height > room * 0.6) { if (r.top < safe || r.top > safe + room * 0.3) window.scrollBy({ top: r.top - safe - 12, behavior: 'auto' }); }
          else if (r.top < safe + 8 || r.bottom > H - 24) window.scrollBy({ top: r.top - safe - Math.max(12, (room - r.height - ch - 24) / 2), behavior: 'auto' });
        }
        await frames(2);
      }
      place();
      if (!quiet()) requestAnimationFrame(() => root.classList.add('m-tour--glide'));
      card.focus({ preventScroll: true });
      try { opts.onStep?.(i, s); } catch { /* the app's to mind */ }
    } finally { busy = false; }
  }

  function end(outcome, quietly = false) {
    if (done) return;
    done = true;
    clearInterval(tick);
    if (raf) cancelAnimationFrame(raf);
    removeEventListener('resize', soon);
    removeEventListener('scroll', soon, true);
    root.remove();
    leave();
    if (open === api) open = null;
    markSeen(opts.app, opts.id || 'intro-1', opts.who, outcome);
    if (back && back.isConnected && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch { /* gone */ } }
    try { opts.onEnd?.(outcome, i); } catch { /* the app's to mind */ }
    if (!quietly && outcome === 'skipped' && opts.from === 'auto') {
      import('./header.js').then((m) => m.note?.(words.closed)).catch(() => undefined);
    }
    resolve(outcome);
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tour]');
    if (!b) return;
    if (b.dataset.tour === 'skip') end('skipped');
    else if (b.dataset.tour === 'back') show(i - 1, -1);
    else show(i + 1, 1);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); end('skipped'); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1, 1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); if (i > 0) show(i - 1, -1); return; }
    if (e.key === 'Enter' && e.target === card) { e.preventDefault(); show(i + 1, 1); return; }
    if (e.key === 'Tab') {
      // focus stays in the card
      const can = [...card.querySelectorAll('button')].filter((b) => !b.hidden);
      if (!can.length) return;
      const first = can[0], last = can[can.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === card)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  // the page under it takes no clicks, and focus can't wander off to it
  $('.m-tour__veil').addEventListener('mousedown', (e) => { e.preventDefault(); card.focus({ preventScroll: true }); });
  root.addEventListener('focusout', (e) => { if (!done && e.relatedTarget && !root.contains(e.relatedTarget)) card.focus({ preventScroll: true }); });
  addEventListener('resize', soon);
  addEventListener('scroll', soon, { capture: true, passive: true });

  const api = { end, next: () => show(i + 1, 1), back: () => show(i - 1, -1), get step() { return i; }, finished };
  open = api;
  show(0, 1);
  return finished;
}

/**
 * Opens the tour once: only for someone who hasn't finished or skipped it. Waits for the header to know who they are.
 * seen: true or false, from an app that keeps it on its server, stands in for the browser's own mark.
 */
export async function autoTour(opts = {}) {
  if (!inPage) return 'skipped';
  if (opts.seen === true) return 'seen';
  const who = opts.who || await whoSoon();
  if (opts.seen !== false && (!who || tourSeen({ app: opts.app, id: opts.id, who }))) return 'seen';
  if (open) return 'open';
  return startTour({ ...opts, who, from: 'auto' });
}

/** the tour on the screen, if any: { end, next, back, step, finished } */
export const tourOpen = () => open;

if (inPage) window.mammothTour = Object.freeze({ start: startTour, auto: autoTour, seen: tourSeen, forget: forgetTour, open: tourOpen });
