// The kit's comments (Jared, Dec 16; docs/comments.md): one place keeps every app's comments (umbrella, /api/comments) and
// this is the page's half. A comment button with a count on each record, the kit's drawer holding the record's threads
// (a new thread, replies, the @mention picker, edit and delete your own, resolve and open again), a pin that takes you to
// the spot, the bell opening a thread, and "my threads" on the kit's rail. The logic and the markup are pure in
// src/comments.js (tested); this file calls umbrella, draws and wires the events.
//
//   import { commentButton, commentButtons, openThreads, commentsViewAs, pinTo, threadsPage } from '/kit/v1/comments.js';
//   commentButton(el, { app: 'core', kind: 'store', id: 'C010447', label: 'Green Leaf', pin: 'goal-card' });   // draws a button into el
//   commentButtons(root);              // or: markup from buttonHtml() in your own HTML, then this wires every one in root
//   openThreads({ app, kind, id, label, pin });   // the drawer, from anything
//   commentsViewAs('Drew Smith');      // while the page shows someone else's screen (null to leave): read only, x-view-as sent
//
// Every button on a page asks umbrella together (one POST /api/comments/counts for each app and kind, however many buttons)
// and stays hidden until umbrella says this person may see the record, so an app that has not said who may see what yet
// (docs/comments.md, the can-see contract) shows no buttons to anyone but Sales Ops. A thread's link ends c=<id>: an address
// with it, and a bell line that points at it, opens the thread in the drawer.
import { note } from './header.js';
import { mJustAdded } from './motion.js';
import { peopleByEmail } from './src/face.js';
import { mark } from './src/marks.js';
import { colButton, openColMenu } from './colmenu.js';
import { railMount } from './rail.js';
import { isOn } from './src/table.js';
import {
  LIMITS, recordOf, recordKey, buttonSaid, buttonTip, buttonClass, buttonInner, buttonHtml, threadIdIn, arrivingThread, maySee, spotPlan, pinKey, pinSelector,
  nameable, pickAt, pickMatches, pickApply, namedIn, boxHtml, pickHtml, footHtml, listHtml, headHtml, viewAsHtml, standing, isOpen,
  THREAD_COLUMNS, DEFAULT_FILTERS, columnValues, applyFilters, filtersOn, threadItem, byChange, esc,
} from './src/comments.js';

export { buttonHtml, pinSelector, pinKey, threadIdIn, recordOf } from './src/comments.js';

const KIT = new URL('.', import.meta.url).href;
const UMBRELLA = new URL('../../', KIT).href.replace(/\/$/, '');
const PIN_KEY = 'mammoth-comments-pin';
const POLL_MS = 30_000;

