// The tour every app shares (/kit/v1/tour.js). One thing at a time: the page dimmed except for what is being shown,
// and a black card beside it (the kit's .m-tip, larger) saying what it is for. Back and Next move it on, as do the
// arrow keys; Escape or Skip tour closes it. Focus moves into the card and stays there, and goes back to where it was
// when the tour ends. Each step is announced. Nothing glides or fades (the kit's motion rule). On a phone the card
// docks full width to the bottom of the window, or the top when what it shows is low down.
//
// One tour per role per app (Jared, Dec 16), walking across that role's screens. The steps are data, kept in each app:
//   { at: '.goalcard' | ['#a', '#b'] | () => element,   what it points at: the first one on the screen; none, a card alone
//     title: 'your goal', body: 'Sales this month against your goal.',
//     route: 'goals',            where the step lives (any value). The kit calls opts.go(route) when it is not there; a
//                                string that begins / with no go is a page load, one that begins # sets the hash. A step
//                                with no route stays where the nearest earlier one put it, so Back and a resume go to
//                                the right screen with no code per step.
//     screen: 'Goals',           a short label for the count line ("GOALS - 4 OF 12")
//     group: 'header',           a block of steps with its own seen mark: shown once per person (headerSteps())
//     role: 'admin',             shown only to this role ('admin': an admin or an owner; a list works too)
//     before: async () => {},    run first, for what isn't navigation (open a dialog, pick an item); the step waits for its target
//     leave: () => {},           run as the tour moves off this step or ends (to close what before opened)
//     optional: true,            skipped when its target isn't on the screen (otherwise the card shows alone)
//     when: (ctx) => boolean,    shown only when true (ctx is startTour's ctx, on top of { app, me, role, owner, admin })
//     next: 'Show me around' }   its Next button's word
// 'host >>> inner' reaches into a shadow root: 'mammoth-header >>> [data-act="account"]' is the account button.
//
//   import { startTour, autoTour, headerSteps } from 'https://umbrella.woolyai.org/kit/v1/tour.js';
//   header.addEventListener('mammoth:tour', () => startTour({ ...tour, from: 'menu' }));
//   autoTour(tour);   // once per person, app and tour, then never on its own again. Call it on EVERY screen's boot.
// Options on startTour and autoTour: app, id, steps, who, words, from ('menu' | 'auto'), ctx, onStep, onEnd,
//   go(route), isAt(route)   the app's way to show a route, and how it knows it is there (else the last route it went to)
//   startAt                  the step to open on (after filtering); reached: the blocks already shown, for a run picked up after a page load
//   replaces: ['rep-1']      older ids; someone who has seen one does not get this one on their own
//   viewing                  true (or a function) while someone is viewed as: the tour runs, and nothing is saved
// The same are on window.mammothTour, for a page that loads this with a script tag.
//
// Where it has got to survives a page load (sessionStorage 'mammoth-tour-run'): the next page's autoTour, or
// resumeTour(tourFor) on a page that loads many tours, picks it up. A tour cannot cross apps: the state is per origin.
//
// Seen is kept per person in umbrella (/api/me's tours, saved with PUT /api/me/tours), so a new computer or phone does not
// show every tour again; the browser's own mark (localStorage, per email, app and tour) is kept as well and is what is
// read when umbrella doesn't answer. The first time a browser meets umbrella's tours, what it already marked is sent up.
// An app that keeps it on its own server passes seen: true or false to autoTour and saves it in onEnd.
// words: { next, back, done, skip, of, closed, label } for an app that translates its tour.

