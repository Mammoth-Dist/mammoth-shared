// The kit's link grabber (Jared, Dec 16; docs/share.md; the review is audits/links-and-comments.md in mammoth-apps).
// The header's link icon used to copy location.href, so a link held only what an app happened to keep in its address.
// Now the icon asks the page what it is looking at (the `mammoth:share` event), writes that as readable words after the
// "#", cleans the address in one place (no View as, no tokens, nothing off this site), says honestly whether it was copied,
// and on the other side a page answers `bindShare({ read, apply })`: apply restores the view, held to what this person can
// see, and one toast says what was left out.
//
//   bindShare({ read() { return { at: 'team', rec: 'store:C010447', m: '2026-11' }; }, apply(view, can) { ...; can.lost('a filter you cannot use'); } })
//
// Everything here is plain data in and text out, or takes the page (doc, win, nav) as an argument, so test/share.test.js
// runs it in node. public/header.js calls shareLink; apps call bindShare (via @mammoth/shared/header-helper, or this file
// served at /kit/v1/src/share.js for the plain pages that cannot bundle).

/** Words that never go in a link: where you came from, who you are viewing as, and anything that is a credential. */
export const STRIP = Object.freeze(['from', 'next', 'denied', 'as', 'view-as', 'viewas', 'token', 'id_token', 'access_token', 'code', 'state']);
export const MAX_URL = 4000;
/** The caps on every part of a link, so a link is never trusted: a longer part is cut, an odd shape is left out. */
export const LIMITS = Object.freeze({ at: 40, b: 80, rep: 120, rec: 160, tab: 40, q: 200, sort: 60, win: 60, view: 24, pin: 120, c: 64, f: 24, col: 60, fv: 300, x: 16, xv: 200, tables: 12, hash: MAX_URL });
/** The words a link has, in the order they are written. `x.<name>` is anything only one app needs; `ts` and `tf` are tables. */
export const WORDS = Object.freeze(['at', 'b', 'rep', 'rec', 'tab', 'q', 'f', 'sort', 'm', 'win', 'view', 'open', 'pin', 'c']);

const SHORT = /^[A-Za-z][\w-]{0,39}$/;
const KIND_KEY = /^[A-Za-z][\w-]{0,23}:\S.{0,134}$/;     // kind:key  (store:C010447, so:SO123, lead:12, line:hh-slow)
const MONTH = /^(?:[A-Z][a-z]{2} \d{2}(?:\d{2})?|\d{4}-\d{2})$/;   // 'Sep 2026', 'Sep 26' or '2026-09'
const THREAD = /^[A-Za-z0-9_-]{1,64}$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,23}$/;
const TABLE_ID = /^[A-Za-z][\w-]{0,23}$/;
const VIEWWORD = /^[\w-]{1,24}$/;
// eslint-disable-next-line no-control-regex
const CTRL = /[\u0000-\u001f\u007f]/g;

const text = (v, n) => {
  if (v === null || v === undefined || typeof v === 'object') return undefined;
  const s = String(v).replace(CTRL, '').trim();
  return s ? s.slice(0, n) : undefined;
};
const trim = (at) => String(at ?? '').replace(/\/+$/, '');

/* ---------- the view, held to its shapes ---------- */