/* ---------- umbrella ---------- */
let viewAs = null;
async function call(method, path, body) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (viewAs) headers['x-view-as'] = encodeURIComponent(viewAs);   // read only: umbrella refuses every write while it is sent
  const r = await fetch(`${UMBRELLA}${path}`, { method, credentials: 'include', headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
  return data;
}
// who is signed in, as the header has it, else umbrella's /api/me (once)
let meAsked = null;
const whoami = () => (meAsked ||= (async () => {
  const h = document.querySelector('mammoth-header');
  if (h?.me?.email) return h.me;
  try { return await call('GET', '/api/me'); } catch { return {}; }
})());
const everyone = () => peopleByEmail(() => call('GET', '/api/people'));

const panes = new Set();
/** The page shows someone else's screen (or leaves it: null): every comment screen is read only, and umbrella is told by x-view-as. */
export function commentsViewAs(who) {
  viewAs = who ? String(who) : null;
  for (const p of panes) p.viewChanged();
  refreshCounts();
}

/* ---------- the count buttons ---------- */
const wired = new Map();      // a button -> its record and state
const pending = new Set();
const lastCounts = new Map(); // recordKey -> counts, so a page that redraws its buttons shows them at once
let flushing = 0;

function recFrom(b) {
  const d = b.dataset;
  let pin = d.mPin ?? null;
  if (typeof pin === 'string' && pin.startsWith('{')) { try { pin = JSON.parse(pin); } catch { /* it was text */ } }
  return recordOf({ app: d.app, kind: d.kind, id: d.id, label: d.label, pin });
}
function apply(h, c) {
  const b = h.button;
  if (!c) { b.hidden = true; return; }   // umbrella did not say this person may see it (or could not be asked)
  b.hidden = false;
  b.classList.remove('m-cmt-btn--open', 'm-cmt-btn--named');
  for (const k of buttonClass(c).split(' ').slice(1)) b.classList.add(k);
  b.innerHTML = buttonInner(c);
  b.setAttribute('aria-label', buttonSaid(h.rec.label, c));
  b.setAttribute('data-tip', buttonTip(c));
}
async function flush() {
  flushing = 0;
  const groups = new Map();
  for (const h of pending) {
    if (!h.button.isConnected) { wired.delete(h.button); continue; }
    const k = `${h.rec.app}\n${h.rec.kind}`;
    (groups.get(k) || groups.set(k, { app: h.rec.app, kind: h.rec.kind, ids: new Set(), hs: [] }).get(k)).ids.add(h.rec.id);
    groups.get(k).hs.push(h);
  }
  pending.clear();
  await Promise.all([...groups.values()].map(async (g) => {
    const ids = [...g.ids], counts = {};
    let ok = true;
    try {
      for (let i = 0; i < ids.length; i += LIMITS.ids) Object.assign(counts, (await call('POST', '/api/comments/counts', { app: g.app, kind: g.kind, ids: ids.slice(i, i + LIMITS.ids) })).counts || {});
    } catch { ok = false; }
    for (const h of g.hs) {
      const c = ok ? counts[h.rec.id] : undefined;
      if (c) lastCounts.set(recordKey(h.rec), c); else if (ok) lastCounts.delete(recordKey(h.rec));
      if (h.button.isConnected) apply(h, c);
    }
  }));
}
function ask(h) {
  pending.add(h);
  if (!flushing) flushing = setTimeout(flush, 0);   // every button drawn in this turn goes in the same call
}
function wire(b) {
  if (wired.has(b)) return wired.get(b);
  const rec = recFrom(b);
  if (!rec) return null;
  const h = { button: b, rec };
  wired.set(b, h);
  b.classList.add('m-cmt-btn');
  if (b.dataset.mQuiet !== undefined) b.classList.add('m-cmt-btn--quiet');
  const known = lastCounts.get(recordKey(rec));
  if (known) apply(h, known);
  ask(h);
  return h;
}
/** Wires every comment button inside root (default: the page) that is not wired yet, and asks for all their counts together. */
export function commentButtons(root = document) {
  for (const b of root.querySelectorAll?.('[data-m-comment]') || []) wire(b);
}
/** Asks again for every button's count (after a comment is written anywhere, this happens by itself). */
export function refreshCounts() {
  for (const [b, h] of wired) { if (b.isConnected) ask(h); else wired.delete(b); }
}
/**
 * A comment button on a record. el is where it goes (drawn inside it), or a <button> of your own to turn into one.
 * o: { app, kind, id, label (what the record is called), pin? (the spot on it: text, or a small object with a pin key) }.
 * Returns { button, record, update(counts), refresh(), destroy() }.
 */
export function commentButton(el, o) {
  const r = recordOf(o);
  if (!r) throw new Error('commentButton needs { app, kind, id } (kind in lower case, id as the app names it)');
  let b = el;
  if (el.tagName === 'BUTTON') {
    el.type = 'button'; el.hidden = true;
    if (o.quiet) el.dataset.mQuiet = '';
    Object.assign(el.dataset, { mComment: '', app: r.app, kind: r.kind, id: r.id, label: r.label });
    if (r.pin !== null && r.pin !== undefined && r.pin !== '') el.dataset.mPin = typeof r.pin === 'string' ? r.pin : JSON.stringify(r.pin);
    el.setAttribute('aria-label', buttonSaid(r.label));
    el.innerHTML = buttonInner();
  } else { el.insertAdjacentHTML('beforeend', buttonHtml(r)); b = el.lastElementChild; }
  const h = wire(b);
  return { button: b, record: r, update: (c) => apply(h, c), refresh: () => ask(h), destroy: () => { wired.delete(b); if (el !== b) b.remove(); } };
}
// The right-click menu on a marked record with no button of its own (public/context-menu.js): may this person comment on it? `ask` has
// umbrella put it to the app even for Sales Ops, who see everything: the app also knows which kinds and ids are records at all.
const may = maySee({ ask: async (q) => Object.keys((await call('POST', '/api/comments/counts', { ...q, ask: true })).counts || {}) });
// a press on any comment button opens the drawer, whoever drew it
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-m-comment]');
  if (!b || e.defaultPrevented) return;
  const rec = recFrom(b);
  if (!rec) return;
  e.preventDefault();
  openThreads({ ...rec, from: b });
});

/* ---------- the pin ---------- */
/**
 * Lights the element carrying data-pin="<the pin's key>" with the kit's glow (mJustAdded) and scrolls it into view. A page
 * that is still drawing is waited for (wait, ms). Resolves the element, or null when the page has no such spot.
 */