const CSS = `
.m-tour { position: fixed; inset: 0; z-index: 2000; }
.m-tour__veil { position: fixed; inset: 0; background: transparent; }
.m-tour--alone .m-tour__veil { background: rgba(0, 0, 0, .5); }
:root[data-theme="dark"] .m-tour--alone .m-tour__veil { background: rgba(0, 0, 0, .72); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .m-tour--alone .m-tour__veil { background: rgba(0, 0, 0, .72); } }
.m-tour__hole { position: fixed; pointer-events: none; box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .5); outline: 2px solid var(--m-blue); }
:root[data-theme="dark"] .m-tour__hole { box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .72); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .m-tour__hole { box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .72); } }
.m-tour--alone .m-tour__hole { display: none; }
.m-tour__card { position: fixed; left: 0; top: 0; box-sizing: border-box; width: min(21.25rem, calc(100vw - 2rem)); padding: 1.125rem 1rem .875rem;
  background: #000; color: #fff; border: 1px solid #2a2c30; box-shadow: 0 10px 28px rgba(0, 0, 0, .35); font: 400 .8125rem/1.5 var(--m-sans, 'Public Sans', Arial, sans-serif); text-align: left; }
.m-tour__card:focus { outline: none; }
:root[data-theme="dark"] .m-tour__card { border-color: #5b6170; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .m-tour__card { border-color: #5b6170; } }
.m-tour__card::before { content: ""; position: absolute; left: var(--arrow, 1.5rem); margin-left: -.375rem; border: 6px solid transparent; display: none; }
.m-tour__card[data-side="below"]::before { display: block; bottom: 100%; border-bottom-color: #000; }
.m-tour__card[data-side="above"]::before { display: block; top: 100%; border-top-color: #000; }
.m-tour__bar { position: absolute; left: 0; right: 0; top: 0; height: .1875rem; background: #232529; }
.m-tour__bar i { display: block; height: 100%; width: 0; background: var(--m-blue); }
.m-tour__count { font: 600 .65625rem/1 var(--m-sans, 'Public Sans', Arial, sans-serif); letter-spacing: .05em; text-transform: uppercase; color: #a8abb2; }
.m-tour__title { margin: .5rem 0 .375rem; padding: 0; font: 600 1.0625rem/1.2 var(--m-display, Poppins, 'Public Sans', Arial, sans-serif); letter-spacing: -.01em; color: #fff; text-transform: none; }
.m-tour__body { margin: 0; padding: 0; color: #e2e3e6; font: inherit; }
.m-tour__foot { display: flex; align-items: center; gap: .5rem; margin-top: .875rem; }
.m-tour__skip { all: unset; box-sizing: border-box; margin-right: auto; padding: .375rem 0; cursor: pointer; color: #a8abb2; font: 500 .75rem/1 var(--m-sans, 'Public Sans', Arial, sans-serif); }
.m-tour__skip:hover { color: #fff; text-decoration: underline; }
.m-tour__btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; height: 1.75rem; padding: 0 .625rem; cursor: pointer;
  font: 600 .75rem/1 var(--m-sans, 'Public Sans', Arial, sans-serif); border: 1px solid #5b6170; background: transparent; color: #fff; }
.m-tour__btn--primary { background: #fff; color: #000; border-color: #fff; }
.m-tour__btn[hidden] { display: none; }
.m-tour__btn:focus-visible, .m-tour__skip:focus-visible { outline: 2px solid var(--m-blue); outline-offset: 2px; }
.m-tour__live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.m-tour__body { overflow-wrap: anywhere; }
@media (max-width: 720px) { .m-tour__card { width: calc(100vw - 1.5rem); } }`;

const WORDS = { next: 'Next', back: 'Back', done: 'Done', skip: 'Skip tour', of: 'of', closed: 'Find the tour again in your menu.', label: 'Tour' };
const PAD = 6;      // the hole's room round what it shows
const GAP = 12;     // between the hole and the card
const EDGE = 16;    // the card keeps this far from the window's edges
export const PHONE = 720;   // a phone (the kit's small-screen line): the card docks to the bottom or top, full width
const DOCK = 12;
const RUN_KEY = 'mammoth-tour-run';
const RUN_MS = 30 * 60 * 1000;   // a run older than this is not picked up
const SEND_AT_ONCE = 60;         // most marks one PUT /api/me/tours carries (umbrella's limit is the same)

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lower = (s) => String(s || '').trim().toLowerCase();

/** where a person's seen mark for an app's tour is kept in the browser (the fallback, and what older kits wrote) */
export function tourKey(app, id, who) {
  return `mammoth-tour:${app || 'app'}:${id || 'intro-1'}:${lower(who) || 'someone'}`;
}

/** a tour's name in umbrella's tours ('core:rep-2'); a group has its bare name ('header') */
export function tourId(app, id) {
  return `${app || 'app'}:${id || 'intro-1'}`;
}

