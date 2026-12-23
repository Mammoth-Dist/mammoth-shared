// The kit's comments, the half that is plain data in and text out (Jared, Dec 16; docs/comments.md). One place keeps every
// app's comments (umbrella, /api/comments, docs/comments.md there); this file is what a page needs to show them: the count
// button and its badge, a thread as markup, the @mention picker's arithmetic, what a link's thread and spot do, and the
// "my threads" filters and rows. public/comments.js draws it, calls umbrella and wires the events. Nothing here touches a
// page, so test/comments.test.js runs it in node. The thread rules are build's (Dec 16): replies, resolve and reopen, the
// author edits, the author or an admin deletes, 4,000 characters, plain text with @Name.
import { icon } from './icons.js';
import { face } from './face.js';
import { ago } from './format.js';
import { passes, isOn } from './table.js';

export const LIMITS = Object.freeze({ body: 4000, mentions: 10, ids: 500, may: 200, pin: 200 });
export const KIND = /^[a-z][a-z0-9_-]{0,31}$/;
export const RECORD_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lower = (s) => String(s ?? '').trim().toLowerCase();
const num = (v) => { const x = Math.floor(Number(v)); return Number.isFinite(x) && x > 0 ? x : 0; };
const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const nameOf = (u) => (u ? u.name || String(u.email || '').split('@')[0] || 'someone' : 'someone');

/** A record as the page names it: { app, kind, id } with the label it is called, or null when it is not a record umbrella would take. */
export function recordOf(o) {
  if (!o || typeof o !== 'object') return null;
  const app = String(o.app ?? ''), kind = String(o.kind ?? ''), id = String(o.id ?? '');
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(app) || !KIND.test(kind) || !RECORD_ID.test(id)) return null;
  return { app, kind, id, label: String(o.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 160), pin: o.pin ?? null };
}
export const recordKey = (r) => `${r.app}\n${r.kind}\n${r.id}`;

/* ---------- the button and its badge ---------- */

/** What umbrella counted for a record, as the badge reads it: open threads, those naming this person, resolved ones. */
export function badge(c = {}) {
  const open = num(c.open), named = Math.min(num(c.named), open);
  return { open, named, resolved: num(c.resolved), shown: open > 0, text: open > 99 ? '99+' : String(open) };
}
/** The button's name for a screen reader. */
export function buttonSaid(label, c) {
  const b = badge(c), on = String(label || 'this').trim() || 'this';
  return b.open ? `Comments on ${on}: ${b.open} open${b.named ? `, ${b.named} naming you` : ''}` : `Comment on ${on}`;
}
/** The words the button's tooltip card shows (data-tip: kit.css draws it; data-m-info would swallow the press). */
export function buttonTip(c) {
  const b = badge(c);
  if (!b.open) return b.resolved ? `${b.resolved} resolved` : 'Comment';
  return `${b.open} open thread${b.open === 1 ? '' : 's'}${b.named ? `, ${b.named} naming you` : ''}`;
}
/** The button's classes: the badge is quiet for open threads and filled, marked "@", when one names this person. */
export const buttonClass = (c) => `m-cmt-btn${badge(c).shown ? ' m-cmt-btn--open' : ''}${badge(c).named ? ' m-cmt-btn--named' : ''}`;
/** The button's inside: the comment icon and the badge (empty, so hidden, with no open thread). */
export const buttonInner = (c) => `${icon('comment', { size: 16 })}<span class="m-cmt-btn__n" aria-hidden="true">${esc(badge(c).shown ? badge(c).text : '')}</span>`;
/**
 * A comment button as markup, hidden until umbrella says this person may see the record (commentButtons() draws it and
 * asks for every one on the page in one call). counts: { open, resolved, named }, or leave it out.
 * quiet: a small count shown only where an open thread exists (muted icon and number); with none it is not drawn but stays on
 * the record, so the right-click menu's "Add a comment" still has the record to open (docs/comments.md "A count, not a button").
 */