export function pinTo(pin, { wait = 4000 } = {}) {
  const sel = pinSelector(pin);
  if (!sel) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t0 = Date.now();
    const look = () => {
      const el = document.querySelector(sel);
      if (el) { mJustAdded(el, { scroll: true }); resolve(el); return; }
      if (Date.now() - t0 >= wait) { resolve(null); return; }
      setTimeout(look, 120);
    };
    look();
  });
}
// Show the spot: where the thread's link goes from here, then the glow. Another page is a load, so the pin waits in
// sessionStorage for the page that opens (arrive, below).
function goToSpot(t) {
  const plan = spotPlan(t.link, location.href);
  if (plan.how === 'none' || plan.how === 'glow') { pinTo(t.pin); return; }
  if (plan.how === 'hash') { location.hash = plan.hash; pinTo(t.pin, { wait: 6000 }); return; }
  // another site's storage can't be read from there: the pin goes in the address as ?mpin=<key>, which arrive() takes out again
  const to = new URL(plan.url), key = pinKey(t.pin);
  if (key && to.origin !== location.origin) to.searchParams.set('mpin', key);
  else { try { sessionStorage.setItem(PIN_KEY, JSON.stringify({ pin: t.pin, url: plan.url, at: Date.now() })); } catch { /* no storage: it just does not glow */ } }
  location.assign(to.href);
}
function arrive() {
  const here = new URL(location.href), mpin = here.searchParams.get('mpin');
  if (mpin) {   // came from another site's "Show the spot"
    here.searchParams.delete('mpin');
    try { history.replaceState(null, '', `${here.pathname}${here.search}${here.hash}`); } catch { /* the address keeps it: harmless */ }
    pinTo(mpin, { wait: 8000 });
    return;
  }
  let kept = null;
  try { kept = JSON.parse(sessionStorage.getItem(PIN_KEY) || 'null'); sessionStorage.removeItem(PIN_KEY); } catch { return; }
  if (!kept || Date.now() - kept.at > 20_000) return;
  const to = new URL(kept.url, location.href);
  if (to.origin === location.origin && to.pathname === location.pathname) pinTo(kept.pin, { wait: 8000 });
}

/* ---------- a pane of threads: the drawer's inside, and the threads page's one thread ---------- */
const DRAFTS = new Map();   // what was typed and not sent, by record, kept while the page lives
const draftsFor = (k) => DRAFTS.get(k) || DRAFTS.set(k, {}).get(k);

/**
 * cfg: { rec: { app, kind, id }, label, pin, href (the address a new thread keeps; the page's when there is none), focus (a thread to show), chrome (draws its head and close), single (a thread
 * to show alone: no new-thread box), onClose, onThread(thread) }.
 */