/** does a step apply: its role (a string or a list; 'admin' is an admin or an owner), then its when(ctx) */
export function stepShows(s, ctx = {}) {
  if (!s) return false;
  if (s.role) {
    const admin = ctx.admin != null ? !!ctx.admin : ctx.role === 'admin' || !!ctx.owner;
    if (![].concat(s.role).some((r) => (r === 'admin' ? admin : ctx.role === r))) return false;
  }
  return typeof s.when !== 'function' || !!s.when(ctx);
}

/** the steps that apply: those without a role or when, and those whose role and when(ctx) say yes */
export function tourSteps(steps, ctx = {}) {
  return (steps || []).filter((s) => stepShows(s, ctx));
}

/** the steps of a block someone has already seen are left out (seen: (group) => boolean); a step with no group stays */
export function dropSeenGroups(steps, seen) {
  return (steps || []).filter((s) => !s?.group || !seen(s.group));
}

/** where step i lives: its own route, else the nearest earlier step's (undefined: wherever the page is) */
export function routeAt(steps, i) {
  for (let k = Math.min(i, (steps || []).length - 1); k >= 0; k -= 1) if (steps[k] && steps[k].route !== undefined) return steps[k].route;
  return undefined;
}

/** two routes are the same place (strings, or objects and arrays compared by what is in them) */
export function sameRoute(a, b) {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => sameRoute(a[k], b[k]));
}

/** is the page at this address-route ('/settings/people', '/?apps', '/p?app=core', '#team')? loc: { pathname, search, hash }.
 *  The path is the same ignoring a last slash; every query part the route names is there (others don't matter). */
export function atAddress(route, loc) {
  if (typeof route !== 'string' || !loc) return false;
  if (route[0] === '#') return loc.hash === route;
  if (route[0] !== '/') return false;
  const m = route.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
  const same = (x, y) => (x.replace(/\/+$/, '') || '/') === (y.replace(/\/+$/, '') || '/');
  const has = (want, have) => { const w = new URLSearchParams(want), h = new URLSearchParams(have || ''); return [...w].every(([k, v]) => h.has(k) && h.get(k) === v); };
  return same(m[1], loc.pathname || '/') && (!m[2] || has(m[2], loc.search)) && (!m[3] || m[3] === loc.hash);
}

/** 'host >>> inner >>> deeper': each part looked up inside the shadow root of the one before */
export function targetParts(sel) {
  return String(sel).split('>>>').map((x) => x.trim()).filter(Boolean);
}

/**
 * The five steps every app's header gives, in the tour someone takes first (group 'header': once per person; from the
 * menu always). One place for the words, so the link grabber and the rest are edited here and nowhere else.
 */
export function headerSteps() {
  const part = (act) => `mammoth-header >>> [data-act="${act}"]`;
  const same = { group: 'header', screen: 'Header' };
  // the header has no switcher for someone with one app, and no link button on a phone (640 px and under): those steps are left
  // out when the tour starts, so "of N" is right, and are optional besides
  const oneApp = (ctx) => ctx.app !== 'umbrella' && !!ctx.me && (ctx.me.apps || []).filter((a) => a.role).length <= 1;
  const phone = () => typeof window !== 'undefined' && window.innerWidth <= 640;
  return [
    { ...same, at: part('switcher'), optional: true, when: (ctx) => !oneApp(ctx), title: 'switch apps', body: 'Jump to any of your apps from here, in every app.' },
    { ...same, at: part('search'), title: 'search', body: 'Press Ctrl K to find an order, store, product, person or setting in any app.' },
    { ...same, at: part('link'), optional: true, when: () => !phone(), title: 'copy a link', body: 'Copies a link to exactly what you’re looking at, to send to someone.' },
    { ...same, at: part('bell'), title: 'notifications', body: 'Mentions and updates from every app.' },
    { ...same, at: part('account'), title: 'your menu', body: 'Email settings, language, light or dark, this tour and sign out.' },
  ];
}

/**
 * Where the card goes beside what it shows: under it, over it, to its right or its left, whichever fits first, and
 * failing all of them over the page's bottom right. Nothing shown: the middle of the window. On a phone (720 px and
 * under) it docks the window's width to the bottom, or to the top (under view.top, the stuck header) when what it
 * shows sits in the lower half.
 * r: the target's box (left, top, right, bottom), or null. card: { w, h }. view: { w, h }.
 * Returns { x, y, side, arrow } (arrow: where on the card's edge its point sits, for above and below).
 */