// One filter of a table, as a plain value: a list of values to keep, a range of figures, or "contains" text.
function cleanFilter(f) {
  if (typeof f === 'string') { const s = text(f, LIMITS.fv); return s ? s : undefined; }
  if (!f || typeof f !== 'object') return undefined;
  if (Array.isArray(f.keep)) return { keep: f.keep.slice(0, 60).map((v) => String(v ?? '').replace(CTRL, '').slice(0, LIMITS.col)) };
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const min = num(f.min), max = num(f.max);
  return min === null && max === null ? undefined : { min, max };
}
function cleanTables(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  let filters = 0;
  for (const [id, e] of Object.entries(raw).slice(0, LIMITS.tables)) {
    if (!TABLE_ID.test(id) || !e || typeof e !== 'object') continue;
    const one = {};
    const col = text(e.sort?.col, LIMITS.col);
    if (col) one.sort = { col, dir: e.sort.dir === 'desc' ? 'desc' : 'asc' };
    const fs = [];
    for (const x of Array.isArray(e.filters) ? e.filters : []) {
      const c = text(x?.col, LIMITS.col), f = cleanFilter(x?.filter);
      if (c && f !== undefined && filters < LIMITS.f) { fs.push({ col: c, filter: f }); filters += 1; }
    }
    if (fs.length) one.filters = fs;
    if (one.sort || one.filters) out[id] = one;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * A view held to its shapes: every part the right kind, cut to its cap, anything else left out. What encodeView writes and
 * parseView returns both go through it, so a link is never trusted and what is written is what is read back.
 * { at, b, rep, rec, tab, q, f: [[col, value]], sort, m, win, view, open, pin, c, x: { name: value }, tables: { id: { sort, filters } } }
 */
export function cleanView(raw) {
  const v = {};
  if (!raw || typeof raw !== 'object') return v;
  const at = text(raw.at, LIMITS.at); if (at && SHORT.test(at)) v.at = at;
  for (const [k, n] of [['b', LIMITS.b], ['rep', LIMITS.rep], ['tab', LIMITS.tab], ['q', LIMITS.q], ['sort', LIMITS.sort], ['win', LIMITS.win], ['pin', LIMITS.pin]]) {
    const s = text(raw[k], n); if (s) v[k] = s;
  }
  for (const k of ['rec', 'open']) { const s = text(raw[k], LIMITS.rec); if (s && KIND_KEY.test(s)) v[k] = s; }
  const m = text(raw.m, 12); if (m && MONTH.test(m)) v.m = m;
  const vw = text(raw.view, LIMITS.view); if (vw && VIEWWORD.test(vw)) v.view = vw;
  const c = text(raw.c, LIMITS.c); if (c && THREAD.test(c)) v.c = c;
  if (Array.isArray(raw.f)) {
    const f = [];
    for (const p of raw.f) {
      if (!Array.isArray(p) || f.length >= LIMITS.f) continue;
      const col = text(p[0], LIMITS.col), val = text(p[1], LIMITS.fv);
      if (col && !col.includes(':') && val) f.push([col, val]);
    }
    if (f.length) v.f = f;
  }
  if (raw.x && typeof raw.x === 'object') {
    const x = {};
    for (const [k, val] of Object.entries(raw.x)) {
      if (Object.keys(x).length >= LIMITS.x) break;
      const s = text(val, LIMITS.xv);
      if (NAME.test(k) && !STRIP.includes(k) && !WORDS.includes(k) && k !== 'ts' && k !== 'tf' && s) x[k] = s;
    }
    if (Object.keys(x).length) v.x = x;
  }
  const tables = cleanTables(raw.tables); if (tables) v.tables = tables;
  return v;
}

/* ---------- words ---------- */

// readable: the characters an address can hold stay as they are
const enc = (s) => encodeURIComponent(s).replace(/%3A/gi, ':').replace(/%2C/gi, ',').replace(/%2F/gi, '/').replace(/%40/gi, '@');
// a list's values joined by commas: a comma or percent sign inside one is written out so the list can be read back
const item = (s) => String(s).replace(/%/g, '%25').replace(/,/g, '%2C');
const unitem = (s) => s.replace(/%2C/gi, ',').replace(/%25/g, '%');

/** One table's sort as a word: `<id>/<column>:asc`. */
export const sortWord = (id, s) => `${id}/${s.col}:${s.dir}`;
/** One column's filter as a word: `<id>/<column>:keep,Open,Late`, `<id>/<column>:range,5,90`, `<id>/<column>:has,text`. */
export function filterWord(id, { col, filter }) {
  if (typeof filter === 'string') return `${id}/${col}:has,${item(filter)}`;
  if (Array.isArray(filter.keep)) return `${id}/${col}:keep${filter.keep.map((v) => `,${item(v)}`).join('')}`;
  return `${id}/${col}:range,${filter.min ?? ''},${filter.max ?? ''}`;
}
function readSort(w, into) {
  const m = /^([A-Za-z][\w-]{0,23})\/(.+):(asc|desc)$/.exec(w);
  if (m) (into[m[1]] ||= { filters: [] }).sort = { col: m[2], dir: m[3] };
}
function readFilter(w, into) {
  const m = /^([A-Za-z][\w-]{0,23})\/(.+?):(keep|range|has)((?:,.*)?)$/.exec(w);
  if (!m) return;
  const parts = m[4] ? m[4].slice(1).split(',').map(unitem) : [];
  const filter = m[3] === 'keep' ? { keep: parts } : m[3] === 'has' ? parts.join(',') : { min: parts[0] === '' || parts[0] === undefined ? null : Number(parts[0]), max: parts[1] === '' || parts[1] === undefined ? null : Number(parts[1]) };
  (into[m[1]] ||= { filters: [] }).filters.push({ col: m[2], filter });
}

/**
 * A view as the part of an address after "#": readable words, in a fixed order, '' when it has nothing to say. `plain` names
 * the app's own words (x.card) that are written bare (card=...), as the app wrote them before the kit had one format.
 */
export function encodeView(view, { plain = [] } = {}) {
  const v = cleanView(view);
  const out = [];
  const put = (k, val) => out.push(`${k}=${enc(val)}`);
  for (const k of WORDS) {
    if (k === 'f') { for (const [c, val] of v.f || []) put('f', `${c}:${val}`); continue; }
    if (v[k]) put(k, v[k]);
  }
  for (const [id, t] of Object.entries(v.tables || {})) {
    if (t.sort) put('ts', sortWord(id, t.sort));
    for (const f of t.filters || []) put('tf', filterWord(id, f));
  }
  for (const [k, val] of Object.entries(v.x || {})) put(plain.includes(k) ? k : `x.${k}`, val);
  return out.length ? `#${out.join('&')}` : '';
}

/**
 * What an address's "#" says, as a view, or null where it holds no words (a bare route like #leadership, nothing at all).
 * Nothing in it is trusted (cleanView). Words that are not the kit's (build's old card=, sel=, an app's own) are kept under
 * x, so an address sent before the kit's format still reads; x.<name> reads as <name>.
 */
export function parseView(hash) {
  const h = String(hash ?? '').replace(/^#/, '');
  // a route with words after it (survey's `#c/C1&c=12`, a comment's thread; core's `#team&c=12`) is the app's own address, not a link:
  // a link starts with a word (`at=...`)
  if (!h || h.length > LIMITS.hash || !h.split('&')[0].includes('=')) return null;
  let p;
  try { p = new URLSearchParams(h); } catch { return null; }
  const raw = { f: [], x: {} }, tables = {};
  let known = false;   // a hash with none of the kit's words (#tour=builder, #utm=1) is not a link
  for (const [k, val] of p.entries()) {
    const own = k.startsWith('x.') ? k.slice(2) : k;
    if (STRIP.includes(own)) continue;
    if (k === 'f') { known = true; const i = val.indexOf(':'); if (i > 0) raw.f.push([val.slice(0, i), val.slice(i + 1)]); continue; }
    if (k === 'ts') { known = true; readSort(val, tables); continue; }
    if (k === 'tf') { known = true; readFilter(val, tables); continue; }
    if (WORDS.includes(k)) { known = true; if (raw[k] === undefined) raw[k] = val; continue; }
    if (own !== 'f' && !WORDS.includes(own) && NAME.test(own) && !(own in raw.x)) { if (k.startsWith('x.')) known = true; raw.x[own] = val; }
  }
  if (!known) return null;
  if (Object.keys(tables).length) raw.tables = tables;
  const v = cleanView(raw);
  return Object.keys(v).length ? v : null;
}

/**
 * The view for one spot on the page (the context menu's Copy link; docs/context-menu.md). A record (rec) or something that opens
 * (open) is named alone, the way a link names a thing and not the sender's way to it; a spot to light (pin) is the page as it is now
 * with that pin (never the open thread or dialog). target: { rec, open, pin } as the element carries them (data-rec, data-open, data-pin).
 */
export function viewForTarget(base, target = {}) {
  const rec = text(target.rec, LIMITS.rec), open = text(target.open, LIMITS.rec), pin = text(target.pin, LIMITS.pin);
  if (rec || open) return { ...(rec ? { rec } : {}), ...(open ? { open } : {}) };
  if (!pin) return base || null;
  const { c: _thread, open: _open, ...rest } = base || {};
  return { ...rest, pin };
}

/** Whether an address's "#" is a link of the kit's (so an app's router can leave it to bindShare). */
export const isShareHash = (hash) => !!parseView(hash);

/* ---------- the address ---------- */

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/;
function stripHash(hash) {
  const h = String(hash || '').replace(/^#/, '');
  if (!h) return '';
  const keep = h.split('&').filter((piece) => {
    let k = piece.split('=')[0];
    try { k = decodeURIComponent(k); } catch { /* as written */ }
    if (k.startsWith('x.')) k = k.slice(2);
    return !STRIP.includes(k);
  });
  return keep.length ? `#${keep.join('&')}` : '';
}
/**
 * An address made safe to hand to anyone: this site only (https, or the dev host), without from, as (View as) or tokens
 * anywhere in it (query or words), and no longer than MAX_URL. null when it is none of that. `origin` is the page's own.
 */
export function cleanShare(href, { origin } = {}) {
  let u;
  try { u = new URL(String(href)); } catch { return null; }
  if (origin && u.origin !== origin) return null;
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.test(u.hostname))) return null;
  if (u.username || u.password) return null;
  if (STRIP.some((k) => u.searchParams.has(k) || u.searchParams.has(`x.${k}`))) {
    for (const k of STRIP) { u.searchParams.delete(k); u.searchParams.delete(`x.${k}`); }
  }
  u.hash = stripHash(u.hash);
  const out = u.toString();
  return out.length > MAX_URL ? null : out;
}
/** The address of a view: this page's path and query, the view's words after the "#" (the page's own "#" where it has none). */
export function shareUrl(view, { href, origin, plain } = {}) {
  const at = String(href ?? '');
  const i = at.indexOf('#');
  const base = i < 0 ? at : at.slice(0, i), here = i < 0 ? '' : at.slice(i);
  const words = view ? encodeView(view, { plain }) : '';
  return cleanShare(base + (words || here), { origin });
}
/** Umbrella's front door for someone this app is not theirs yet: ?denied=<app>&next=<where they were going, cleaned>. */
export function deniedUrl(at, app, here = '', origin) {
  const base = `${trim(at)}/?denied=${encodeURIComponent(app)}`;
  const next = here ? cleanShare(here, { origin }) : null;
  return next ? `${base}&next=${encodeURIComponent(next)}` : base;
}
/** Umbrella's sign-in: ?next=<where they were going, cleaned>. */
export function signInHref(at, here = '', origin) {
  const next = here ? cleanShare(here, { origin }) : null;
  return `${trim(at)}/?next=${encodeURIComponent(next ?? here)}`;
}

/** What was left out of a link, as the one toast says it ('' when nothing was). */
export function lostSaid(lost) {
  const l = [...new Set((lost || []).map((s) => String(s ?? '').trim()).filter(Boolean))];
  if (!l.length) return '';
  const list = l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')}, and ${l[l.length - 1]}`;
  return `Part of that link is gone: it pointed at ${list}. The page opened without ${l.length === 1 ? 'it' : 'them'}.`;
}

/* ---------- copying ---------- */

/** Copies text. true only when it really was copied: the clipboard, then a hidden box and the browser's copy command. */
export async function copyText(str, { nav, doc, win } = {}) {
  nav = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  doc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  win = win ?? (typeof window !== 'undefined' ? window : undefined);
  try {
    if (nav?.clipboard?.writeText && win?.isSecureContext !== false) { await nav.clipboard.writeText(str); return true; }
  } catch { /* the browser refused: try by hand */ }
  try {
    if (!doc?.createElement || !doc.body) return false;
    const t = doc.createElement('textarea');
    t.value = str;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;top:0;opacity:0';
    const back = doc.activeElement;
    doc.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = !!doc.execCommand?.('copy'); } catch { ok = false; }
    t.remove();
    back?.focus?.({ preventScroll: true });
    return ok;
  } catch { return false; }
}

/**
 * The header's link icon (public/header.js calls this). It asks the page what it is looking at: `mammoth:share` goes out on
 * the header with detail { view, url, said, wait }; a page (bindShare) fills view (and says, in `said`, what the link holds)
 * and may push a promise on `wait`. A page that never answers gets today's behaviour: the address as it is, cleaned.
 * "Link copied" is only said when the copy really happened; otherwise the link is shown to copy by hand.
 * Resolves { url, copied }, or null when the address could not be made safe (too long, or not this site).
 */
export async function shareLink(bar, { note, win, doc, nav, target } = {}) {
  win = win ?? window; doc = doc ?? win.document; nav = nav ?? win.navigator;
  const got = await shareAddress(bar, { win, doc, target });
  if (!got.url) { note?.('That link is too long to copy.', { tone: 'bad' }); return null; }
  const copied = await copyText(got.url, { nav, doc, win });
  if (copied) note?.(got.said ? `Link copied. ${got.said}` : 'Link copied', { tone: 'navy' });
  else note?.('Copy this link', { tone: 'navy', field: got.url, stay: true });
  return { url: got.url, copied };
}
/**
 * The address the link icon would copy, and what the page said about it ({ url (null when it could not be made safe), said }), without
 * copying: the context menu's Open in new tab uses it too. target { rec, open, pin } asks for one spot on the page instead of the
 * page's view (viewForTarget): the page is still asked, so its words (said) and tables are the same. target.href is a spot that says its
 * own address (data-m-href, which may be in another of our apps): that, cleaned, and the page is not asked.
 */
export async function shareAddress(bar, { win, doc, target } = {}) {
  win = win ?? window; doc = doc ?? win.document;
  if (target?.href) {
    try { return { url: cleanShare(new URL(target.href, win.location.href)), said: '' }; } catch { return { url: null, said: '' }; }
  }
  const detail = { view: null, url: '', said: '', plain: undefined, wait: [], target: target || null, composed: false };
  try {
    const Ev = win.CustomEvent || CustomEvent;
    bar?.dispatchEvent(new Ev('mammoth:share', { detail }));
    await Promise.all(detail.wait);
  } catch { detail.view = null; detail.url = ''; detail.said = ''; }   // a page that fails to answer: the address as it is
  if (target && !detail.composed) detail.view = viewForTarget(detail.view, target);
  const href = win.location.href, origin = win.location.origin;
  const url = detail.url ? cleanShare(detail.url, { origin }) : shareUrl(detail.view, { href, origin, plain: detail.plain });
  return { url: url || null, said: detail.said };
}

/* ---------- the pin ---------- */

/**
 * Lights the element carrying data-pin="<key>" with the kit's glow (the header registers it as window.mammoth.glow, which
 * is mJustAdded with the scroll) and scrolls it into view. A page still drawing is waited for (wait, ms). Resolves the
 * element, or null when the page has no such spot.
 */
export function pinTo(pin, { doc, win, wait = 4000 } = {}) {
  doc = doc ?? document; win = win ?? window;
  const key = text(pin, LIMITS.pin);
  if (!key) return Promise.resolve(null);
  const sel = `[data-pin="${key.replace(/["\\]/g, '\\$&')}"]`;
  return new Promise((resolve) => {
    const t0 = Date.now();
    const look = () => {
      const el = doc.querySelector(sel);
      if (el) {
        if (win.mammoth?.glow) win.mammoth.glow(el);
        else { el.scrollIntoView?.({ block: 'center' }); el.classList?.add('m-just-added'); }
        resolve(el);
        return;
      }
      if (Date.now() - t0 >= wait) { resolve(null); return; }
      setTimeout(look, 120);
    };
    look();
  });
}

/* ---------- the page's half ---------- */

// A link's thread (c=<id>) is for the comments (public/comments.js), and the words are about to leave the address: hand it over first.
// Loaded, they are told now; not yet, it waits on window.mammoth for them.
function handThread(win, t) {
  const m = (win.mammoth ||= {});
  if (m.comments?.linked) m.comments.linked(t); else m.thread = { ...t, at: Date.now() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the toast is the header's (window.mammoth.note): a page that opens a link as it boots may be ahead of header.js, so wait for it
async function tell(text, win, wait = 5000) {
  const t0 = Date.now();
  while (!win.mammoth?.note) { if (Date.now() - t0 >= wait) return; await sleep(100); }
  win.mammoth.note(text, { tone: 'navy' });
}
// the kit's tables (public/tables.js, window.mammoth.tables.apply) are drawn after the page: tried again until each is there
async function applyTables(map, win, lost, wait = 4000) {
  const t0 = Date.now();
  let todo = map;
  for (;;) {
    const r = win.mammoth.tables.apply(todo) || {};
    lost.push(...(r.lost || []));
    todo = r.pending;
    if (!todo || !Object.keys(todo).length) return;
    if (Date.now() - t0 >= wait) { lost.push('a table sort or filter this page does not have'); return; }
    await sleep(150);
  }
}

/**
 * The page's half of the link grabber. `read()` returns the view as of this click (a view, see cleanView; may be async), the
 * kit adds every table's sort and filters itself. `apply(view, can)` restores a view opened from a link (on first call, and
 * whenever a link's words arrive in the address): check each part against what this person can see, say what you leave out
 * with can.lost('a filter you cannot use') (or return a list), and `can.pin(key)` lights the spot yourself (otherwise the
 * view's pin is lit after apply). `said(view)` is an optional line for the copy toast: "It opens Green Leaf, Dec goals."
 * `plain` names the app's own words (x.card) written bare (card=...), for an app whose addresses were its own before the kit's.
 * Call it after the first screen is drawn. The words are taken out of the address once applied, unless the app has put its
 * own address there (a hash route). Returns the undo.
 * @param {{ read?: () => any, apply?: (view: any, can: { lost: (what: string) => void, pin: (key: string) => Promise<any> }) => any, said?: (view: any) => string, plain?: string[], tables?: boolean, tidy?: boolean }} o
 */
export function bindShare({ read, apply, said, plain, tables = true, tidy = true } = {}, doc, win) {
  doc = doc ?? document; win = win ?? window;
  const bar = doc.querySelector?.('mammoth-header') ?? null;
  const onShare = (e) => {
    const d = e.detail;
    if (!d || typeof d !== 'object') return;
    const job = (async () => {
      const spot = d.target && (d.target.rec || d.target.open);   // a record or something that opens is named alone: the page's own view isn't part of it
      let view = spot ? null : (await read?.()) || null;
      const t = tables && !spot ? win.mammoth?.tables?.read?.() : null;
      if (t && Object.keys(t).length) view = { ...(view || {}), tables: { ...(view?.tables || {}), ...t } };
      if (d.target) { view = viewForTarget(view, d.target); d.composed = true; }
      d.view = view;
      if (plain) d.plain = plain;
      const said_ = view && said ? said(cleanView(view)) : '';
      if (said_) d.said = said_;
    })();
    (d.wait ||= []).push(job);
  };
  bar?.addEventListener('mammoth:share', onShare);

  const open = async (pasted = false) => {
    const stamp = win.location.hash;
    const view = parseView(stamp);
    if (!view) return;
    if (view.c) handThread(win, { id: view.c, hash: stamp, pasted });
    const lost = [];
    let pinned = false;
    const can = { lost: (what) => { if (what) lost.push(String(what)); }, pin: (key) => { pinned = true; return pinTo(key, { doc, win }); } };
    try {
      const r = await apply?.(view, can);
      if (Array.isArray(r)) lost.push(...r.map(String));
    } catch (err) {
      lost.push('part of it that the page could not open');
      win.console?.error?.('share: apply failed', err);
    }
    if (view.tables && tables && win.mammoth?.tables?.apply) await applyTables(view.tables, win, lost);
    if (view.pin && !pinned) pinTo(view.pin, { doc, win });
    // the words are for opening, not for keeping: gone from the address, unless the app has written its own there
    if (tidy && win.location.hash === stamp) win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search);
    const said_ = lostSaid(lost);
    if (said_) await tell(said_, win);
  };
  const changed = () => { if (parseView(win.location.hash)) open(true); };
  win.addEventListener?.('hashchange', changed);
  open();
  return () => { bar?.removeEventListener('mammoth:share', onShare); win.removeEventListener?.('hashchange', changed); };
}