function makePane(host, cfg) {
  const rec = cfg.rec, single = cfg.single || null;
  const s = { threads: single ? [single] : [], hidden: 0, viewing: !!cfg.viewing, canWrite: true, showResolved: false, showOld: false, replying: new Set(), editing: null, confirm: null,
    busy: null, pick: null, loaded: !!single, error: '', said: null };
  const kept = draftsFor(single ? `thread:${single.id}` : recordKey(rec));
  const draft = (key) => (kept[key] ||= { body: '', mentions: [] });
  let who = {}, book = new Map(), list = [], timer = 0, saidTimer = 0, dead = false;

  const readOnly = () => !!viewAs || s.viewing || !s.canWrite;
  const label = () => cfg.label || s.threads[0]?.label || `${rec.kind} ${rec.id}`;
  const namesOf = (key) => namedIn(draft(key), list).map((e) => list.find((p) => p.email === e)?.name).filter(Boolean);
  const matchesOf = (key) => (s.pick && s.pick.box === key ? pickMatches(list, s.pick.q) : []);
  const box = (key, o = {}) => {
    const ms = matchesOf(key);
    return boxHtml({ key, draft: draft(key), busy: s.busy === key, named: namesOf(key), canName: list.length > 0, pickHtml: pickHtml(key, ms, s.pick?.i || 0), up: key === 'new:', ...o });
  };
  const ctx = () => ({ me: who.email, tz: who.tz || undefined, now: new Date(), people: book, readOnly: readOnly(), editing: s.editing, confirm: s.confirm, replying: s.replying, busy: !!s.busy, box, spot: single ? true : undefined });

  host.innerHTML = `${cfg.chrome ? '<div class="m-cmt__in">' : ''}${cfg.chrome ? '<div data-m="head"></div>' : ''}<div data-m="as"></div><div data-m="said"></div>`
    + `<div class="m-cmt__list m-scrollbar" data-m="list"></div>${single ? '' : '<div class="m-cmt__new" data-m="new"></div>'}${cfg.chrome ? '</div>' : ''}`;
  const part = (n) => host.querySelector(`[data-m="${n}"]`);

  // redrawing keeps what was being typed and where
  function keepFocus(fn) {
    const a = document.activeElement;
    const inside = a && host.contains(a);
    const boxKey = inside ? a.closest?.('[data-box]')?.dataset.box : null;
    const sel = boxKey && a.tagName === 'TEXTAREA' ? [a.selectionStart, a.selectionEnd] : null;
    const act = inside && !boxKey && a.dataset?.act ? { ...a.dataset } : null;
    fn();
    if (boxKey) { const t = host.querySelector(`[data-box="${CSS.escape(boxKey)}"] textarea`); if (t) { t.focus({ preventScroll: true }); if (sel) t.setSelectionRange(sel[0], sel[1]); } }
    else if (act) {
      const q = Object.entries({ act: act.act, thread: act.thread, comment: act.comment }).filter(([, v]) => v).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
      host.querySelector(`button${q}`)?.focus({ preventScroll: true });
    }
  }
  const drawHead = () => { const el = part('head'); if (el) el.innerHTML = headHtml({ eyebrow: `comments \u00b7 ${rec.app} \u00b7 ${rec.kind}`, title: label() }); };
  const drawAs = () => { part('as').innerHTML = readOnly() ? viewAsHtml(viewAs) : ''; };
  const drawSaid = () => { part('said').innerHTML = s.said ? `<p class="m-cmt__said m-cmt__said--${s.said.tone}" role="${s.said.tone === 'bad' ? 'alert' : 'status'}">${esc(s.said.text)}</p>` : ''; };
  const drawList = () => {
    const el = part('list');
    if (!s.loaded) { el.innerHTML = '<div class="m-skeleton" style="height:64px"></div><div class="m-skeleton" style="height:64px"></div>'; return; }
    if (s.error) { el.innerHTML = `<div class="m-band" role="alert">${esc(s.error)}</div>`; return; }
    el.innerHTML = listHtml({ threads: s.threads, hidden: s.hidden, showResolved: s.showResolved, showOld: s.showOld, single: !!single }, ctx());
  };
  const drawNew = () => {
    const el = part('new');
    if (!el) return;
    const some = s.threads.some((t) => isOpen(t) && standing(t).length);
    el.hidden = readOnly() || !s.loaded || !!s.error;
    el.innerHTML = el.hidden ? '' : box('new:', { ph: some ? 'Start another thread, or @name someone' : 'Comment, or @name someone', label: `A comment on ${label()}`, send: 'Comment', rows: 3 });
  };
  const paintAll = () => keepFocus(() => { drawHead(); drawAs(); drawSaid(); drawList(); drawNew(); });
  // typing redraws the picker and the footer of one box, never the box
  function paintBox(boxEl) {
    const key = boxEl.dataset.box, ta = boxEl.querySelector('textarea'), ms = matchesOf(key);
    boxEl.querySelector('[data-m="pick"]').innerHTML = pickHtml(key, ms, s.pick?.i || 0);
    boxEl.querySelector('[data-m="foot"]').innerHTML = footHtml({ draft: draft(key), busy: s.busy === key, named: namesOf(key), canName: list.length > 0, send: key === 'new:' ? 'Comment' : key.startsWith('edit:') ? 'Save' : 'Reply', cancel: key !== 'new:' });
    ta.setAttribute('aria-expanded', String(ms.length > 0));
    const id = `m-cmt-pick-${key.replace(/[^\w-]/g, '_')}`;
    if (ms.length) ta.setAttribute('aria-activedescendant', `${id}-${Math.min(s.pick.i, ms.length - 1)}`); else ta.removeAttribute('aria-activedescendant');
  }
  const say = (tone, text) => { s.said = text ? { tone, text } : null; clearTimeout(saidTimer); if (text) saidTimer = setTimeout(() => { s.said = null; if (!dead) keepFocus(drawSaid); }, 9000); };

  // what umbrella says of the record's threads
  function merge(t) {
    if (!t) return;
    const i = s.threads.findIndex((x) => x.id === t.id);
    if (i < 0) s.threads.push(t); else s.threads[i] = t;
    cfg.onThread?.(t);
  }
  async function load() {
    if (single) return;
    try {
      const q = new URLSearchParams({ app: rec.app, kind: rec.kind, id: rec.id });
      if (s.showOld) q.set('old', '1');
      const r = await call('GET', `/api/comments?${q}`);
      Object.assign(s, { threads: r.threads || [], hidden: r.hidden || 0, viewing: !!r.viewing, canWrite: r.canWrite !== false, error: '' });
    } catch (e) { s.error = e.message; }
    s.loaded = true;
    if (!dead) paintAll();
  }

  // a write: saved, merged, shown, the new words lit
  async function write(path, body, boxKey) {
    if (s.busy) return false;
    s.busy = boxKey || path; say('ok', '');
    keepFocus(() => { drawSaid(); drawList(); drawNew(); });
    let r;
    try { r = await call('POST', `/api/comments${path}`, body); } catch (e) {
      s.busy = null; say('bad', e.message);
      if (e.status === 404 || e.status === 409) await load(); else paintAll();
      if (boxKey) focusBox(boxKey);   // what was typed stays, and the cursor with it
      return false;
    }
    s.busy = null; s.pick = null; s.confirm = null;
    if (boxKey) delete kept[boxKey];
    if (boxKey?.startsWith('reply:')) s.replying.delete(boxKey.slice(6));
    if (boxKey?.startsWith('edit:')) s.editing = null;
    merge(r.thread);
    const failed = (r.mentions || []).filter((m) => m.status === 'failed');
    const sent = (r.mentions || []).filter((m) => m.status === 'sent');
    const nameOf = (e) => book.get(String(e).toLowerCase())?.name || e;
    if (failed.length) say('bad', `Saved. The email to ${failed.map((m) => nameOf(m.email)).join(', ')} did not go${failed[0].detail ? `: ${failed[0].detail}` : ''}. They have it in their bell.`);
    else if (sent.length) say('ok', `Emailed ${sent.map((m) => nameOf(m.email)).join(', ')}.`);
    paintAll();
    if (boxKey === 'new:') focusBox('new:');
    const lit = r.comment && host.querySelector(`[data-comment="${CSS.escape(String(r.comment))}"]`);
    if (lit) mJustAdded(lit, { scroll: true });
    document.dispatchEvent(new CustomEvent('mammoth:comments', { detail: { app: r.thread?.app, kind: r.thread?.kind, id: r.thread?.record, thread: r.thread } }));
    refreshCounts();
    return true;
  }
  function send(key) {
    const d = draft(key);
    if (!d.body.trim() || s.busy) return;
    const mentions = namedIn(d, list), i = key.indexOf(':'), kind = key.slice(0, i), id = key.slice(i + 1);
    if (kind === 'new') write('', { app: rec.app, kind: rec.kind, id: rec.id, label: label(), pin: cfg.pin ?? undefined, href: cfg.href || location.href, body: d.body, mentions }, key);
    else if (kind === 'reply') write('/reply', { thread: id, body: d.body, mentions }, key);
    else if (kind === 'edit') write('/edit', { comment: id, body: d.body, mentions }, key);
  }
  function cancel(key) {
    if (key.startsWith('reply:')) s.replying.delete(key.slice(6)); else if (key.startsWith('edit:')) { s.editing = null; delete kept[key]; }
    s.pick = null; keepFocus(drawList);
  }
  // the box is already drawn: focus it now (a frame later, a hidden tab never gets there)
  const focusBox = (key) => { const t = host.querySelector(`[data-box="${CSS.escape(key)}"] textarea`); if (t && !t.readOnly) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } };
  const comment = (id) => s.threads.flatMap((t) => t.comments).find((c) => c.id === id);

  function pickOne(boxEl, person) {
    const key = boxEl.dataset.box, ta = boxEl.querySelector('textarea'), d = draft(key);
    if (!s.pick || !person) return;
    const r = pickApply(d.body, s.pick, ta.selectionStart, person);
    d.body = r.body;
    if (!d.mentions.includes(person.email)) d.mentions.push(person.email);
    ta.value = d.body; s.pick = null; paintBox(boxEl);
    ta.focus({ preventScroll: true }); ta.setSelectionRange(r.caret, r.caret);
  }

  /* ---- events ---- */
  const onClick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !host.contains(b)) return;
    const a = b.dataset.act, boxEl = b.closest('[data-box]');
    if (a === 'close') cfg.onClose?.();
    else if (a === 'send' && boxEl) send(boxEl.dataset.box);
    else if (a === 'cancel' && boxEl) cancel(boxEl.dataset.box);
    else if (a === 'reply') { s.replying.add(b.dataset.thread); keepFocus(drawList); focusBox(`reply:${b.dataset.thread}`); }
    else if (a === 'edit') {
      const c = comment(b.dataset.comment);
      if (!c) return;
      s.editing = c.id; s.confirm = null;
      kept[`edit:${c.id}`] = { body: c.body, mentions: (c.mentions || []).map((m) => m.email) };
      keepFocus(drawList); focusBox(`edit:${c.id}`);
    }
    else if (a === 'ask') { s.confirm = b.dataset.comment; keepFocus(drawList); }
    else if (a === 'keep') { s.confirm = null; keepFocus(drawList); }
    else if (a === 'delete') write('/delete', { comment: b.dataset.comment });
    else if (a === 'resolve' || a === 'reopen') write(`/${a}`, { thread: b.dataset.thread });
    else if (a === 'resolved') { s.showResolved = !s.showResolved; keepFocus(drawList); }
    else if (a === 'old') { s.showOld = true; load(); }
    else if (a === 'spot') { const t = s.threads.find((x) => x.id === b.dataset.thread); if (t) { cfg.onClose?.(); goToSpot(t); } }
  };
  const onInput = (e) => {
    const ta = e.target, boxEl = ta.closest?.('[data-box]');
    if (!boxEl || ta.tagName !== 'TEXTAREA') return;
    const key = boxEl.dataset.box, d = draft(key);
    d.body = ta.value;
    const p = pickAt(d.body, ta.selectionStart), any = p && pickMatches(list, p.q).length;
    s.pick = any ? { box: key, at: p.at, q: p.q, i: s.pick?.box === key && s.pick.q === p.q ? s.pick.i : 0 } : null;
    paintBox(boxEl);
  };
  const onKey = (e) => {
    const ta = e.target, boxEl = ta.closest?.('[data-box]');
    if (!boxEl || ta.tagName !== 'TEXTAREA') return;
    const key = boxEl.dataset.box, ms = matchesOf(key);
    if (ms.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); s.pick.i = (s.pick.i + (e.key === 'ArrowDown' ? 1 : ms.length - 1)) % ms.length; paintBox(boxEl); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickOne(boxEl, ms[Math.min(s.pick.i, ms.length - 1)]); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); s.pick = null; paintBox(boxEl); return; }
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(key); return; }
    if (e.key === 'Escape' && key !== 'new:') { e.preventDefault(); e.stopPropagation(); cancel(key); }
  };
  const onDown = (e) => {
    const o = e.target.closest?.('.m-cmt__opt');
    if (!o) return;
    e.preventDefault();   // the box keeps its focus
    const boxEl = o.closest('[data-box]');
    if (boxEl) pickOne(boxEl, list.find((p) => p.email === o.dataset.email));
  };
  const onBlur = (e) => {
    const boxEl = e.target.closest?.('[data-box]');
    if (!boxEl || !s.pick || s.pick.box !== boxEl.dataset.box) return;
    setTimeout(() => { if (!dead && s.pick && s.pick.box === boxEl.dataset.box && !boxEl.contains(document.activeElement)) { s.pick = null; if (boxEl.isConnected) paintBox(boxEl); } }, 150);
  };
  host.addEventListener('click', onClick); host.addEventListener('input', onInput); host.addEventListener('keydown', onKey);
  host.addEventListener('mousedown', onDown); host.addEventListener('focusout', onBlur);

  const api = {
    threads: () => s.threads,
    viewChanged() { if (!dead) paintAll(); },
    // a fresher copy of the thread this pane shows alone (the threads page refreshed)
    update(t) { if (single && t && !dead) { s.threads = [t]; paintAll(); } },
    reload: load,
    destroy() { dead = true; clearInterval(timer); clearTimeout(saidTimer); panes.delete(api); host.removeEventListener('click', onClick); host.removeEventListener('input', onInput); host.removeEventListener('keydown', onKey); host.removeEventListener('mousedown', onDown); host.removeEventListener('focusout', onBlur); },
  };
  panes.add(api);
  paintAll();

  // who is here and who can be named, then the threads; the first look
  Promise.all([whoami(), everyone().catch(() => new Map()), single ? Promise.resolve() : load()]).then(([me, people]) => {
    if (dead) return;
    who = me || {}; book = people || new Map();
    list = nameable([...book.values()], { app: (single || rec).app, me: who.email });
    s.loaded = true;
    paintAll();
    const f = cfg.focus && s.threads.find((t) => t.id === String(cfg.focus));
    if (f) {
      if (!isOpen(f)) { s.showResolved = true; keepFocus(drawList); }
      const el = host.querySelector(`[data-thread="${CSS.escape(String(f.id))}"]`);
      if (el) mJustAdded(el, { scroll: true });
    }
    if (cfg.chrome) {
      const newBox = host.querySelector('[data-box="new:"] textarea');
      ((!s.threads.length || cfg.compose) && newBox ? newBox : host.querySelector('#m-cmt-title'))?.focus({ preventScroll: true });
    }
  });
  if (!single) timer = setInterval(() => { if (!document.hidden && !s.busy && !s.error) load(); }, POLL_MS);
  return api;
}