export function placeCard(r, card, view) {
  const { w, h } = card, W = view.w, H = view.h;
  if (W <= PHONE) {
    const low = !!r && (r.top + r.bottom) / 2 > H / 2;
    return { x: DOCK, y: low ? Math.min((view.top || 0) + DOCK, Math.max(DOCK, H - h - DOCK)) : Math.max(DOCK, H - h - DOCK), side: 'docked', arrow: null };
  }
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

/* ---------- where a run has got to (sessionStorage), and what is seen ---------- */

/** the run on the screen or between two pages: { app, id, i, n, route, from, who, t, nav } or null once it is old or odd */
export function readRun(store, now = Date.now()) {
  try {
    const r = JSON.parse(store?.getItem(RUN_KEY) || 'null');
    if (!r || typeof r !== 'object' || !r.app || !r.id || !Number.isInteger(r.i) || r.i < 0) return null;
    if (typeof r.t !== 'number' || now - r.t > RUN_MS || r.t - now > 60 * 1000) return null;
    return r;
  } catch { return null; }
}
export function writeRun(store, run, now = Date.now()) {
  try { store?.setItem(RUN_KEY, JSON.stringify({ ...run, t: now })); } catch { /* a run that can't be kept is just not resumed */ }
}
export function clearRun(store) {
  try { store?.removeItem(RUN_KEY); } catch { /* gone anyway */ }
}
/** is this run the one for this tour, this person and this many steps? (a tour whose steps changed is not resumed) */
export function runMatches(run, { app, id = 'intro-1', who, n } = {}) {
  if (!run || run.app !== app || run.id !== id) return false;
  if (run.who && who && lower(run.who) !== lower(who)) return false;
  if (Number.isInteger(n) && Number.isInteger(run.n) && run.n !== n) return false;
  return !Number.isInteger(n) || run.i < n;
}

/** has a tour (or one it replaces) been seen: from umbrella's tours when it has answered with them, else this browser's mark */
export function wasSeen({ tours, store, app, id = 'intro-1', who, replaces = [] } = {}) {
  const has = (one) => (tours && typeof tours === 'object' && !Array.isArray(tours) ? !!tours[tourId(app, one)] : !!store && !!store.getItem(tourKey(app, one, who)));
  return [id, ...(replaces || [])].some(has);
}

/** the marks this browser holds for a person, as umbrella keeps them: { 'core:rep-1': { o: 'finished', at }, header: {...} } */
export function localMarks(store, who) {
  const out = {}, email = lower(who);
  if (!store || !email) return out;
  for (let k = 0; k < store.length; k += 1) {
    const key = store.key(k) || '';
    if (key.startsWith('mammoth-tour-group:') && key.endsWith(`:${email}`)) {
      const group = key.slice('mammoth-tour-group:'.length, key.length - email.length - 1);
      if (/^[a-z0-9-]{1,40}$/.test(group)) out[group] = { o: 'finished', ...(store.getItem(key) ? { at: store.getItem(key) } : {}) };
      continue;
    }
    if (!key.startsWith('mammoth-tour:') || !key.endsWith(`:${email}`)) continue;
    const [app, id] = key.slice('mammoth-tour:'.length, key.length - email.length - 1).split(':');
    if (!/^[a-z0-9-]{1,20}$/.test(app || '') || !/^[a-z0-9-]{1,40}$/.test(id || '')) continue;
    let v = null;
    try { v = JSON.parse(store.getItem(key)); } catch { /* a mark that isn't JSON */ }
    out[`${app}:${id}`] = { o: v?.outcome === 'skipped' ? 'skipped' : 'finished', ...(v?.at ? { at: v.at } : {}) };
  }
  return out;
}

/* ---------- in the page ---------- */
const inPage = typeof document !== 'undefined' && typeof window !== 'undefined';
const frames = (n) => new Promise((res) => { const f = (i) => (i ? requestAnimationFrame(() => f(i - 1)) : res()); f(n); });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

function seenStore() { try { return window.localStorage; } catch { return null; } }
function runStore() { try { return window.sessionStorage; } catch { return null; } }
const headerEl = () => (inPage ? document.querySelector('mammoth-header') : null);
const meNow = () => headerEl()?.me || null;
/** umbrella's seen marks, if it has answered with them (an older umbrella has none: the browser's own marks are read) */
const toursNow = () => { const t = meNow()?.tours; return t && typeof t === 'object' && !Array.isArray(t) ? t : null; };
const isViewing = (opts) => (typeof opts?.viewing === 'function' ? !!opts.viewing() : !!opts?.viewing);

/** who is signed in, as the header has it: their email, or '' until it knows */
function whoNow() {
  const me = meNow();
  return me?.person?.email || me?.email || '';
}
async function whoSoon(ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const w = whoNow(); if (w) return w; await wait(150); }
  return whoNow();
}