export function buttonHtml(o = {}) {
  const r = recordOf(o);
  if (!r) return '';
  const c = o.counts, has = c && typeof c === 'object';
  const pin = r.pin === null || r.pin === undefined || r.pin === '' ? '' : ` data-m-pin="${esc(typeof r.pin === 'string' ? r.pin : JSON.stringify(r.pin))}"`;
  const quiet = o.quiet ? ' data-m-quiet' : '';
  return `<button type="button" class="${buttonClass(c)}${o.quiet ? ' m-cmt-btn--quiet' : ''}" data-m-comment${quiet} data-app="${esc(r.app)}" data-kind="${esc(r.kind)}" data-id="${esc(r.id)}" data-label="${esc(r.label)}"${pin}`
    + ` aria-label="${esc(buttonSaid(r.label, c))}" data-tip="${esc(buttonTip(c))}"${has ? '' : ' hidden'}>${buttonInner(c)}</button>`;
}

/* ---------- a link's thread and spot ---------- */

/** The words of an address's hash ("#team&rep=drew&c=12"): { team: '', rep: 'drew', c: '12' }. The first of a word wins. */
export function hashWords(hash) {
  const out = {};
  for (const w of String(hash ?? '').replace(/^#/, '').split('&')) {
    if (!w) continue;
    const i = w.indexOf('=');
    const k = i < 0 ? w : w.slice(0, i);
    let v = i < 0 ? '' : w.slice(i + 1);
    try { v = decodeURIComponent(v); } catch { /* left as it came */ }
    if (!(k in out)) out[k] = v;
  }
  return out;
}
/** The thread an address points at (c=<id> in its hash), or null. Takes a whole address or just a hash. */
export function threadIdIn(address) {
  const s = String(address ?? '');
  const i = s.indexOf('#');
  if (i < 0) return null;
  const c = hashWords(s.slice(i)).c;
  return /^\d{1,15}$/.test(c || '') ? c : null;
}
/**
 * The thread a page opens as it arrives at an address, or null. build's links from before Dec 17 (#at=items&sel=item:5&c=7) carry the
 * number build gave the thread, not umbrella's: build asks for those itself, and the kit would open someone else's thread.
 */
export const arrivingThread = (address, app) => (app === 'build' && /#at=/.test(String(address ?? '')) ? null : threadIdIn(address));
// an address without the thread in its hash (so going to a spot does not open the thread again)
function withoutThread(u) {
  const words = u.hash.replace(/^#/, '').split('&').filter((w) => w && !/^c=/.test(w));
  return { hash: words.length ? `#${words.join('&')}` : '', url: `${u.origin}${u.pathname}${u.search}${words.length ? `#${words.join('&')}` : ''}` };
}
/**
 * What pressing "Show the spot" does with a thread's link, from where the person is now: { how: 'none' } (no usable link),
 * 'glow' (this is the place: light the pin), 'hash' (the same page, another view: set the hash, then light it), or 'load'
 * (another page or another app: go there, then light it). The thread's own c= is dropped, so arriving does not open it again.
 */
export function spotPlan(link, here) {
  if (!link) return { how: 'none' };
  let a, b;
  try { a = new URL(link, here); b = new URL(here); } catch { return { how: 'none' }; }
  if (!/^https?:$/.test(a.protocol)) return { how: 'none' };
  const to = withoutThread(a);
  if (a.origin !== b.origin) return { how: 'load', url: to.url };
  if (a.pathname === b.pathname && a.search === b.search) {
    const same = withoutThread(b).hash === to.hash;
    return same ? { how: 'glow' } : { how: 'hash', hash: to.hash || '#', url: to.url };
  }
  return { how: 'load', url: to.url };
}
/** A pin's key: the text itself, or the pin / id / key of a small object; null when it names nothing. */
export function pinKey(pin) {
  if (typeof pin === 'string') return pin.trim().slice(0, LIMITS.pin) || null;
  if (pin && typeof pin === 'object') for (const k of ['pin', 'id', 'key']) if (typeof pin[k] === 'string' && pin[k].trim()) return pin[k].trim().slice(0, LIMITS.pin);
  return null;
}
/** The selector for the element a pin lights: the one carrying data-pin="<key>" (the link grabber's word). */
export function pinSelector(pin) {
  const k = pinKey(pin);
  return k ? `[data-pin="${k.replace(/["\\]/g, '\\$&')}"]` : null;
}

/* ---------- who may see a record, for the right-click menu ---------- */
/**
 * May this person comment on a record that has no button of its own? ask({ app, kind, ids }) resolves the ids umbrella says they see.
 * Returns may(record, beside): true or false where it is known, else a promise of it. The first ask of a kind takes the other
 * records of that kind on the page with it (beside, 200 at most: one ask of the app), so the next right-click knows at once. An answer
 * is kept five minutes; umbrella still checks when the comment is written. No answer is a no, and is asked again next time.
 */
export function maySee({ ask, now = () => Date.now(), keep = 5 * 60_000 }) {
  const kept = new Map();   // recordKey -> { at, ok } or { wait }
  const known = (r) => { const e = kept.get(recordKey(r)); return e && (e.wait || now() - e.at < keep) ? e : null; };
  return (rec, beside = []) => {
    const e = known(rec);
    if (e) return e.wait || e.ok;
    const others = beside.filter((r) => r.app === rec.app && r.kind === rec.kind && !known(r)).map((r) => r.id);
    const ids = [...new Set([rec.id, ...others])].slice(0, LIMITS.may), keyOf = (id) => recordKey({ ...rec, id });
    const said = Promise.resolve(ask({ app: rec.app, kind: rec.kind, ids })).then((seen) => {
      const yes = new Set(seen);
      for (const id of ids) kept.set(keyOf(id), { at: now(), ok: yes.has(id) });
      return yes;
    }).catch(() => { for (const id of ids) kept.delete(keyOf(id)); return new Set(); });
    for (const id of ids) kept.set(keyOf(id), { wait: said.then((yes) => yes.has(id)) });
    return kept.get(keyOf(rec.id)).wait;
  };
}

/* ---------- people, and who can be named ---------- */

/** People who can be named on a record in this app: on the list and active, not the writer, and Sales Ops or in the app and not switched off. Umbrella still checks each can see the record. */
export function nameable(people, { app, me = '' } = {}) {
  const self = lower(me);
  return [...(people || [])]
    .filter((p) => p && p.email && p.active !== false && lower(p.email) !== self && (p.owner || (p.roles?.[app] && !p.off?.[app])))
    .map((p) => ({ email: lower(p.email), name: p.name || String(p.email).split('@')[0], role: p.roles?.[app] || (p.owner ? 'sales ops' : ''), picture: p.picture || null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
// "@" and the start of a name, in reach of the caret: two words at most
export const PICKING = /(?:^|[\s(])@([A-Za-z][\w.'-]*(?: [\w.'-]*)?)?$/;
/** The name being picked as "@" and its first letters are typed at the caret: { at, q }, or null. at is where the "@" is. */
export function pickAt(body, caret) {
  const text = String(body ?? '');
  const head = text.slice(0, caret === undefined || caret === null ? text.length : caret);
  const m = PICKING.exec(head);
  if (!m) return null;
  const q = m[1] || '';
  return { at: head.length - q.length - 1, q };
}
/** The people a typed start matches: names that begin with it first, then those that hold it (or, from three letters, an address); six at most. */
export function pickMatches(list, q, limit = 6) {
  const n = norm(q);
  const starts = [], holds = [];
  for (const p of list || []) {
    const name = norm(p.name);
    if (!n || name.startsWith(n) || name.split(' ').some((w) => w.startsWith(n))) starts.push(p);
    else if (name.includes(n) || (n.length >= 3 && lower(p.email).includes(n))) holds.push(p);   // an address only for three letters or more: one letter would match nearly everyone
  }
  return [...starts, ...holds].slice(0, limit);
}
/** "@Name " put where the typing was, and where the caret goes after it. */
export function pickApply(body, pick, caret, person) {
  const text = String(body ?? ''), put = `@${person.name} `;
  const to = caret === undefined || caret === null ? text.length : caret;
  return { body: text.slice(0, pick.at) + put + text.slice(to), caret: pick.at + put.length };
}
/** The addresses a draft still names: picked, and "@Name" still in its words; ten at most. */
export function namedIn(draft, list) {
  const body = String(draft?.body ?? '');
  const out = [];
  for (const email of draft?.mentions || []) {
    const p = (list || []).find((x) => lower(x.email) === lower(email));
    if (p && body.includes(`@${p.name}`) && !out.includes(lower(email))) out.push(lower(email));
  }
  return out.slice(0, LIMITS.mentions);
}
/** A comment's words as markup: escaped, each "@Name" it names marked. */
export function wordsHtml(body, mentions = []) {
  const text = String(body ?? '');
  const names = [...new Set((mentions || []).map((m) => m && m.name).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!names.length) return esc(text);
  const re = new RegExp(`(@(?:${names.map(reEsc).join('|')}))`, 'g');
  return text.split(re).map((part, k) => (k % 2 ? `<mark class="m-cmt__at">${esc(part)}</mark>` : esc(part))).join('');
}

/* ---------- a thread as markup ---------- */

const cross = icon('close', { size: 16 });
const personOf = (u, people) => people?.get?.(lower(u?.email)) || u || {};
const faceOf = (u, people, size = 28) => { const p = personOf(u, people); return face({ name: p.name || u?.name, email: u?.email, picture: p.picture }, { size, label: false }); };
/** The comments of a thread that still stand (a deleted one's words are gone). */
export const standing = (t) => (t?.comments || []).filter((c) => !c.deleted);
export const isOpen = (t) => t?.state !== 'resolved';

/**
 * One textarea with its footer, as a box: key names it (new:<thread>, reply:<id>, edit:<id>). o: { key, draft: { body, mentions },
 * ph, label, send, cancel (a cancel link), busy, rows }. The picker and the footer are drawn apart (pickHtml, footHtml) so typing
 * redraws those two and never the box.
 */
export function boxHtml(o) {
  const d = o.draft || { body: '', mentions: [] };
  const area = `<textarea class="m-input m-cmt__ta" rows="${o.rows || 3}" maxlength="${LIMITS.body}" placeholder="${esc(o.ph || '')}" aria-label="${esc(o.label || 'A comment')}"`
    + `${o.busy ? ' readonly aria-busy="true"' : ''} role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${esc(`m-cmt-pick-${o.key.replace(/[^\w-]/g, '_')}`)}">${esc(d.body)}</textarea>`;
  // the picker opens downward from the box, or upward (up: the box at the foot of the drawer has no room below it)
  const pick = `<div class="m-cmt__pickhost${o.up ? ' m-cmt__pickhost--up' : ''}" data-m="pick">${o.pickHtml || ''}</div>`;
  return `<div class="m-cmt__box" data-box="${esc(o.key)}">${o.up ? pick + area : area + pick}<div class="m-cmt__foot" data-m="foot">${footHtml(o)}</div></div>`;
}
/** The names being offered while "@" is typed, as a list box. active: the one lit. */
export function pickHtml(key, matches, active = 0) {
  if (!matches?.length) return '';
  const id = `m-cmt-pick-${key.replace(/[^\w-]/g, '_')}`;
  return `<ul class="m-cmt__pick m-pop" role="listbox" id="${esc(id)}" aria-label="People to name">${matches.map((p, k) => (
    `<li class="m-cmt__opt" role="option" id="${esc(`${id}-${k}`)}" data-email="${esc(p.email)}" aria-selected="${k === active}">${faceOf(p, null, 20)}<span class="m-cmt__optn">${esc(p.name)}</span><span class="m-cmt__optr">${esc(p.role || '')}</span></li>`)).join('')}</ul>`;
}
/** A box's footer: who it names (or the hint), cancel, and the send button (off until there are words, and while saving). */
export function footHtml(o) {
  const d = o.draft || { body: '', mentions: [] }, ready = d.body.trim().length > 0 && !o.busy;
  const named = (o.named || []).map(esc);
  return `<span class="m-cmt__named" aria-live="polite">${named.length ? `Naming <b>${named.join(', ')}</b>: they hear of it.` : (o.canName === false ? '' : '<span class="m-cmt__hint">@ names someone, and they hear of it</span>')}</span>`
    + `${o.cancel ? '<button type="button" class="m-link m-cmt__cancel" data-act="cancel">cancel</button>' : ''}`
    + `<button type="button" class="m-btn m-btn--primary m-btn--sm" data-act="send"${ready ? '' : ' disabled'}>${o.busy ? 'Saving' : esc(o.send || 'Comment')}</button>`;
}

/**
 * One comment. ctx: { me, tz, now, people (a Map by address), readOnly, editing (a comment id), confirm (a comment id), drafts,
 * busy, box(key, o) -> markup for an edit box }.
 */
export function commentHtml(c, t, ctx = {}) {
  const editing = ctx.editing === c.id, sure = ctx.confirm === c.id, ro = !!ctx.readOnly;
  const edit = !ro && !editing && !sure && c.can?.edit ? `<button type="button" class="m-link m-cmt__act" data-act="edit" data-comment="${esc(c.id)}">edit</button>` : '';
  const del = ro || editing || !c.can?.delete ? ''
    : sure ? `<span class="m-cmt__sure">delete it? <button type="button" class="m-link m-cmt__act m-cmt__act--bad" data-act="delete" data-comment="${esc(c.id)}">delete</button> <button type="button" class="m-link m-cmt__act" data-act="keep">keep</button></span>`
      : `<button type="button" class="m-link m-cmt__act" data-act="ask" data-comment="${esc(c.id)}">delete</button>`;
  const you = ctx.me && lower(c.author?.email) === lower(ctx.me);
  const body = editing && ctx.box ? ctx.box(`edit:${c.id}`, { ph: 'Your comment', label: 'Edit your comment', send: 'Save', cancel: true, rows: 3 }) : `<p class="m-cmt__p">${wordsHtml(c.body, c.mentions)}</p>`;
  return `<div class="m-cmt__c" data-comment="${esc(c.id)}">${faceOf(c.author, ctx.people)}<div class="m-cmt__b">`
    + `<div class="m-cmt__h"><b>${esc(you ? 'You' : nameOf(c.author))}</b><span class="m-cmt__t">${esc(ago(c.at, { tz: ctx.tz, now: ctx.now }))}${c.edited ? ' \u00b7 edited' : ''}</span>${edit}${del}</div>${body}</div></div>`;
}
/**
 * One thread: its comments, who resolved it, the spot, and its reply box or its two actions. Read only (View as, or an app
 * that says so) leaves out every control but the spot. ctx as commentHtml, plus replying (a Set of thread ids) and box().
 */
export function threadHtml(t, ctx = {}) {
  const open = isOpen(t), ro = !!ctx.readOnly, replying = ctx.replying?.has?.(t.id);
  const live = standing(t);
  if (!live.length) return '';
  const spot = t.link && ctx.spot !== false && (t.pin || ctx.spot === true) ? `<button type="button" class="m-link m-cmt__spot" data-act="spot" data-thread="${esc(t.id)}">${esc(pinKey(t.pin) ? 'Show the spot' : 'Go to the record')}</button>` : '';
  const acts = ro ? spot : replying ? '' : `<button type="button" class="m-link m-cmt__act" data-act="reply" data-thread="${esc(t.id)}">reply</button>`
    + `<button type="button" class="m-link m-cmt__act" data-act="${open ? 'resolve' : 'reopen'}" data-thread="${esc(t.id)}"${ctx.busy ? ' disabled' : ''}>${open ? 'resolve' : 'open again'}</button>${spot}`;
  return `<article class="m-cmt__thread${open ? '' : ' m-cmt__thread--done'}" data-thread="${esc(t.id)}" aria-label="A thread started by ${esc(nameOf(t.started_by))}">`
    + `${t.named && open ? '<span class="m-tag m-tag--navy m-cmt__names">names you</span>' : ''}`
    + live.map((c) => commentHtml(c, t, ctx)).join('')
    + (open ? '' : `<p class="m-cmt__done">Resolved by ${esc(t.resolved_by && ctx.me && lower(t.resolved_by.email) === lower(ctx.me) ? 'you' : nameOf(t.resolved_by))}, ${esc(ago(t.resolved_at, { tz: ctx.tz, now: ctx.now }))}</p>`)
    + (replying && !ro && ctx.box ? ctx.box(`reply:${t.id}`, { ph: 'Reply, or @name someone', label: 'Your reply', send: 'Reply', cancel: true, rows: 2 }) : `<div class="m-cmt__acts">${acts}</div>`)
    + '</article>';
}
/**
 * A record's threads for the drawer: open ones oldest first (as a conversation reads), the resolved ones folded behind "show
 * N resolved", and the old ones hidden. s: { threads, hidden, showResolved, showOld, single }.
 */
export function listHtml(s, ctx = {}) {
  const live = (s.threads || []).filter((t) => standing(t).length);
  const byStart = (a, b) => String(a.started_at).localeCompare(String(b.started_at));
  if (s.single) return live.map((t) => threadHtml(t, ctx)).join('');
  const open = live.filter(isOpen).sort(byStart), done = live.filter((t) => !isOpen(t)).sort(byStart);
  const out = open.map((t) => threadHtml(t, ctx));
  if (!live.length) out.push(`<p class="m-cmt__none">${ctx.readOnly ? 'Nothing said here.' : 'Nothing said here yet. Start a thread below: name someone with @ and they hear of it.'}</p>`);
  else if (!open.length) out.push('<p class="m-cmt__none">Every thread here is resolved.</p>');
  if (done.length) out.push(`<button type="button" class="m-link m-cmt__toggle" data-act="resolved" aria-expanded="${!!s.showResolved}">${s.showResolved ? 'hide' : 'show'} ${done.length} resolved</button>`);
  if (s.showResolved) out.push(...done.map((t) => threadHtml(t, ctx)));
  if (s.hidden && !s.showOld) out.push(`<p class="m-cmt__none">${s.hidden} resolved thread${s.hidden === 1 ? '' : 's'} untouched for six months ${s.hidden === 1 ? 'is' : 'are'} hidden. <button type="button" class="m-link" data-act="old">Show ${s.hidden === 1 ? 'it' : 'them'}</button></p>`);
  return out.join('');
}
/** The drawer's head: what it is (app and kind), the record's name, and the close button. */
export function headHtml({ eyebrow = 'comments', title = '' } = {}) {
  return `<div class="m-cmt__head"><div class="m-cmt__ttl"><span class="m-label">${esc(eyebrow)}</span><h2 class="m-cmt__title" id="m-cmt-title" tabindex="-1">${esc(title)}</h2></div>`
    + `<button type="button" class="m-cmt__x" data-act="close" aria-label="Close the comments">${cross}</button></div>`;
}
/** The line that says nothing is written: View as, or a server that says so. who is the name viewed, or empty. */
export function viewAsHtml(who) {
  return `<p class="m-cmt__as" role="status">${icon('eye', { size: 16 })}<span>${who ? `Viewing as <b>${esc(who)}</b>` : 'Viewing as someone else'}: comments are read only.</span></p>`;
}

/* ---------- my threads ---------- */

/** The three columns the page filters by, in the column-header style: each thread has one value in each. */
export const THREAD_COLUMNS = Object.freeze([
  Object.freeze({ key: 'state', label: 'State', of: (t) => (isOpen(t) ? 'Open' : 'Resolved'), order: ['Open', 'Resolved'] }),
  Object.freeze({ key: 'named', label: 'Naming you', of: (t) => (t.named && isOpen(t) ? 'Yes' : 'No'), order: ['Yes', 'No'] }),
  Object.freeze({ key: 'app', label: 'App', of: (t) => t.app, order: null }),
]);
/** The page opens on the open threads. */
export const DEFAULT_FILTERS = Object.freeze({ state: Object.freeze({ keep: ['Open'] }) });
/** A column's values, each with how many threads hold it (over every thread, so a menu always lists what there is). */
export function columnValues(threads, col) {
  const n = new Map();
  for (const t of threads || []) { const v = col.of(t); n.set(v, (n.get(v) || 0) + 1); }
  const order = col.order || [...n.keys()].sort((a, b) => a.localeCompare(b));
  return order.filter((v) => n.has(v)).map((v) => ({ v, n: n.get(v) }));
}
/** The threads that pass every column's filter ({ keep: [...] }, as the table menus make them). */
export const applyFilters = (threads, filters = {}) => (threads || []).filter((t) => THREAD_COLUMNS.every((col) => passes(col.of(t), filters[col.key])));
export const filtersOn = (filters = {}) => THREAD_COLUMNS.some((col) => isOn(filters[col.key]));
const squash = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}\u2026` : t; };
/** Newest change first. */
export const byChange = (a, b) => String(b.changed_at || b.started_at).localeCompare(String(a.changed_at || a.started_at));
/** A thread as a row of the kit's rail: its record, the last word said, a "names you" tag, a check when resolved, grouped by app. */
export function threadItem(t) {
  const live = standing(t), last = live[live.length - 1];
  return {
    id: String(t.id), name: t.label || `${t.kind} ${t.record}`, group: t.app, done: !isOpen(t),
    href: t.link || '',   // the thread in its own app: Copy link opens it for anyone who may see the record, not only those in the thread
    detail: last ? `${nameOf(last.author)}: ${squash(last.body, 90)}` : '',
    tag: t.named && isOpen(t) ? { text: 'names you', tone: 'navy' } : null,
    keys: [t.kind, t.record, t.app, ...live.map((c) => `${nameOf(c.author)} ${c.body}`)].join(' '),
  };
}