/* ---------- the drawer ---------- */
let drawer = null;
/**
 * The kit's drawer on a record's threads. o: { app, kind, id, label, pin? (the spot a new thread is pinned to), href? (the record's
 * own address, which a new thread keeps; the page's when left out), focus? (a thread to bring into view), from? (what to give the focus back to), compose? (start in the new-thread box, as the context menu's "Add a
 * comment" does), viewAs? }. Returns { el, close() }.
 */
export function openThreads(o = {}) {
  const rec = recordOf(o);
  if (!rec) throw new Error('openThreads needs { app, kind, id } (kind in lower case, id as the app names it)');
  if (o.viewAs !== undefined) commentsViewAs(o.viewAs);
  drawer?.close();
  const dlg = document.createElement('dialog');
  dlg.className = 'm-drawer m-cmt';
  dlg.setAttribute('aria-labelledby', 'm-cmt-title');
  document.body.append(dlg);
  const opener = o.from || document.activeElement;
  const pane = makePane(dlg, { rec, label: rec.label, pin: o.pin ?? rec.pin, href: o.href, focus: o.focus, compose: !!o.compose, chrome: true, onClose: () => dlg.close() });
  const api = { el: dlg, thread: o.focus ? String(o.focus) : null, close: () => dlg.close() };
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // the dimmed page beside it
  dlg.addEventListener('close', () => { pane.destroy(); dlg.remove(); if (drawer === api) drawer = null; if (opener?.isConnected) opener.focus?.({ preventScroll: true }); });
  dlg.showModal();
  drawer = api;
  return api;
}
// the page has the kit's comments: the context menu (public/context-menu.js) opens the drawer from here, and hides "Add a comment" while the page is read only
window.mammoth = Object.assign(window.mammoth || {}, { comments: { open: openThreads, readOnly: () => !!viewAs, may, linked } });
let opening = null;   // the thread being opened: { id, done }
/** Opens the drawer on a thread by its number (what c=<id> in a link is), on the record it is on. Resolves the drawer, or null. */
export function openThread(id) {
  const n = String(id);
  if (drawer?.thread === n) return Promise.resolve(drawer);
  if (opening?.id === n) return opening.done;   // asked for twice (the address and the app's own link reader): once is enough
  const done = threadDrawer(n).finally(() => { if (opening?.done === done) opening = null; });
  opening = { id: n, done };
  return done;
}
async function threadDrawer(id) {
  let t;
  try { t = (await call('GET', `/api/comments/thread?id=${encodeURIComponent(id)}`)).thread; } catch (e) {
    note(e.status === 404 || e.status === 403 ? 'That comment isn\u2019t here. It may have been deleted, or it is on something you can\u2019t see.' : e.message, { tone: 'bad' });
    return null;
  }
  const d = openThreads({ app: t.app, kind: t.kind, id: t.record, label: t.label, pin: t.pin, focus: t.id });
  if (t.pin) pinTo(t.pin, { wait: 3000 });
  return d;
}