// what this person is, for a step's role and when(): the app, the header's `me`, their role in this app, whether they own umbrella, and so whether an admin
function ctxFor(opts) {
  const me = meNow(), role = me?.apps?.find?.((a) => a.app === opts.app)?.role || null, owner = !!me?.owner;
  return { app: opts.app, me, role, owner, admin: role === 'admin' || owner, ...(opts.ctx || {}) };
}

// sends marks to umbrella, in the background; resolves true once it says yes (an older umbrella has no such address)
function sendTours(patch) {
  const header = headerEl();
  if (!header || !Object.keys(patch).length) return Promise.resolve(false);
  const base = String(header.umbrella || '').replace(/\/$/, '');
  if (!base) return Promise.resolve(false);
  return fetch(`${base}/api/me/tours`, { method: 'PUT', credentials: 'include', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tours: patch }) })
    .then((r) => r.ok, () => false);
}

export function tourSeen({ app, id = 'intro-1', who, replaces } = {}) {
  return wasSeen({ tours: toursNow(), store: seenStore(), app, id, who: who || whoNow(), replaces });
}
export function forgetTour({ app, id = 'intro-1', who } = {}) {
  const w = who || whoNow();
  try { seenStore()?.removeItem(tourKey(app, id, w)); } catch { /* gone anyway */ }
  const tours = toursNow();
  if (tours) { delete tours[tourId(app, id)]; sendTours({ [tourId(app, id)]: null }); }
}
const groupKey = (group, who) => `mammoth-tour-group:${group}:${lower(who) || 'someone'}`;
function groupSeen(group, who) {
  const tours = toursNow();
  if (tours) return !!tours[group];
  try { return !!seenStore()?.getItem(groupKey(group, who)); } catch { return false; }
}

// A tour closed: kept in the browser at once and in umbrella in the background; the header's `me` is told too, so the rest of
// this page load reads it. Nothing is kept while someone is viewed as.
function markSeen(opts, outcome, step, total, groups) {
  if (isViewing(opts)) return;
  const who = opts.who || whoNow(), id = opts.id || 'intro-1', at = new Date().toISOString();
  const s = seenStore();
  try { s?.setItem(tourKey(opts.app, id, who), JSON.stringify({ outcome, at })); } catch { /* kept for this visit only */ }
  const patch = { [tourId(opts.app, id)]: { o: outcome, n: step + 1, of: total, at } };
  for (const g of groups) { patch[g] = { o: 'finished', at }; try { s?.setItem(groupKey(g, who), at); } catch { /* as above */ } }
  const tours = toursNow();
  if (tours) Object.assign(tours, patch);
  sendTours(patch);
}

/**
 * The first time a browser meets umbrella's seen marks, the ones it already holds for this person go up (once; the flag is
 * kept only after umbrella says yes). Until then they count as seen here, so nothing shows twice. Called by autoTour.
 */