/* ---------- the bell, and an address with c= ---------- */
let mounted = null;   // the threads page, when this page is it: a thread is opened in its list, not in a drawer over it
const showThread = (id) => (mounted ? mounted.show(id) : openThread(id));
// a bell line that points at a thread of this site opens it here (another app's page opens it on arrival)
function onBell(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.composedPath().find((n) => n instanceof Element && n.matches?.('a[href]') && n.closest?.('.bellm'));
  if (!a) return;
  const id = threadIdIn(a.href);
  let u = null;
  try { u = new URL(a.href); } catch { return; }
  if (!id || u.origin !== location.origin) return;
  e.preventDefault();   // the header closes its menu itself once the click has gone through
  showThread(id);
}
const appHere = () => document.querySelector('mammoth-header')?.getAttribute('app') || '';
let seen = '';   // the address's "#" a thread was opened from as this file loaded
function onHash() {
  const id = arrivingThread(location.href, appHere());
  if (!id) return;
  seen = location.hash;
  if (mounted || drawer?.thread !== id) showThread(id);
}
// A link's thread, handed over by bindShare (src/share.js) before it takes the words out of the address, so it opens whichever loaded
// first. An address this file has read itself is not opened again, unless the link was pasted anew.
function linked(t) {
  if (!t || !/^\d{1,15}$/.test(String(t.id)) || (t.hash === seen && !t.pasted)) return;
  showThread(String(t.id));
}
// one handed over before this file had loaded (bindShare, or the header as the page began). Half a minute at most: a page that only
// loads its comments later on doesn't open an old link's thread then
function waiting() {
  const t = window.mammoth.thread;
  delete window.mammoth.thread;
  if (t && Date.now() - t.at < 30_000) linked(t);
}
document.addEventListener('click', onBell, true);
addEventListener('hashchange', onHash);
setTimeout(() => { arrive(); onHash(); waiting(); }, 0);

/* ---------- my threads ---------- */
/**
 * "My threads" in host: every thread the person wrote in or was named in, on the kit's rail (search, grouped by app, a check
 * on the resolved ones, a tag on those naming them), the thread open beside it. State, Naming you and App filter from the
 * column heads. On a phone the rail is the list and the thread is the row's own page. Returns { reload(), show(id), destroy() }.
 */
export function threadsPage(host, o = {}) {
  const st = { threads: [], hidden: 0, viewing: false, filters: { ...DEFAULT_FILTERS }, current: threadIdIn(location.href), showOld: false, loaded: false, error: '' };
  let rail = null, pane = null, built = false, dead = false;
  host.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';

  const shown = () => applyFilters(st.threads, st.filters).sort(byChange);
  const filterHead = (col) => colButton({ key: col.key, label: col.label, on: isOn(st.filters[col.key]) }).replace('aria-label="Sort and filter ', 'aria-label="Filter ').replace('title="Sort and filter"', 'title="Filter"');
  function drawHeads() {
    const el = host.querySelector('[data-m="heads"]');
    if (!el) return;
    el.innerHTML = THREAD_COLUMNS.map((col) => `<div class="m-thr__col"><span class="m-label">${esc(col.label)}</span>${filterHead(col)}</div>`).join('')
      + `<span class="m-thr__n m-figure" role="status">${shown().length} of ${st.threads.length}</span>`
      + (filtersOn(st.filters) ? '<button type="button" class="m-link" data-thr="clear">clear filters</button>' : '')
      + (st.hidden && !st.showOld ? `<span class="m-thr__old">${st.hidden} resolved thread${st.hidden === 1 ? '' : 's'} untouched for six months ${st.hidden === 1 ? 'is' : 'are'} hidden. <button type="button" class="m-link" data-thr="old">Show ${st.hidden === 1 ? 'it' : 'them'}</button></span>` : '');
  }
  function select(id, { replace = true } = {}) {
    st.current = id ? String(id) : null;
    if (replace && id) history.replaceState(null, '', `${location.pathname}${location.search}#c=${encodeURIComponent(id)}`);
    drawDetail();
  }
  function drawRail() {
    const rows = shown(), items = rows.map(threadItem);
    if (st.current && !items.some((x) => x.id === st.current)) st.current = null;
    if (!st.current && items.length && !matchMedia('(max-width: 720px)').matches) st.current = items[0].id;
    if (rail) rail.set({ items, current: st.current });
    else rail = railMount(host.querySelector('.m-rail'), {
      app: o.app || 'umbrella', id: 'threads', title: 'my threads', noun: ['thread', 'threads'], items, current: st.current,
      groupMeta: (g, rs) => { const n = rs.filter((r) => r.tag).length; return n ? `${n} naming you` : ''; },
      page: !!st.current && !!threadIdIn(location.href), onOpen: (it) => select(it.id),
    });
    drawHeads();
  }
  function drawDetail() {
    pane?.destroy(); pane = null;
    const t = st.threads.find((x) => x.id === st.current), el = host.querySelector('[data-m="detail"]');
    if (!el) return;
    if (!t) { el.innerHTML = '<div class="m-empty"><span class="m-empty__title">no thread open</span>Pick one from the list.</div>'; return; }
    el.innerHTML = `<div class="m-thr__head"><span class="m-label m-thr__where">${mark(t.app, { size: 14, label: false })} ${esc(t.app)} \u00b7 ${esc(t.kind)}</span><h2 class="m-detail__title">${esc(t.label || `${t.kind} ${t.record}`)}</h2></div><div data-m="thread"></div>`;
    pane = makePane(el.querySelector('[data-m="thread"]'), {
      rec: { app: t.app, kind: t.kind, id: t.record }, single: t, viewing: st.viewing,
      onThread: (x) => { const i = st.threads.findIndex((y) => y.id === x.id); if (i >= 0) st.threads[i] = x; if (rail) { rail.set({ items: shown().map(threadItem), current: st.current }); drawHeads(); } },
    });
  }
  function build() {
    built = true;
    host.innerHTML = '<div class="m-thr"><div class="m-thr__heads" data-m="heads" role="group" aria-label="Filter the threads"></div>'
      + '<div class="m-railed"><div class="m-railed__main"><div class="m-detail"><button type="button" class="m-detail__back" data-rail-back>my threads</button><div data-m="detail"></div></div></div><aside class="m-rail"></aside></div></div>';
    host.querySelector('[data-m="heads"]').addEventListener('click', (e) => {
      const clear = e.target.closest('[data-thr="clear"]'), old = e.target.closest('[data-thr="old"]'), b = e.target.closest('[data-colmenu]');
      if (clear) { st.filters = {}; drawRail(); drawDetail(); }
      else if (old) { st.showOld = true; reload(); }
      else if (b) {
        const col = THREAD_COLUMNS.find((c) => c.key === b.dataset.colmenu);
        openColMenu(b, { label: col.label, kind: 'text', sortable: false, values: columnValues(st.threads, col), filter: st.filters[col.key],
          onFilter: (f) => { if (isOn(f)) st.filters[col.key] = f; else delete st.filters[col.key]; drawRail(); drawDetail(); } });
      }
    });
  }
  function draw() {
    if (st.error) { host.innerHTML = `<div class="m-band" role="alert">${esc(st.error)}</div>`; built = false; return; }
    if (!st.threads.length && !st.hidden) {
      host.innerHTML = '<div class="m-card"><div class="m-empty"><span class="m-empty__title">no threads yet</span>A comment button on a store, an order or a lead starts one. The threads you write in, or are named in, are here.</div></div>';
      built = false; return;
    }
    // an address that points at a thread the opening filter would hide shows it all
    if (!built && st.current && st.threads.some((t) => t.id === st.current) && !shown().some((t) => t.id === st.current)) st.filters = {};
    if (!built) build();
    drawRail(); drawDetail();
  }
  async function reload() {
    try {
      const r = await call('GET', `/api/comments/mine?state=all${st.showOld ? '&old=1' : ''}`);
      Object.assign(st, { threads: r.threads || [], hidden: r.hidden || 0, viewing: !!r.viewing, error: '' });
    } catch (e) { st.error = e.message; }
    st.loaded = true;
    if (dead) return;
    const was = st.current;
    if (built && !st.error && (st.threads.length || st.hidden)) {
      drawRail();   // a refresh leaves the open thread, and what is typed in it, where it is
      const cur = st.threads.find((x) => x.id === st.current);
      if (pane && cur && st.current === was) pane.update(cur); else drawDetail();
      return;
    }
    draw();
  }
  // a thread asked for by number (a bell line, an address with c=): in the list, whatever the filters, or after a refresh
  function show(id) {
    const at = () => st.threads.find((t) => t.id === String(id));
    const go = () => {
      if (!shown().some((t) => t.id === String(id))) st.filters = {};
      st.current = String(id);
      drawRail(); drawDetail(); rail?.page(true);
    };
    if (at()) go(); else reload().then(() => { if (at()) go(); else note('That comment isn\u2019t here. It may have been deleted, or it is on something you can\u2019t see.', { tone: 'bad' }); });
  }
  const onShow = () => { if (!document.hidden && !dead) reload(); };
  document.addEventListener('visibilitychange', onShow);
  const me = { reload, show, destroy() { dead = true; if (mounted === me) mounted = null; pane?.destroy(); document.removeEventListener('visibilitychange', onShow); } };
  mounted = me;
  reload();
  return me;
}

if (typeof window !== 'undefined') window.mammothComments = { commentButton, commentButtons, openThreads, openThread, commentsViewAs, pinTo, threadsPage, buttonHtml };