export function syncTours({ who, viewing } = {}) {
  const tours = toursNow(), s = seenStore(), email = lower(who || whoNow());
  if (!tours || !s || !email || viewing) return Promise.resolve(false);
  const flag = `mammoth-tours-synced:${email}`;
  try { if (s.getItem(flag)) return Promise.resolve(true); } catch { return Promise.resolve(false); }
  const add = {};
  for (const [k, v] of Object.entries(localMarks(s, email)).slice(0, SEND_AT_ONCE)) if (!tours[k]) add[k] = v;
  Object.assign(tours, add);
  const kept = () => { try { s.setItem(flag, '1'); } catch { /* tried again next page */ } return true; };
  return Object.keys(add).length ? sendTours(add).then((ok) => (ok ? kept() : false)) : Promise.resolve(kept());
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
 * Opens a tour. { app, id, steps, who, words, from: 'menu' | 'auto', ctx, go, isAt, startAt, viewing, onStep, onEnd }.
 * Resolves with 'finished' or 'skipped' when it closes (never, on a page that loads to show a later step: the next page
 * picks it up).
 */
export function startTour(opts = {}) {
  if (!inPage) return Promise.resolve('skipped');
  if (open) open.end('skipped', true);
  const id = opts.id || 'intro-1', who0 = opts.who || whoNow();
  let steps = tourSteps(opts.steps, ctxFor(opts));
  // a block someone has seen (the header's) is left out of a tour that starts on its own; from the menu it is always there
  if (opts.from !== 'menu') steps = dropSeenGroups(steps, (g) => groupSeen(g, who0));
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

  const start = Math.max(0, Math.min(Number.isInteger(opts.startAt) ? opts.startAt : 0, steps.length - 1));
  let i = start, target = null, busy = false, raf = 0, done = false, resolve, left = -1, safe = 0, loading = false, went = false;
  let arrivedNow = !!opts.arrived;   // the page just loaded to show step `start`: it is there, whatever its address says
  let here = arrivedNow ? routeAt(steps, start) : undefined;   // the last route the kit went to
  const reached = new Set(Array.isArray(opts.reached) ? opts.reached : []);   // the blocks a step of which was shown (before a page load too): seen once the tour ends
  const finished = new Promise((res) => { resolve = res; });
  const shown = () => steps[i];
  const store = runStore();
  const saveRun = (at, extra = {}) => { if (!isViewing(opts)) writeRun(store, { app: opts.app, id, i: at, n: steps.length, route: routeAt(steps, at), from: opts.from || '', who: who0, groups: [...reached], ...extra }); };
  // the step shown is being left: what its before opened is closed
  const leave = async () => { if (left === i) return; left = i; const s = steps[i]; if (typeof s?.leave === 'function') { try { await s.leave(); } catch { /* the app's to mind */ } } };

  // Is the screen the route names the one on show? isAt(route) says if the app gave one; an address route (a page load, or
  // a hash) is read off the address; otherwise it is the last route the kit went to.
  const atRoute = (route) => {
    if (typeof opts.isAt === 'function') { try { return !!opts.isAt(route); } catch { return false; } }
    if (typeof opts.go !== 'function' && typeof route === 'string') return atAddress(route, window.location);
    return sameRoute(route, here);
  };
  // Takes the page to step k's route: the app's go(route); a hash route sets the hash; an address route (it begins /) with
  // no go is a page load, saved first so the next page picks the run up. 'loading': the page is going.
  async function arrive(k) {
    const route = routeAt(steps, k);
    if (route === undefined || (arrivedNow && k === start) || atRoute(route)) { here = route; return 'here'; }
    if (typeof opts.go === 'function') { try { await opts.go(route); } catch { /* the step shows as it can */ } here = route; went = true; return 'went'; }
    if (typeof route === 'string' && route[0] === '#') { window.location.hash = route; here = route; went = true; return 'went'; }
    if (typeof route === 'string' && route[0] === '/') {
      saveRun(k, { nav: k });
      loading = true;
      setTimeout(() => { loading = false; }, 4000);   // a page that doesn't load (the same address with a hash) can go on
      window.location.assign(route);
      return 'loading';
    }
    here = route;
    return 'here';
  }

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
    if (busy || done || loading) return;
    busy = true;
    try {
      let k = n;
      if (k !== i || left !== -1) await leave();
      for (;;) {
        if (k < 0 || k >= steps.length) { if (k >= steps.length) end('finished'); return; }
        const s = steps[k];
        went = false;
        if (await arrive(k) === 'loading') return;
        if (typeof s.before === 'function') { try { await s.before(); } catch { /* the step shows as it can */ } }
        target = null;
        if (s.at) {
          // a screen just switched draws after a frame or two; give it a moment (longer for a page that has just loaded)
          const tries = went || arrivedNow ? 20 : typeof s.before === 'function' ? 12 : s.optional ? 2 : 4;
          for (let t = 0; t < tries && !target; t += 1) { await frames(t ? 6 : 2); target = findTarget(s.at); }
        }
        if (target || !s.at || !s.optional) break;
        if (typeof s.leave === 'function') { try { await s.leave(); } catch { /* skipped */ } }
        k += dir;
      }
      i = k; left = -1;
      const s = shown();
      if (s.group) reached.add(s.group);
      const count = `${i + 1} ${words.of} ${steps.length}`;
      $(`#${uid}-n`).textContent = s.screen ? `${s.screen} · ${count}` : count;
      $(`#${uid}-t`).textContent = s.title || '';
      $(`#${uid}-b`).textContent = s.body || '';
      $('[data-tour="back"]').hidden = i === 0;
      $('[data-tour="next"]').textContent = s.next || (i === steps.length - 1 ? words.done : words.next);
      $('.m-tour__bar i').style.width = `${((i + 1) / steps.length) * 100}%`;
      $('.m-tour__live').textContent = `${count}: ${s.title || ''}`;
      arrivedNow = false;
      saveRun(i);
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
    clearRun(store);
    markSeen(opts, outcome, i, steps.length, reached);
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
  show(start, 1);
  return finished;
}

// A run that was under way when the page loaded: the tour's options to open it again at the step it was on, or null.
// Looks only at a run for this app, tour and person with the same number of steps (a tour that has changed starts over).
function pickUp(opts, who) {
  const store = runStore(), run = readRun(store);
  if (!run) return null;
  const id = opts.id || 'intro-1';
  if (run.app !== opts.app || run.id !== id) return null;
  const n = tourSteps(opts.steps, ctxFor(opts)).filter((s) => run.from === 'menu' || !s.group || !groupSeen(s.group, who)).length;
  if (!runMatches(run, { app: opts.app, id, who, n })) { clearRun(store); return null; }
  return { ...opts, who, from: run.from || undefined, startAt: run.i, arrived: run.nav === run.i || undefined, reached: Array.isArray(run.groups) ? run.groups : [] };
}

/**
 * Opens the tour once: only for someone who hasn't finished or skipped it (nor one it replaces). Waits for the header to
 * know who they are. A tour that was under way when this page loaded (a page load between two of its screens, or a
 * reload) picks up at its step, whatever seen says: call this on every screen's boot, not only the first.
 * seen: true or false, from an app that keeps it on its server, stands in for the mark.
 */
export async function autoTour(opts = {}) {
  if (!inPage) return 'skipped';
  const run = readRun(runStore());
  if (run && run.app === opts.app && run.id === (opts.id || 'intro-1') && !isViewing(opts)) {
    const who = opts.who || await whoSoon();
    const again = pickUp(opts, who);
    if (again) return open ? 'open' : startTour(again);
  }
  if (opts.seen === true) return 'seen';
  if (isViewing(opts)) return 'viewing';   // someone viewed as is not the one it is for
  const who = opts.who || await whoSoon();
  syncTours({ who });
  if (opts.seen !== false && (!who || tourSeen({ app: opts.app, id: opts.id, who, replaces: opts.replaces }))) return 'seen';
  if (open) return 'open';
  return startTour({ ...opts, who, from: 'auto' });
}

/**
 * For a page that loads many tours (umbrella's): picks up the run that was under way, if there is one. tourFor is the
 * tours (a list, or an object keyed by id) or a function that gets the run { app, id, i } and gives its tour or nothing.
 * Resolves 'none' when nothing was resumed, else how the tour ended.
 */
export async function resumeTour(tourFor) {
  if (!inPage) return 'none';
  const run = readRun(runStore());
  if (!run) return 'none';
  let t = null;
  try { t = typeof tourFor === 'function' ? tourFor(run) : Array.isArray(tourFor) ? tourFor.find((x) => x && x.app === run.app && (x.id || 'intro-1') === run.id) : tourFor?.[run.id]; } catch { t = null; }
  if (!t || t.app !== run.app || (t.id || 'intro-1') !== run.id || isViewing(t)) return 'none';
  const again = pickUp(t, t.who || await whoSoon());
  return again && !open ? startTour(again) : 'none';
}

/** the tour on the screen, if any: { end, next, back, step, finished } */
export const tourOpen = () => open;

if (inPage) window.mammothTour = Object.freeze({ start: startTour, auto: autoTour, resume: resumeTour, seen: tourSeen, forget: forgetTour, sync: syncTours, open: tourOpen, headerSteps });
