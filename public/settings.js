// Settings, the same in every app (/kit/v1/settings.js, with kit.css): one menu down the side. What every app shares
// sits at the top (People, Email, Activity, Data health); under it, "Your apps": the app you’re in, open, with its own
// pages, and each other app you can manage, folded (Dec 8: folded, the current app open).
// An app that describes its pages to umbrella (app-settings.js) folds open to them, and they open in umbrella's Settings,
// not on the app's site (Dec 8, "rebuild in umbrella"). No app keeps a Settings screen of its own (Dec 9): one that
// can't say what its pages are is a link to its part of umbrella's Settings, which says why.
//
//   <mammoth-settings-nav app="core" current="points"></mammoth-settings-nav>
//     nav.pages = [{ key, label, count? }]   this app's own pages
//     nav.shared = ['people', 'email', 'activity', 'health']   the shared pages this app shows (these four if not set)
//     nav.allowed = ['people', 'reps', ...]   the shared pages umbrella lets this person open (its GET /api/settings
//       pages, Dec 15): umbrella's own pages (Reps, Rep mapping, Brands, Outbox, Viewer stats, Data health) are listed only
//       when they're in it. Not set, every one is listed, as before.
//     sends mammoth:settings-page { key } when a page is picked; the app shows it (People, Email and Changes are the
//     kit's elements below; Activity's viewer stats and Data health are the app's own pages)
//   <mammoth-email app="core"></mammoth-email>      Settings > Email: every app's emails in one table, the app you're in first
//   <mammoth-people app="build"></mammoth-people>    the people list, a column per app: Sales Ops changes it from any
//     app; anyone else sees it greyed, with one line saying who can change it
//   <mammoth-changes app="build"></mammoth-changes>  the one log of every app's changes (an owner sees every app's;
//     anyone else, this app's), sorted and filtered from the column headers
//
// A shared page carries the small umbrella mark beside its name.
import { mark } from './src/marks.js';
import { icon } from './src/icons.js';
import { ago, day, time } from './src/format.js';
import { MODES, MODE_SAID, DAYS, DAY_SAID, daysSaid, timeSaid, addressList, foldsIntoEmail, matrixEmails } from './src/mail.js';
import { note } from './header.js';
import { appPages, appPageHref, readPart } from './app-settings.js';
import { face, peopleByEmail } from './src/face.js';
import { passes, isOn, valueCounts } from './src/table.js';
import { headCell, colButton, openColMenu } from './colmenu.js';

export const SHARED = Object.freeze({ people: 'People', email: 'Email', reps: 'Reps', repmap: 'Rep mapping', brands: 'Brands', outbox: 'Outbox', viewers: 'Viewer stats', activity: 'Activity', health: 'Data health' });
// the shared pages umbrella draws, opened in umbrella from any app: Reps, Rep mapping and Brands are umbrella's own (one list for
// every app; Brands, Dec 17: the brands, their names and codes, and their logos); Outbox, Viewer stats and Data health gather each
// app's part (an app's page marked share: <key>)
export const GATHERED = Object.freeze(['reps', 'repmap', 'brands', 'outbox', 'viewers', 'health']);
export const SHARED_PAGES = Object.keys(SHARED).map((key) => ({ key, label: SHARED[key], shared: true }));
// where each app kept its Settings, from its own address (Dec 9: each now sends its old address on to umbrella's Settings)
export const SETTINGS_PATH = Object.freeze({ build: '/#at=config', core: '/#settings', ecomm: '/configuration', leads: '/admin', spiff: '/#config' });
// whose role in an app gives them its Settings (Sales Ops, umbrella's owners, have every app they're in). It decides
// only which other apps the Settings menu lists under "Your apps"; the app itself still decides which pages each role
// opens. Dec 15: leads sales_ops and build planner added (both have Settings pages in their app).
export const SETTINGS_ROLES = Object.freeze({ build: ['admin', 'planner'], core: ['admin', 'leadership'], ecomm: ['admin'], leads: ['admin', 'sales_ops'], spiff: ['admin'], survey: ['sales_ops'] });

const KIT = new URL('.', import.meta.url).href;
const UMBRELLA = new URL('../../', KIT).href.replace(/\/$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const umb = () => `<span class="m-set__shared" title="Shared by every app">${mark('umbrella', { size: 12, label: false })}</span>`;

const personHref = (p) => `${UMBRELLA}/settings/?person=${encodeURIComponent(p.email)}`;   // opens their page in People: the right-click menu's Copy link
async function call(method, path, body) {
  const r = await fetch(`${UMBRELLA}${path}`, { method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
  return data;
}
// who is signed in, as the header has it (it asks umbrella once); null until it knows
function headerMe() { return document.querySelector('mammoth-header')?.me || null; }

/* ---------- the menu down the side ---------- */
// an app's pages, under their groups where they have them (a page's group), each group's name once before its first
function grouped(pages, item) {
  let last = null;
  return pages.map((p) => {
    const head = p.group && p.group !== last ? `<div class="m-side__sub">${esc(p.group)}</div>` : '';
    last = p.group || last;
    return head + item(p);
  }).join('');
}
class SettingsNav extends HTMLElement {
  static get observedAttributes() { return ['current', 'app']; }
  constructor() { super(); this._pages = null; this._shared = null; this._allowed = null; this.described = {}; this.open = new Set(); }
  get pages() { if (this._pages) return this._pages; try { return JSON.parse(this.getAttribute('pages') || '[]'); } catch { return []; } }
  set pages(v) { this._pages = Array.isArray(v) ? v : []; this.render(); }
  get shared() { return this._shared || Object.keys(SHARED).filter((k) => !GATHERED.includes(k)); }
  set shared(v) { this._shared = Array.isArray(v) ? v.filter((k) => SHARED[k]) : null; this.render(); }
  get allowed() { return this._allowed; }
  set allowed(v) { this._allowed = Array.isArray(v) ? v.map(String) : null; if (this.isConnected) this.render(); }
  connectedCallback() {
    // a list set before the kit had loaded sits on the element itself: taken through its setter
    for (const k of ['pages', 'shared', 'allowed']) if (Object.prototype.hasOwnProperty.call(this, k)) { const v = this[k]; delete this[k]; this[`_${k}`] = Array.isArray(v) ? v : null; }
    if (this._shared) this._shared = this._shared.filter((k) => SHARED[k]);
    this.render();
    // the other apps come from who is signed in: drawn again once the header knows
    this.onMe = () => this.render();
    document.addEventListener('mammoth:me', this.onMe);
    this.addEventListener('click', (e) => {
      // another app's group, folded or open; and its pages, which open in umbrella (in umbrella itself, without leaving
      // the page: it shows them in place)
      // up to 1200 px wide (phone, iPad, laptop) the menu is one row, the page you're on: pressed, it opens the whole list
      if (e.target.closest('[data-side-toggle]')) { this.unfolded = !this.unfolded; this.render(); this.querySelector('[data-side-toggle]')?.focus(); return; }
      const fold = e.target.closest('button[data-fold]');
      if (fold && this.contains(fold)) { const a = fold.dataset.fold; if (this.open.has(a)) this.open.delete(a); else this.open.add(a); this.render(); return; }
      const link = e.target.closest('a[data-app-page]');
      if (link && this.contains(link) && this.getAttribute('app') === 'umbrella' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        const [app, key] = link.dataset.appPage.split('/');
        this.unfolded = false;
        this.dispatchEvent(new CustomEvent('mammoth:settings-app-page', { detail: { app, key }, bubbles: true }));
        this.setAttribute('current', `${app}/${key}`);
        return;
      }
      const b = e.target.closest('button[data-page]');
      if (!b || !this.contains(b)) return;
      const key = b.dataset.page;
      this.unfolded = false;
      this.dispatchEvent(new CustomEvent('mammoth:settings-page', { detail: { key, shared: !!SHARED[key] && this.shared.includes(key) }, bubbles: true }));
      this.setAttribute('current', key);
    });
  }
  disconnectedCallback() { document.removeEventListener('mammoth:me', this.onMe); }
  attributeChangedCallback() { if (this.isConnected) this.render(); }
  otherApps() {
    const me = headerMe(), app = this.getAttribute('app') || '';
    if (!me?.apps) return [];
    // and the app whose page is open: someone its header sent here (its Settings is the app's to give)
    const cur = this.getAttribute('current') || '';
    return me.apps.filter((a) => a.app !== app && a.role && (me.owner || (SETTINGS_ROLES[a.app] || []).includes(a.role) || cur.startsWith(`${a.app}/`)));
  }
  render() {
    const app = this.getAttribute('app') || '', cur = this.getAttribute('current') || '';
    const count = (n) => (Number(n) > 0 ? `<span class="m-count">${Number(n)}</span>` : '');
    const btn = (key, label, n, cls = '') => `<button type="button" class="m-side__item${cls}" data-page="${esc(key)}"${key === cur ? ' aria-current="page"' : ''}>${esc(label)}${count(n)}</button>`;
    // what every app shares: the ones this app shows itself, then the ones umbrella gathers from every app (a link to
    // umbrella's page, or in umbrella the page itself)
    const inUmb = app === 'umbrella';
    // umbrella's own pages, those this person may open (all of them where umbrella hasn't said)
    const umbOwn = GATHERED.filter((k) => !this.shared.includes(k) && (!this._allowed || this._allowed.includes(k)));
    const gathered = umbOwn.map((k) => (inUmb ? btn(k, SHARED[k], 0)
      : `<a class="m-side__item" href="${esc(`${UMBRELLA}/settings/${k}`)}">${esc(SHARED[k])}${icon('next', { size: 11 })}</a>`));
    const order = Object.keys(SHARED);
    const shared = [...this.shared.map((k) => [k, btn(k, SHARED[k], 0)]), ...umbOwn.map((k, i) => [k, gathered[i]])]
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([, h]) => h).join('');
    const mine = app && app !== 'umbrella'
      ? `<div class="m-side__app m-side__app--on">${mark(app, { size: 16, label: false })}<span>${esc(app)}</span>${icon('caret', { size: 12 })}</div>
        ${grouped(this.pages, (p) => btn(p.key, p.label, p.count, ' m-side__item--sub'))}` : '';
    // each other app: its pages, folded under its name, when it describes them to umbrella (they open there); until it
    // does, a link to its own Settings
    const others = this.otherApps().map((a) => {
      const d = this.described[a.app];
      if (d === undefined) {
        this.described[a.app] = null;
        appPages(a.app).then((r) => { this.described[a.app] = r.here && r.pages.length ? r.pages : false; this.render(); }, () => { this.described[a.app] = false; this.render(); });
      }
      if (!d) return `<a class="m-side__app" href="${esc(`${UMBRELLA}/settings/${encodeURIComponent(a.app)}`)}">${mark(a.app, { size: 16, label: false })}<span>${esc(a.app)}</span>${icon('next', { size: 12 })}</a>`;
      const open = this.open.has(a.app) || cur.startsWith(`${a.app}/`);
      return `<button type="button" class="m-side__app m-side__fold" data-fold="${esc(a.app)}" aria-expanded="${open}">${mark(a.app, { size: 16, label: false })}<span>${esc(a.app)}</span>${icon('caret', { size: 12 })}</button>
        ${open ? grouped(d.filter((p) => !p.share), (p) => `<a class="m-side__item m-side__item--sub" href="${esc(p.kind === 'link' ? p.href : appPageHref(a.app, p.key))}" ${p.kind === 'link' ? '' : `data-app-page="${esc(a.app)}/${esc(p.key)}"`}${cur === `${a.app}/${p.key}` ? ' aria-current="page"' : ''}>${esc(p.label)}${p.kind === 'link' ? icon('next', { size: 11 }) : ''}</a>`) : ''}`;
    });
    const apps = [mine, ...others].filter(Boolean);
    // the page you're on, named for the one-row menu of a narrow screen (an app's own page with its app's name)
    const [ca, ck] = cur.includes('/') ? cur.split('/') : [app, cur];
    const own = cur.includes('/') ? (this.described[ca] || []).find((p) => p.key === ck) : this.pages.find((p) => p.key === cur);
    const now = SHARED[cur] || (own ? `${ca} · ${own.label}` : 'Menu');
    this.innerHTML = `<nav class="m-side${this.unfolded ? ' is-open' : ''}" aria-label="Settings">
  <button type="button" class="m-side__now" data-side-toggle aria-expanded="${!!this.unfolded}"><span class="m-label">Settings</span><b>${esc(now)}</b>${icon('caret', { size: 12 })}</button>
  <div class="m-side__group">${umb()}Every app</div>${shared}
  ${apps.length ? `<div class="m-side__group">Your apps</div>${apps.join('')}` : ''}
</nav>`;
  }
}

/* ---------- Email: every app's email in one table ---------- */
// The morning email first (umbrella's), then a card an app at a glance: its mode (Live, Redirect with its addresses, Dry
// run) and what it sends; pressing a card shows just its emails. umbrella's own card (Sales Ops) is the invites', with a
// mode of their own (Dec 22): PUT /api/email's mode is the morning email's, so theirs goes under emails.invite. Redirect
// chosen with no address yet is `picking`, not saved: what the page says stays the saved mode's. Then one table of every app's emails (Dec 9, as the
// shared pages have it): App, Email, When (the days a scheduled one goes out, or what sends it), Goes to, and its switch,
// sorted and filtered from the column headers. Who an email goes to opens under its row, a face and a switch a person:
// nobody hears from an app until invited. An app's part described as a matrix (build's notifications, switched per
// person and role) is three more rows, each person's switch pressing the app's own button; any other part (leads'
// lists) is drawn under the table. The time is the morning email's, one for every app (Sales Ops set it).
const MAIL_TONE = { live: 'ok', redirect: 'navy', dry_run: 'late' };
const MAIL_COLS = { app: 'App', label: 'Email', when: 'When', to: 'Goes to', on: 'On' };
// the columns that drop as the table narrows (kit.css .m-fit): Email and On always show
const MAIL_FIT = { app: 'mid', when: 'wide', to: 'wide' };
const cap = (s) => String(s || '').replace(/^\w/, (c) => c.toUpperCase());
class Email extends HTMLElement {
  get app() { return this.getAttribute('app') || ''; }
  set app(v) { if (v != null && v !== this.getAttribute('app')) this.setAttribute('app', String(v)); }
  async connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.open = new Set(); this.f = {}; this.sort = null; this.parts = {}; this.faces = new Map();
    this.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';
    try { this.s = await call('GET', '/api/email'); }
    catch (e) { this.innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; return; }
    if (this.app) this.s.apps.sort((a, b) => (a.app === this.app ? -1 : b.app === this.app ? 1 : a.app.localeCompare(b.app)));
    // each app's part that folds into the table (build's notifications), and the faces umbrella has
    await Promise.all([
      ...this.s.apps.map((a) => this.loadPart(a.app)),
      peopleByEmail(() => call('GET', '/api/people')).then((m) => { this.faces = m; }, () => {}),
    ]);
    this.draw();
    this.addEventListener('click', (e) => this.onClick(e));
    this.addEventListener('change', (e) => this.onChange(e));
    // Escape on an email's page goes back to the table (not while a popup is open: that closes itself)
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.isConnected && this.paged && !this.querySelector('dialog[open]') && !e.defaultPrevented) { e.preventDefault(); this.closeMail(); } });
  }
  async loadPart(app, fresh = false) {
    try {
      const page = this.parts[app]?.page || ((await appPages(app)).pages || []).find(foldsIntoEmail);
      if (!page) return;
      const r = await readPart(app, page.key, fresh);
      this.parts[app] = { page, emails: matrixEmails(page, r.blocks || {}) };
    } catch (e) { if (this.parts[app]) this.parts[app].error = e.message; }
  }
  // the cards: umbrella's own first, once umbrella says how its emails go (an older one has rows and no mode), then the apps
  cards() { const u = this.s.umbrella; return [...(u?.mode ? [{ app: 'umbrella', ok: true, state: u }] : []), ...this.s.apps]; }
  // every email as a row of the table, in the apps' order
  rows() {
    return [...(this.s.umbrella?.emails || []).map((e) => ({ ...e, app: 'umbrella' })), ...this.s.apps.flatMap((a) => [...(a.ok ? (a.state.emails || []) : []), ...(this.parts[a.app]?.emails || [])].map((e) => ({ ...e, app: a.app })))];
  }
  value(r, k) {
    if (k === 'app') return r.app;
    if (k === 'label') return r.label;
    if (k === 'when') return r.scheduled ? daysSaid(r.days) : cap(r.when);
    if (k === 'to') return r.to || '';
    return r.canSwitch === false || r.on === null || r.on === undefined ? 'Per person' : r.on ? 'On' : 'Off';
  }
  getters(r) { return Array.isArray(r.who) ? r.who.filter((p) => typeof p !== 'string' && p.gets) : null; }
  shown() {
    const fs = Object.entries(this.f).filter(([, q]) => isOn(q));
    const xs = this.rows().filter((r) => fs.every(([k, q]) => passes(this.value(r, k), q)));
    if (!this.sort) return xs;
    const { by, dir } = this.sort;
    // Goes to sorts by how many get it; the rest by their words
    const key = (r) => (by === 'to' ? (this.getters(r)?.length ?? -1) : this.value(r, by).toLowerCase());
    return xs.map((r, i) => ({ r, i, k: key(r) })).sort((a, b) => (a.k < b.k ? -dir : a.k > b.k ? dir : a.i - b.i)).map((x) => x.r);
  }
  draw() {
    this.innerHTML = `<div class="m-set__head"><h2 class="m-set__title">email</h2></div>
<p class="m-set__lede">Every email the apps send, in one table. Press an app’s card to see only its emails. Open an email’s list to switch someone on or off; core, ecomm and spiff email no one until they’re invited.</p>
<div class="m-mail__morning" data-morning>${this.morningHtml(this.timeHtml())}</div>
<section class="m-tiles" data-tiles aria-label="Every app at a glance">${this.tilesHtml()}</section>
<div class="m-set__scroll m-fit" data-mailbox>${this.boxHtml()}</div>
<section class="m-mail__rest"><mammoth-shared-page kind="email" bare></mammoth-shared-page></section>`;
  }
  timeHtml() {
    const s = this.s;
    return s.canTime
      ? `<label class="m-mail__time">Sends at <input class="m-input" type="time" step="900" value="${esc(s.time)}" data-time aria-label="Morning email time"> Pacific</label>`
      : `<span class="m-mail__time">Sends at <b>${esc(timeSaid(s.time))}</b> Pacific</span>`;
  }

  /* ---------- at a glance: a card an app ---------- */
  tilesHtml() {
    const pick = this.f.app?.keep?.length === 1 ? this.f.app.keep[0] : '';
    return this.cards().map((a) => {
      const part = this.parts[a.app], head = (pill, tone) => `<div class="m-tile__head">${mark(a.app, { size: 20, label: false })}<b>${esc(a.app)}</b>${pill ? `<span class="m-tag${tone ? ` m-tag--${tone}` : ''}">${esc(pill)}</span>` : ''}</div>`;
      if (!a.ok && !part) return `<div class="m-card m-card--tight m-card--sunken m-tile">${head()}<p class="m-app__hint">${esc(a.error)}</p></div>`;
      const emails = [...(a.ok ? a.state.emails || [] : []), ...(part?.emails || [])];
      const people = new Set(emails.flatMap((e) => this.getters(e) || []).map((p) => p.email || p.id || p.name));
      const switched = emails.filter((e) => e.canSwitch !== false && typeof e.on === 'boolean');
      const fig = (v, said, tone = '') => `<div class="m-stat"><div class="m-stat__value${tone ? ` is-${tone}` : ''}">${esc(v)}</div><div class="m-stat__label">${esc(said)}</div></div>`;
      const st = a.ok ? a.state : null;
      const line = st ? (st.note || ({ live: 'Everyone gets their own.', redirect: `Everything goes to ${(st.redirect || []).length || 'no'} ${(st.redirect || []).length === 1 ? 'address' : 'addresses'}.`, dry_run: 'Recorded, sent to no one.' })[st.mode] || '')
        : 'Switched per person, by role.';
      const stats = switched.length ? fig(`${switched.filter((e) => e.on).length}/${switched.length}`, 'on') : fig(emails.length, emails.length === 1 ? 'email' : 'emails');
      const bad = [...(st?.problems || []), ...(part?.error ? [part.error] : [])];
      const mode = st ? `<div class="m-tile__mode" data-app="${esc(a.app)}"><label class="m-mail__field">Mode <select class="m-input" data-mode aria-label="${esc(a.app)} email mode">${MODES.map((m) => `<option value="${m}"${m === (st.picking || st.mode) ? ' selected' : ''}>${MODE_SAID[m]}</option>`).join('')}</select></label>
${(st.picking || st.mode) === 'redirect' ? `<input class="m-input" data-redirect value="${esc((st.redirect || []).join(', '))}" placeholder="name@mammoth.org" aria-label="${esc(a.app)}: send all to">` : ''}</div>` : '';
      return `<div class="m-card m-tile m-tile--mail${pick === a.app ? ' m-card--selected' : ''}"><button type="button" class="m-tile__pick" data-tile="${esc(a.app)}" aria-pressed="${pick === a.app}" title="Show only ${esc(a.app)}’s emails">
${head(st ? MODE_SAID[st.mode] : 'Per person', st ? MAIL_TONE[st.mode] : 'state')}<span class="m-tile__line">${esc(line)}</span>${bad.map((p) => `<span class="m-tile__bad">${esc(p)}</span>`).join('')}
<span class="m-stats">${stats}${emails.some((e) => Array.isArray(e.who)) ? fig(people.size, people.size === 1 ? 'person' : 'people') : ''}</span></button>${mode}</div>`;
    }).join('');
  }

  /* ---------- the table ---------- */
  // On a phone or iPad (Jared, Dec 15) the table keeps Email and On, App down to 560 px of table; When and Goes to show
  // at 840 and over. Each email's name then opens its own page (.m-detail) with its days, who it goes to and its
  // switch: the table's own controls, so a change saves the same way.
  boxHtml() {
    const r = this.paged && this.rows().find((x) => `${x.app}:${x.key}` === this.paged);
    if (this.paged && !r) this.paged = null;   // gone, or the app no longer says
    return r ? this.pageHtml(r) : `<table class="m-grid m-mail__table"><thead>${this.headHtml()}</thead><tbody>${this.bodyHtml()}</tbody></table>`;
  }
  headHtml() {
    const s = this.sort, dir = (k) => (s?.by === k ? (s.dir < 0 ? 'desc' : 'asc') : null);
    return `<tr>${Object.entries(MAIL_COLS).map(([k, l]) => `<th${k === 'on' ? ' class="m-mail__on"' : ''}${MAIL_FIT[k] ? ` data-fit="${MAIL_FIT[k]}"` : ''}>${headCell({ key: k, label: l, sort: dir(k), on: isOn(this.f[k]) })}</th>`).join('')}</tr>`;
  }
  whenHtml(r) {
    return r.scheduled
      ? `<span class="m-mail__days" role="group" aria-label="${esc(r.label)}: days">${DAYS.map((d) => `<button type="button" class="m-day" data-day="${d}" aria-pressed="${(r.days || []).includes(d)}" aria-label="${DAY_SAID[d]}"${r.dayOptions && !r.dayOptions.includes(d) ? ' disabled title="This email doesn’t go out that day"' : ''}>${DAY_SAID[d][0]}</button>`).join('')}<span class="m-mail__dsaid">${esc(daysSaid(r.days))}</span></span>`
      : `<span class="m-mail__when">${esc(cap(r.when))}</span>`;
  }
  switchHtml(r) {
    return r.canSwitch === false || typeof r.on !== 'boolean'
      ? `<span class="m-app__blank" title="${r.perPerson ? 'Switched per person' : 'Always goes'}">·</span>`
      : `<button class="m-switch" role="switch" aria-checked="${r.on}" data-on aria-label="${esc(`${r.app}: ${r.label} on`)}"></button>`;
  }
  // an email's own page: what the table's row has, with who it goes to open under it
  pageHtml(r) {
    const who = Array.isArray(r.who) ? r.who.map((p) => (typeof p === 'string' ? { name: p } : p)) : null;
    const sw = r.canSwitch === false || typeof r.on !== 'boolean' ? `<span class="m-app__hint">${r.perPerson ? 'Switched per person, below.' : 'Always goes.'}</span>` : `<label class="m-people__switch">${this.switchHtml(r)}On</label>`;
    return `<div class="m-detail m-mail__page" data-app="${esc(r.app)}" data-key="${esc(r.key)}">
    <button type="button" class="m-detail__back" data-mail-back>Email</button>
    <div><div class="m-label"><span class="m-who">${mark(r.app, { size: 14, label: false })}${esc(r.app)}</span></div><h3 class="m-detail__title">${esc(r.label)}</h3>${r.to ? `<div class="m-detail__sub">${esc(r.to)}</div>` : ''}</div>
    <div class="m-detail__fields"><div class="m-field"><span class="m-label">When</span>${this.whenHtml(r)}</div>${sw}</div>
    ${who ? `<div class="m-field"><span class="m-label">Goes to</span>${this.whoHtml(r, who)}</div>` : ''}</div>`;
  }
  openMail(id) {
    this.paged = id;
    this.redraw();
    const pg = this.querySelector('.m-mail__page');
    pg?.scrollIntoView({ block: 'nearest' });
    pg?.querySelector('[data-mail-back]')?.focus({ preventScroll: true });
  }
  // back to the table, at the email's row
  closeMail() {
    const id = this.paged;
    if (!id) return;
    this.paged = null;
    this.redraw();
    const [app, ...key] = id.split(':');
    const link = this.querySelector(`tr[data-app="${CSS.escape(app)}"][data-key="${CSS.escape(key.join(':'))}"] [data-open-mail]`);
    if (link) { link.closest('tr')?.scrollIntoView({ block: 'center' }); link.focus({ preventScroll: true }); }
  }
  bodyHtml() {
    const xs = this.shown();
    if (!xs.length) return `<tr><td colspan="5"><div class="m-empty"><div class="m-empty__title">${this.rows().length ? 'No email matches' : 'No emails yet'}</div>${this.rows().length ? 'Clear a filter to see every email.' : ''}</div></td></tr>`;
    return xs.map((r) => this.rowHtml(r)).join('');
  }
  rowHtml(r) {
    const id = `${r.app}:${r.key}`, open = this.open.has(id), who = Array.isArray(r.who) ? r.who.map((p) => (typeof p === 'string' ? { name: p } : p)) : null;
    const gets = who ? who.filter((p) => p.gets) : [];
    const when = this.whenHtml(r);
    const stack = gets.length ? `<span class="m-mail__stack" aria-hidden="true">${gets.slice(0, 4).map((p) => face(this.withPicture(p), { size: 22 })).join('')}</span>` : '';
    // of the people it could go to: someone whose role can't have it isn't counted
    const could = who ? who.filter((p) => p.can !== false).length : 0;
    const goes = `<div class="m-mail__goes"><span>${esc(r.to || '')}</span>${who ? `<span class="m-mail__count">${stack}<button type="button" class="m-mail__open" data-who aria-expanded="${open}" aria-label="${esc(`${r.label}: ${gets.length} of ${could} get it. ${open ? 'Hide' : 'Show'} who`)}"><b>${gets.length}</b> of <b>${could}</b>${icon('caret', { size: 12 })}</button></span>` : ''}</div>`;
    const sw = this.switchHtml(r);
    const tr = `<tr data-app="${esc(r.app)}" data-key="${esc(r.key)}"${open ? ' class="is-open"' : ''}><td data-label="App" data-fit="mid"><span class="m-who">${mark(r.app, { size: 16, label: false })}${esc(r.app)}</span></td>
<td data-label="Email"><b class="m-only-wide">${esc(r.label)}</b><button type="button" class="m-rowlink m-only-narrow" data-open-mail>${esc(r.label)}</button></td><td data-label="When" data-fit="wide">${when}</td><td data-label="Goes to" data-fit="wide">${goes}</td><td data-label="On" class="m-mail__on">${sw}</td></tr>`;
    return open && who ? `${tr}<tr class="m-app__detail" data-app="${esc(r.app)}" data-key="${esc(r.key)}"><td colspan="5">${this.whoHtml(r, who)}</td></tr>` : tr;
  }
  withPicture(p) { return { ...p, picture: p.picture || this.faces.get(String(p.email || '').toLowerCase())?.picture }; }
  whoHtml(r, who) {
    const gets = who.filter((p) => p.gets).length, cant = who.filter((p) => p.can === false).length, off = who.length - gets - cant;
    const said = `${gets} ${gets === 1 ? 'gets' : 'get'} it${off ? ` · ${off} ${r.perPerson ? 'switched off' : 'don’t (no invite yet, or switched off)'}` : ''}${cant ? ` · ${cant} can’t (their role)` : ''}`;
    const chip = (p) => {
      const sw = r.perPerson
        ? `<button class="m-switch m-switch--sm" role="switch" aria-checked="${!!p.gets}" data-cell="${esc(p.id)}" aria-label="${esc(`${p.name} gets ${r.label}`)}"${p.can === false ? ' disabled' : ''}></button>`
        // perEmail (Dec 15): the person's switch for this email alone; without it, for every email of the app
        : p.email ? `<button class="m-switch m-switch--sm" role="switch" aria-checked="${!!p.gets}" data-person="${esc(p.email)}" aria-label="${esc(r.perEmail ? `${p.name || p.email} gets ${r.label}` : `${p.name || p.email} gets ${r.app}’s emails`)}"></button>` : '';
      return `<span class="m-person${p.gets ? '' : ' m-person--off'}" title="${esc(p.said || '')}">${face(this.withPicture(p), { size: 22 })}${esc(p.name || p.email)}${p.role ? ` <i>${esc(p.role)}</i>` : ''}${sw}</span>`;
    };
    return `<div class="m-mail__whobox"><div class="m-mail__whosaid">${esc(said)}</div><div class="m-mail__people">${who.map(chip).join('') || '<span class="m-app__hint">No one yet.</span>'}</div></div>`;
  }
  redraw(focus) {
    const tiles = this.querySelector('[data-tiles]'), box = this.querySelector('[data-mailbox]');
    if (tiles) tiles.innerHTML = this.tilesHtml();
    if (box) box.innerHTML = this.boxHtml();
    if (focus) this.querySelector(focus)?.focus();
  }
  openMenu(btn) {
    const k = btn.dataset.colmenu, all = this.rows();
    const texts = all.map((r) => this.value(r, k));
    openColMenu(btn, {
      label: MAIL_COLS[k], values: valueCounts(texts), filter: this.f[k], sortable: k !== 'on',
      sort: this.sort?.by === k ? (this.sort.dir < 0 ? 'desc' : 'asc') : null,
      onSort: (d) => { this.sort = d ? { by: k, dir: d === 'desc' ? -1 : 1 } : null; this.redraw(`[data-colmenu="${k}"]`); },
      onFilter: (fv) => { if (fv) this.f[k] = fv; else delete this.f[k]; this.redraw(`[data-colmenu="${k}"]`); },
    });
  }

  /* ---------- the morning email (umbrella's) ---------- */
  // one email a person gets from umbrella, each app's scheduled emails as cards in it. Sales Ops roll it out: Dry run
  // (made, sent to no one), Redirect (everyone's to these addresses), Live (everyone, or only the people listed); Look
  // at today's shows every person's before it goes, and Send now runs it by hand.
  morningHtml(time) {
    const m = this.s.morning || { mode: 'dry_run', redirect: [], only: [] }, own = this.s.canTime, picked = m.picking || m.mode;
    const said = { dry_run: 'Made each morning and sent to no one, so you can look first.', redirect: 'Everyone’s goes to these addresses, each subject naming whom it was for.', live: m.only?.length ? 'Only the people listed get theirs; everyone else’s is held.' : 'Everyone gets their own.' }[m.mode];
    const last = m.last && !m.last.running ? `Last: ${esc(day(m.last.day))}, ${esc(m.last.mode?.replace('_', ' ') || '')} · ${m.last.sent} sent, ${m.last.held} held${m.last.failed ? `, ${m.last.failed} failed` : ''}${(m.last.problems || []).length ? ` · ${esc(m.last.problems[0])}` : ''}` : '';
    const mode = own
      ? `<label class="m-mail__field">Mode <select class="m-input" data-mmode aria-label="Morning email mode">${['dry_run', 'redirect', 'live'].map((x) => `<option value="${x}"${x === picked ? ' selected' : ''}>${MODE_SAID[x]}</option>`).join('')}</select></label>`
        + (picked === 'redirect' ? `<label class="m-mail__field m-mail__field--grow">Send all to <input class="m-input" data-mredirect value="${esc((m.redirect || []).join(', '))}" placeholder="name@mammoth.org" aria-label="Morning email redirect addresses"></label>` : '')
        + (picked === 'live' ? `<label class="m-mail__field m-mail__field--grow">Only to <input class="m-input" data-monly value="${esc((m.only || []).join(', '))}" placeholder="everyone" aria-label="Send the morning email only to these addresses"></label>` : '')
      : `<span class="m-mail__said">${esc(MODE_SAID[m.mode])}</span>`;
    const buttons = own ? `<span class="m-mail__acts"><button type="button" class="m-btn m-btn--secondary m-btn--sm" data-mlook>Look at today’s</button><button type="button" class="m-btn m-btn--secondary m-btn--sm" data-msend${m.canSend || m.mode === 'dry_run' ? '' : ' disabled'} title="${esc(m.sendProblem || 'Send today’s morning email now, in the current mode')}">Send now</button></span>` : '';
    return `${umb()}<div><b>The morning email</b><span>${esc(said)} Each app's scheduled emails go in it as cards, on the days set below.</span>${last ? `<span class="m-mail__last">${last}</span>` : ''}${m.sendProblem && m.mode !== 'dry_run' ? `<span class="m-mail__last m-mail__last--bad">${esc(m.sendProblem)}</span>` : ''}</div>
${time}<span class="m-mail__mrow">${mode}${buttons}</span>`;
  }
  redrawMorning() {
    const el = this.querySelector('[data-morning]');
    if (el) el.innerHTML = this.morningHtml(this.timeHtml());
  }
  async morningChange(change, said) {
    try {
      const r = await call('PUT', '/api/email', { app: 'umbrella', ...change });
      this.s.morning = { ...this.s.morning, ...r, picking: null };
      this.redrawMorning();
      this.redraw();
      if (said) note(said, { tone: 'ok' });
    } catch (e) { note(e.message, { tone: 'bad' }); this.redrawMorning(); }
  }
  // every person's morning email as they'd get it today: a list down the side, the email beside it
  async morningLook() {
    let d = this.querySelector('dialog.m-morning');
    if (!d) {
      this.insertAdjacentHTML('beforeend', '<dialog class="m-dialog m-morning"><div class="m-morning__head"><h2>today’s morning email</h2><button type="button" class="m-btn m-btn--quiet m-btn--sm" data-mclose>Close</button></div><div class="m-morning__body"><div class="m-skeleton" style="height:18px;width:40%"></div></div></dialog>');
      d = this.querySelector('dialog.m-morning');
      d.addEventListener('click', (e) => {
        if (e.target === d || e.target.closest('[data-mclose]')) d.close();
        const b = e.target.closest('[data-mwho]');
        if (b) this.morningShow(Number(b.dataset.mwho));
      });
    }
    d.showModal();
    try {
      this.look = await call('GET', '/api/morning/preview');
      const L = this.look;
      const body = d.querySelector('.m-morning__body');
      if (!L.emails.length) { body.innerHTML = `<div class="m-empty"><div class="m-empty__title">Nobody gets one today</div>No app has a card for anyone ${esc(day(L.day))}.${L.problems.length ? ` ${esc(L.problems.join(' '))}` : ''}</div>`; return; }
      body.innerHTML = `<ul class="m-morning__list">${L.emails.map((e, i) => `<li><button type="button" data-mwho="${i}" aria-pressed="${i === 0}"><b>${esc(e.name)}</b><span>${esc(e.apps.join(', '))}${e.dry ? ' · Dry run' : ''}${e.held ? ` · held: ${esc(e.held)}` : ''}</span></button></li>`).join('')}</ul>
<div class="m-morning__view"><div class="m-morning__subj"></div><iframe title="The email" sandbox=""></iframe></div>${L.problems.length ? `<div class="m-band m-morning__problems" role="alert">${esc(L.problems.join(' '))}</div>` : ''}`;
      this.morningShow(0);
    } catch (e) { d.querySelector('.m-morning__body').innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; }
  }
  morningShow(i) {
    const d = this.querySelector('dialog.m-morning'), e = this.look?.emails?.[i];
    if (!d || !e) return;
    for (const b of d.querySelectorAll('[data-mwho]')) b.setAttribute('aria-pressed', String(Number(b.dataset.mwho) === i));
    d.querySelector('.m-morning__subj').textContent = `To ${e.to} · ${e.subject}`;
    d.querySelector('iframe').srcdoc = e.html;
  }
  async morningSend(btn) {
    const m = this.s.morning || {};
    const what = { dry_run: 'Run today’s morning email now? It’s on Dry run, so nothing is sent: each card is recorded as held.', redirect: `Send today’s morning email now? Everyone’s goes to ${(m.redirect || []).join(', ')}.`, live: m.only?.length ? `Send today’s morning email now, to the ${m.only.length} people listed?` : 'Send today’s morning email now, to everyone?' }[m.mode];
    if (!window.confirm(what)) return;
    btn.disabled = true;
    try {
      const r = await call('POST', '/api/morning/send', {});
      this.s.morning = { ...this.s.morning, last: r };
      this.redrawMorning();
      note(`Morning email: ${r.sent} sent, ${r.held} held${r.failed ? `, ${r.failed} failed` : ''}.`, { tone: r.failed ? 'bad' : 'ok' });
    } catch (e) { note(e.message, { tone: 'bad' }); btn.disabled = false; }
  }

  /* ---------- changes: each saved where the app keeps it ---------- */
  // an app's own email settings, through umbrella (PUT /api/email)
  async change(app, change, said, focus) {
    try {
      // umbrella's own (the invite) is saved by umbrella itself; every other row by its app
      const r = await call('PUT', '/api/email', app === 'umbrella' ? { app, emails: change.emails || { invite: change } } : { app, change });
      const i = this.s.apps.findIndex((a) => a.app === app);
      if (app === 'umbrella') this.s.umbrella = r.umbrella; else if (i >= 0) this.s.apps[i] = r;
      if (said) note(said, { tone: 'ok' });
    } catch (e) { note(e.message, { tone: 'bad' }); }
    this.redraw(focus);
  }
  // a person's switch on a part folded in: the app's own button, as its matrix presses it
  async cellChange(app, r, p, on, focus) {
    const part = this.parts[app];
    try {
      const a = await call('POST', `/api/settings/${encodeURIComponent(app)}`, { page: part.page.key, op: 'act', action: r.action, id: p.id, values: { column: r.column, on } });
      await this.loadPart(app, true);
      note(a.say || `${p.name} ${on ? 'gets' : 'no longer gets'} ${r.label.toLowerCase()}.`, { tone: a.tone === 'bad' ? 'bad' : 'ok' });
    } catch (e) { note(e.message, { tone: 'bad' }); }
    this.redraw(focus);
  }
  rowOf(el) {
    const tr = el.closest('tr[data-key], .m-mail__page');
    return tr ? this.rows().find((r) => r.app === tr.dataset.app && r.key === tr.dataset.key) : null;
  }
  onClick(e) {
    const t = e.target.closest('button');
    if (!t || !this.contains(t)) return;
    if (t.hasAttribute('data-mlook')) { this.morningLook(); return; }
    if (t.hasAttribute('data-msend')) { this.morningSend(t); return; }
    if (t.dataset.colmenu) { this.openMenu(t); return; }
    if (t.hasAttribute('data-mail-back')) { this.closeMail(); return; }
    if (t.dataset.sort) {
      const k = t.dataset.sort, s = this.sort;
      this.sort = !s || s.by !== k ? { by: k, dir: 1 } : s.dir > 0 ? { by: k, dir: -1 } : null;
      this.redraw(`[data-sort="${k}"]`);
      return;
    }
    if (t.dataset.tile) {
      const app = t.dataset.tile, on = this.f.app?.keep?.length === 1 && this.f.app.keep[0] === app;
      if (on) delete this.f.app; else this.f.app = { keep: [app] };
      this.redraw(`[data-tile="${CSS.escape(app)}"]`);
      return;
    }
    const r = this.rowOf(t);
    if (!r) return;
    if (t.hasAttribute('data-open-mail')) { this.openMail(`${r.app}:${r.key}`); return; }
    // the row, or the email's page: its controls are found the same way in either
    const at = `[data-app="${CSS.escape(r.app)}"][data-key="${CSS.escape(r.key)}"]`;
    if (t.hasAttribute('data-who')) { const id = `${r.app}:${r.key}`; this.open.has(id) ? this.open.delete(id) : this.open.add(id); this.redraw(`${at} [data-who]`); return; }
    if (t.dataset.day) {
      const days = new Set(r.days || []);
      days.has(t.dataset.day) ? days.delete(t.dataset.day) : days.add(t.dataset.day);
      const list = DAYS.filter((d) => days.has(d));
      this.change(r.app, { emails: { [r.key]: { days: list } } }, `${r.app}: ${r.label}, ${daysSaid(list).toLowerCase()}.`, `${at} [data-day="${t.dataset.day}"]`);
      return;
    }
    if (t.hasAttribute('data-on')) { const on = !r.on; this.change(r.app, { emails: { [r.key]: { on } } }, `${r.app}: ${r.label} ${on ? 'on' : 'off'}.`, `${at} [data-on]`); return; }
    if (t.dataset.person) {
      const p = (r.who || []).find((x) => x.email === t.dataset.person), on = !p?.gets, who = p?.name || t.dataset.person;
      const focus = `${at} [data-person="${CSS.escape(t.dataset.person)}"]`;
      if (r.perEmail) this.change(r.app, { emails: { [r.key]: { people: { [t.dataset.person]: on } } } }, `${who} ${on ? 'gets' : 'no longer gets'} ${r.label}.`, focus);
      else this.change(r.app, { people: { [t.dataset.person]: on } }, `${who} ${on ? 'gets' : 'no longer gets'} ${r.app}'s emails.`, focus);
      return;
    }
    if (t.dataset.cell) {
      const p = (r.who || []).find((x) => x.id === t.dataset.cell);
      if (p && p.can !== false) this.cellChange(r.app, r, p, !p.gets, `${at} [data-cell="${CSS.escape(p.id)}"]`);
    }
  }
  onChange(e) {
    const t = e.target;
    if (t.matches('[data-time]')) {
      call('PUT', '/api/email', { app: 'umbrella', time: t.value })
        .then((r) => { this.s.time = r.time; note(`The morning email goes at ${timeSaid(r.time)}.`, { tone: 'ok' }); })
        .catch((err) => { t.value = this.s.time; note(err.message, { tone: 'bad' }); });
      return;
    }
    if (t.matches('[data-mmode]')) {
      const m = this.s.morning || {};
      if (t.value === 'redirect' && !(m.redirect || []).length) { m.picking = 'redirect'; this.redrawMorning(); this.querySelector('[data-mredirect]')?.focus(); return; }
      this.morningChange({ mode: t.value }, `The morning email is on ${MODE_SAID[t.value]}.`);
      return;
    }
    if (t.matches('[data-mredirect]')) {
      const list = addressList(t.value);
      if (!list.length) { note('Give at least one address to send to.', { tone: 'bad' }); return; }
      this.morningChange({ redirect: t.value, mode: 'redirect' }, `The morning email goes to ${list.join(', ')}.`);
      return;
    }
    if (t.matches('[data-monly]')) {
      const list = addressList(t.value);
      this.morningChange({ only: t.value }, list.length ? `The morning email goes to ${list.length} ${list.length === 1 ? 'person' : 'people'} only.` : 'The morning email goes to everyone.');
      return;
    }
    const app = t.closest('.m-tile__mode')?.dataset.app;
    if (!app) return;
    const at = `.m-tile__mode[data-app="${CSS.escape(app)}"]`;
    if (t.matches('[data-mode]')) {
      const st = this.cards().find((a) => a.app === app).state;
      if (t.value === 'redirect' && !(st.redirect || []).length) { st.picking = 'redirect'; this.redraw(`${at} [data-redirect]`); return; }
      this.change(app, { mode: t.value }, `${app === 'umbrella' ? 'Invites are' : `${app} is`} on ${MODE_SAID[t.value]}.`, `${at} [data-mode]`);
      return;
    }
    if (t.matches('[data-redirect]')) {
      const list = addressList(t.value);
      if (!list.length) { note('Give at least one address to send to.', { tone: 'bad' }); return; }
      this.change(app, { mode: 'redirect', redirect: t.value }, `${app === 'umbrella' ? 'Every invite goes' : `${app} sends everything`} to ${list.join(', ')}.`, `${at} [data-redirect]`);
    }
  }
}

/* ---------- People: one list, a role per app ---------- */
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
class People extends HTMLElement {
  constructor() { super(); this.s = { people: [], requests: [], apps: [], roles: {}, canEdit: false, filter: {}, sort: { by: 'name', dir: 1 } }; }
  get app() { return this.getAttribute('app') || ''; }
  // React 19 sets a custom element's props as properties: app={...} lands here rather than throwing on a getter alone
  set app(v) { if (v != null && v !== this.getAttribute('app')) this.setAttribute('app', String(v)); }
  async connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';
    try { Object.assign(this.s, await call('GET', '/api/people')); }
    catch (e) { this.innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; return; }
    // this app's column first
    if (this.app && this.s.apps.includes(this.app)) this.s.apps = [this.app, ...this.s.apps.filter((a) => a !== this.app)];
    this.draw();
    // opened on one person: a search result, or the bell line of someone asking for access (umbrella's /settings?person=)
    const at = (this.getAttribute('person') || '').trim().toLowerCase();
    if (at && this.s.people.some((p) => p.email === at)) this.openPerson(at); else if (at) note(`${at} isn\u2019t on the list.`, { tone: 'bad' });
    this.addEventListener('change', (e) => this.onChange(e));
    this.addEventListener('click', (e) => this.onClick(e));
    // Escape on a person's page goes back to the list (not while the Add person popup is open: that closes itself)
    // (on the page, not this element: Safari leaves focus on the page itself after a tap, so a listener here would miss it)
    if (!this.onEsc) { this.onEsc = (e) => { if (e.key === 'Escape' && this.isConnected && this.open && !this.querySelector('dialog[open]') && !e.defaultPrevented) { e.preventDefault(); this.closePerson(); } }; document.addEventListener('keydown', this.onEsc); }
  }
  offIn(p, app) { return !!p.off?.[app]; }
  // a person as one value in a column's filter list (the header's menu): name, their role in an app, Sales Ops, on
  colValue(p, k) {
    if (k === 'name') return p.name || p.email;
    if (k === 'owner') return p.owner ? 'Yes' : 'No';
    if (k === 'on') return p.active ? 'Yes' : 'No';
    const app = k.slice(4), r = p.roles[app];
    return r ? `${r.replace('_', ' ')}${this.offIn(p, app) ? ' (switched off)' : ''}` : 'No access';
  }
  filtered() {
    const fs = Object.entries(this.s.filter).filter(([, f]) => isOn(f));
    let xs = this.s.people.filter((p) => fs.every(([k, f]) => passes(this.colValue(p, k), f)));
    const { by, dir } = this.s.sort;
    return xs.sort((a, b) => (by === 'seen' ? dir * ((Date.parse(b.seen_at || 0) || 0) - (Date.parse(a.seen_at || 0) || 0)) : dir * (a.name || a.email).localeCompare(b.name || b.email)));
  }
  roleCell(p, app, { field = false } = {}) {
    const dis = this.s.canEdit ? '' : ' disabled';
    const off = this.offIn(p, app);
    return `<span class="cell${off ? ' cell--off' : ''}"><select class="role${field ? ' m-input' : ''}${p.roles[app] ? '' : ' none'}" data-email="${esc(p.email)}" data-app="${app}" aria-label="${esc(p.name || p.email)} in ${app}"${dis}>
  <option value="">·</option>${this.s.roles[app].map((r) => `<option value="${r}"${p.roles[app] === r ? ' selected' : ''}>${esc(r.replace('_', ' '))}</option>`).join('')}</select>${p.roles[app] ? `<button class="m-switch m-switch--sm" role="switch" aria-checked="${!off}" data-app-on="${esc(p.email)}|${app}" aria-label="${esc(p.name || p.email)} can open ${app}" title="${off ? `Off for ${app}: they can’t open it` : `On for ${app}`}"${dis}></button>` : ''}</span>`;
  }
  rows() {
    const xs = this.filtered(), dis = this.s.canEdit ? '' : ' disabled';
    if (!xs.length) return `<tr><td colspan="${this.s.apps.length + 4}"><div class="m-empty"><div class="m-empty__title">No one matches</div>Clear a filter to see everyone.</div></td></tr>`;
    return xs.map((p) => `<tr class="${p.active ? '' : 'off'}${this.lit && p.email === this.lit ? ' m-just-added' : ''}" data-m-href="${esc(personHref(p))}"${this.s.canEdit ? '' : ' tabindex="0"'}>
    <td class="who"><div class="m-who">${face(p, { size: 28 })}<div><b class="m-people__name">${esc(p.name || p.email)}</b><button type="button" class="m-rowlink m-people__open" data-open-person="${esc(p.email)}">${esc(p.name || p.email)}</button><span>${esc(p.email).replace('@', '@<wbr>')}</span></div></div></td>
    ${this.s.apps.map((a) => `<td class="m-people__more" data-app="${a}">${this.roleCell(p, a)}</td>`).join('')}
    <td class="m-people__more" data-label="Owner"><button class="m-switch" role="switch" aria-checked="${!!p.owner}" data-owner="${esc(p.email)}" aria-label="${esc(p.name || p.email)} is Sales Ops"${dis}></button></td>
    <td class="when" data-label="Last in" title="${p.seen_at ? esc(day(p.seen_at, { weekday: true })) : ''}">${p.seen_at ? esc(ago(p.seen_at)) : '<span class="m-tag m-tag--state">not yet</span>'}</td>
    <td data-label="On"><button class="m-switch" role="switch" aria-checked="${!!p.active}" data-active="${esc(p.email)}" aria-label="${esc(p.name || p.email)} can sign in"${dis}></button></td></tr>`).join('');
  }
  head() {
    const f = this.s.filter, s = this.s.sort;
    const dir = (k) => (s.by === k ? (s.dir < 0 ? 'desc' : 'asc') : null);
    const only = (k, label, extra = '') => `<div class="th m-colhead">${extra}<span>${esc(label)}</span>${colButton({ key: k, label, on: isOn(f[k]) })}</div>`;
    return `<tr>
    <th>${headCell({ key: 'name', label: 'Person', sort: dir('name'), on: isOn(f.name) })}</th>
    ${this.s.apps.map((a) => `<th class="m-people__more">${only(`app:${a}`, a, mark(a, { size: 14, label: false }))}</th>`).join('')}
    <th class="m-people__more">${only('owner', 'Sales Ops')}</th>
    <th class="m-people__when">${headCell({ key: 'seen', label: 'Last in', sort: dir('seen'), menu: false })}</th>
    <th>${only('on', 'On')}</th></tr>`;
  }
  openMenu(btn) {
    const k = btn.dataset.colmenu, label = k.startsWith('app:') ? k.slice(4) : k === 'name' ? 'Person' : k === 'owner' ? 'Sales Ops' : 'On';
    openColMenu(btn, {
      label, values: valueCounts(this.s.people.map((p) => this.colValue(p, k))), filter: this.s.filter[k], sortable: k === 'name',
      sort: k === 'name' && this.s.sort.by === 'name' ? (this.s.sort.dir < 0 ? 'desc' : 'asc') : null,
      onSort: (d) => { this.s.sort = { by: 'name', dir: d === 'desc' ? -1 : 1 }; this.redrawRows(); },
      onFilter: (fv) => { if (fv) this.s.filter[k] = fv; else delete this.s.filter[k]; this.redrawRows(); this.querySelector(`[data-colmenu="${CSS.escape(k)}"]`)?.focus(); },
    });
  }
  requestsHtml() {
    if (!this.s.canEdit || !this.s.requests.length) return '';
    const byEmail = new Map(this.s.people.map((p) => [p.email, p]));
    return `<div class="m-requests">${this.s.requests.map((r) => {
      const p = byEmail.get(r.email);
      return `<div class="m-request">${mark(r.app, { size: 20, label: false })}<span class="grow"><b>${esc(p?.name || r.email)}</b> asked for <b>${esc(r.app)}</b> <span class="when">${esc(ago(r.asked_at))}</span></span>
      <select class="m-input" style="width:auto;height:1.875rem;padding:0 8px" data-give-role="${esc(r.email)}|${r.app}" aria-label="Role in ${r.app}">${this.s.roles[r.app].map((x, i) => `<option value="${x}"${i === this.s.roles[r.app].length - 1 ? ' selected' : ''}>${esc(x.replace('_', ' '))}</option>`).join('')}</select>
      <button class="m-btn m-btn--primary m-btn--sm" data-give="${esc(r.email)}|${r.app}">Give access</button>
      <button class="m-btn m-btn--quiet m-btn--sm" data-decline="${esc(r.email)}|${r.app}">Decline</button></div>`;
    }).join('')}</div>`;
  }
  draw() {
    if (this.open && !this.s.people.some((p) => p.email === this.open)) this.open = null;   // gone from the list
    const on = this.s.people.filter((p) => p.active).length;
    this.innerHTML = `<div class="m-set__head"><h2 class="m-set__title">people</h2><span class="m-count">${on}</span><span class="grow"></span>
      ${this.s.canEdit ? `<button class="m-btn m-btn--primary m-btn--sm" data-add>${icon('plus', { size: 14 })}Add person</button>` : ''}</div>
    ${this.s.canEdit ? '<p class="m-set__lede">Everyone on the list and their role in each app. Switch an app off to keep someone’s role there without letting them in.</p>'
      : `<p class="m-set__ro">${umb()}Set by Sales Ops. You can see these, not change them.</p>`}
    ${this.requestsHtml()}
    ${this.open && this.s.people.some((p) => p.email === this.open) ? this.personHtml(this.s.people.find((p) => p.email === this.open))
    : `<div class="m-set__scroll m-people__fit"><table class="m-grid m-people${this.s.canEdit ? ' m-people--pages' : ''}"><thead>${this.head()}</thead><tbody>${this.rows()}</tbody></table></div>`}
    ${this.s.canEdit ? this.dialogHtml() : ''}${this.s.canEdit && this.open && this.s.people.some((p) => p.email === this.open) ? this.emailDialogHtml(this.s.people.find((p) => p.email === this.open)) : ''}`;
  }
  // Change email (Sales Ops, on a person's own page): the button beside the address and the popup it opens. You can't change your own
  // here (umbrella says so too): you'd be signed out of it.
  changeEmailHtml(p) {
    if (!this.s.canEdit) return '';
    const mine = headerMe()?.email === p.email;
    return ` <button type="button" class="m-btn m-btn--quiet m-btn--sm" data-change-email${mine ? ' disabled title="Ask another Sales Ops owner to change your own address."' : ''}>Change email</button>`;
  }
  // Their invitation (Dec 22), on their own page: umbrella sends one email for every app. p.invite is what umbrella says:
  //   { at, waiting: { at, apps, first } | null, held }   at: when one last reached them; waiting: one that goes by itself
  //   shortly (a few minutes after the last change); held: why the last one didn't go
  inviteSaid(p) {
    const v = p.invite || {};
    if (v.waiting) return `${v.waiting.first ? 'Invite' : `Email about ${andList(v.waiting.apps)}`} goes at ${time(v.waiting.at, { zone: true })}`;
    if (v.held) return `Invite not sent: ${v.held}`;
    return v.at ? `Invited ${day(v.at)}` : 'No invite sent from here yet';
  }
  inviteHtml(p) {
    if (!this.s.canEdit || !p.invite) return '';
    const v = p.invite, none = !p.active ? 'They’re switched off.' : !this.s.apps.some((a) => p.roles[a] && !this.offIn(p, a)) ? 'Give them an app first.' : '';
    return `<div class="m-detail__sub">${esc(this.inviteSaid(p))} <button type="button" class="m-btn m-btn--quiet m-btn--sm" data-invite="${esc(p.email)}"${none ? ` disabled title="${none}"` : ''}>${v.waiting ? 'Send now' : v.at ? 'Send again' : 'Send invite'}</button></div>`;
  }
  emailDialogHtml(p) {
    return `<dialog class="m-dialog" data-email-dialog><form method="dialog" novalidate>
    <h2>Change email</h2>
    <div class="m-field"><label class="m-label" for="mp-newemail">New email for ${esc(p.name || p.email)}</label><input class="m-input" id="mp-newemail" type="email" required autocomplete="off"><div class="m-error" data-err hidden></div>
      <div class="m-app__hint">Their roles, requests, email choices, comments and rep entry move to the new address. Past activity keeps the old one. They sign in again with the new address.</div></div>
    <div class="m-dialog__actions"><button type="button" class="m-btn m-btn--secondary m-btn--sm" data-email-cancel>Cancel</button><button class="m-btn m-btn--primary m-btn--sm" data-email-save value="save">Change</button></div>
  </form></dialog>`;
  }
  // A person's own page (Jared, Dec 15): where the list is too narrow for every app (an iPad beside the Settings menu,
  // a phone) it shows each person's name, when they were last in and whether they can sign in; the name opens this page
  // for their role and switch in every app and Sales Ops. The controls are the list's own, so a change saves the same way.
  personHtml(p) {
    const dis = this.s.canEdit ? '' : ' disabled', who = esc(p.name || p.email);
    const sw = (attr, on, label, said) => `<label class="m-people__switch"><button type="button" class="m-switch" role="switch" aria-checked="${!!on}" ${attr}="${esc(p.email)}" aria-label="${who} ${said}"${dis}></button>${label}</label>`;
    return `<div class="m-detail m-people__page" data-m-href="${esc(personHref(p))}">
    <button type="button" class="m-detail__back" data-people-back>People</button>
    <div class="m-who">${face(p, { size: 40 })}<div><div class="m-label">Person</div><h3 class="m-detail__title">${who}</h3>
      <div class="m-detail__sub${this.lit === p.email ? ' m-just-added' : ''}">${esc(p.email)}${this.changeEmailHtml(p)} · ${p.seen_at ? `last in ${esc(ago(p.seen_at))}` : 'not in yet'}</div>${this.inviteHtml(p)}</div></div>
    <div class="m-detail__fields">
      ${this.s.apps.map((a) => `<div class="m-field"><span class="m-label m-people__app">${mark(a, { size: 14, label: false })}${esc(a)}</span>${this.roleCell(p, a, { field: true })}</div>`).join('')}
      ${sw('data-owner', p.owner, 'Sales Ops: can change shared settings', 'is Sales Ops')}
      ${sw('data-active', p.active, 'Can sign in', 'can sign in')}
    </div></div>`;
  }
  openPerson(email) {
    this.open = email; this.draw();
    const pg = this.querySelector('.m-people__page');
    pg?.scrollIntoView({ block: 'nearest' });
    pg?.querySelector('[data-people-back]')?.focus({ preventScroll: true });
  }
  // back to the list, at the person's row
  closePerson() {
    const at = this.open; this.open = null; this.draw();
    const link = at && this.querySelector(`[data-open-person="${CSS.escape(at)}"]`);
    if (link) { link.closest('tr')?.scrollIntoView({ block: 'center' }); link.focus({ preventScroll: true }); }
  }
  redrawRows(head = true) {
    if (this.open) {   // a person's page is drawn whole; the control that was in focus keeps it
      const a = document.activeElement, keys = ['data-owner', 'data-active', 'data-app-on', 'data-app'];
      const k = a && this.contains(a) ? keys.find((x) => a.hasAttribute(x)) : null, v = k && a.getAttribute(k);
      this.draw();
      if (k) this.querySelector(`.m-people__page [${k}="${CSS.escape(v)}"]`)?.focus({ preventScroll: true });
      return;
    }
    this.querySelector('tbody').innerHTML = this.rows(); if (head) this.querySelector('thead').innerHTML = this.head();
  }
  dialogHtml() {
    return `<dialog class="m-dialog"><form method="dialog" novalidate>
    <h2>Add person</h2>
    <div class="m-field"><label class="m-label" for="mp-email">Email</label><input class="m-input" id="mp-email" type="email" required autocomplete="off"><div class="m-error" data-err hidden></div></div>
    <div class="m-field"><label class="m-label" for="mp-name">Name</label><input class="m-input" id="mp-name" autocomplete="off"></div>
    <div class="m-dialog__roles">${this.s.apps.map((a) => `<div class="m-field"><label class="m-label" for="mp-${a}">${a}</label><select class="m-input" id="mp-${a}"><option value="">No access</option>${this.s.roles[a].map((r) => `<option value="${r}">${esc(r.replace('_', ' '))}</option>`).join('')}</select></div>`).join('')}</div>
    <label style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" id="mp-owner"> Sales Ops (can change shared settings)</label>
    <div class="m-dialog__actions"><button class="m-btn m-btn--secondary m-btn--sm" value="cancel" formnovalidate>Cancel</button><button class="m-btn m-btn--primary m-btn--sm" data-save value="save">Add</button></div>
  </form></dialog>`;
  }
  async save(email, change, { undoTo, say } = {}) {
    const before = this.s.people.find((p) => p.email === email);
    try {
      const { person } = await call('PUT', '/api/people', { email, ...change });
      this.s.people = this.s.people.map((p) => (p.email === email ? person : p));
      this.redrawRows();
      // given an app: their email about it waits a few minutes, so say when it goes
      const goes = person.invite?.waiting, had = before?.invite?.waiting?.apps || [];
      if (say) note(goes?.apps.some((a) => !had.includes(a)) ? `${say} They’re emailed at ${time(goes.at)}.` : say, { tone: 'ok', undo: undoTo ? () => this.save(email, undoTo(before), {}) : undefined });
    } catch (e) { note(e.message, { tone: 'bad' }); this.redrawRows(); }
  }
  onChange(e) {
    const t = e.target;
    if (t.classList.contains('role') && this.s.canEdit) {
      const p = this.s.people.find((x) => x.email === t.dataset.email), app = t.dataset.app;
      const roles = { ...p.roles, [app]: t.value || undefined };
      if (!t.value) delete roles[app];
      this.save(p.email, { roles }, { say: t.value ? `${p.name || p.email} is ${t.value.replace('_', ' ')} in ${app}.` : `${p.name || p.email} is out of ${app}.`, undoTo: (b) => ({ roles: b.roles }) });
    }
  }
  async onClick(e) {
    const t = e.target.closest('button');
    if (!t || !this.contains(t)) return;
    const S = this.s, find = (email) => S.people.find((x) => x.email === email);
    if (t.dataset.colmenu) { this.openMenu(t); return; }
    if (t.dataset.sort) { S.sort = { by: t.dataset.sort, dir: S.sort.by === t.dataset.sort ? -S.sort.dir : 1 }; this.redrawRows(); return; }
    if (t.dataset.openPerson) { this.openPerson(t.dataset.openPerson); return; }
    if (t.hasAttribute('data-people-back')) { this.closePerson(); return; }
    if (!S.canEdit) return;
    if (t.dataset.owner) { const p = find(t.dataset.owner); this.save(p.email, { owner: !p.owner }, { say: `${p.name || p.email} ${p.owner ? 'is no longer Sales Ops' : 'is Sales Ops'}.`, undoTo: (b) => ({ owner: b.owner }) }); return; }
    if (t.dataset.appOn) {
      const [email, app] = t.dataset.appOn.split('|'), p = find(email);
      const off = { ...(p.off || {}), [app]: !this.offIn(p, app) };
      this.save(p.email, { off }, { say: `${p.name || p.email} is ${off[app] ? 'off' : 'on'} for ${app}.`, undoTo: (b) => ({ off: b.off || {} }) });
      return;
    }
    if (t.dataset.invite) {
      const p = find(t.dataset.invite);
      t.disabled = true;
      try {
        const { person, sent } = await call('POST', '/api/people/invite', { email: p.email });
        S.people = S.people.map((x) => (x.email === p.email ? person : x));
        note(sent ? `${p.name || p.email} was sent the email.` : `Not sent: ${person.invite?.held || 'nothing to send.'}`, { tone: sent ? 'ok' : 'bad' });
      } catch (x) { note(x.message, { tone: 'bad' }); }
      this.draw();
      this.querySelector('[data-invite]')?.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.active) { const p = find(t.dataset.active); this.save(p.email, { active: !p.active }, { say: `${p.name || p.email} ${p.active ? 'is switched off' : 'can sign in again'}.`, undoTo: (b) => ({ active: b.active }) }); return; }
    if (t.dataset.give) {
      const [email, app] = t.dataset.give.split('|');
      const role = this.querySelector(`[data-give-role="${CSS.escape(t.dataset.give)}"]`).value, p = find(email);
      await this.save(email, { roles: { ...(p?.roles || {}), [app]: role } }, { say: `${p?.name || email} is ${role.replace('_', ' ')} in ${app}.` });
      S.requests = S.requests.filter((r) => !(r.email === email && r.app === app));
      this.draw();
      return;
    }
    if (t.dataset.decline) {
      const [email, app] = t.dataset.decline.split('|');
      try { await call('POST', '/api/requests', { email, app }); S.requests = S.requests.filter((r) => !(r.email === email && r.app === app)); this.draw(); note('Declined.', { tone: 'navy' }); } catch (err) { note(err.message, { tone: 'bad' }); }
      return;
    }
    if (t.hasAttribute('data-add')) { this.querySelector('dialog').showModal(); this.querySelector('#mp-email').focus(); return; }
    if (t.hasAttribute('data-change-email')) {   // opens clean: nothing typed, no refusal left from the last try
      const d = this.querySelector('dialog[data-email-dialog]'), input = d?.querySelector('#mp-newemail');
      if (d) { input.value = ''; input.removeAttribute('aria-invalid'); d.querySelector('[data-err]').hidden = true; d.showModal(); input.focus(); }
      return;
    }
    if (t.hasAttribute('data-email-cancel')) { this.querySelector('dialog[data-email-dialog]')?.close(); return; }
    if (t.hasAttribute('data-email-save')) {
      e.preventDefault();
      const d = this.querySelector('dialog[data-email-dialog]'), input = d.querySelector('#mp-newemail'), err = d.querySelector('[data-err]'), from = this.open;
      t.disabled = true;
      try {
        const { person } = await call('POST', '/api/people/email', { from, to: input.value.trim() });
        S.people = S.people.map((p) => (p.email === from ? person : p));
        S.requests = S.requests.map((r) => (r.email === from ? { ...r, email: person.email } : r));
        d.close();
        this.lit = person.email; this.open = person.email; this.draw();   // the same page, at the new address, lit for a moment
        setTimeout(() => { this.lit = null; }, 2000);
        note(`${person.name ? `${person.name}’s` : 'Their'} email is now ${person.email}.`, { tone: 'ok' });
      } catch (x) { err.textContent = x.message; err.hidden = false; input.setAttribute('aria-invalid', 'true'); }
      finally { t.disabled = false; }
      return;
    }
    if (t.hasAttribute('data-save')) {
      e.preventDefault();
      const email = this.querySelector('#mp-email').value.trim(), err = this.querySelector('[data-err]');
      const roles = Object.fromEntries(S.apps.map((a) => [a, this.querySelector(`#mp-${a}`).value]).filter(([, r]) => r));
      try {
        const { person } = await call('POST', '/api/people', { email, name: this.querySelector('#mp-name').value, owner: this.querySelector('#mp-owner').checked, roles });
        S.people.push(person);
        this.querySelector('dialog').close();
        this.lit = person.email; this.open = null; this.draw();   // back to the list, where the new row lights up
        setTimeout(() => { this.lit = null; }, 2000);
        requestAnimationFrame(() => this.querySelector('.m-just-added')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        const v = person.invite;
        note(`${person.name || person.email} added.${v?.at ? ' Invite sent.' : v?.held ? ` Invite not sent: ${v.held}` : ''}`, { tone: 'ok' });
      } catch (x) { err.textContent = x.message; err.hidden = false; this.querySelector('#mp-email').setAttribute('aria-invalid', 'true'); }
    }
  }
}

/* ---------- Activity > Changes: the one log ---------- */
class Changes extends HTMLElement {
  get app() { return this.getAttribute('app') || ''; }
  // React 19 sets a custom element's props as properties: app={...} lands here rather than throwing on a getter alone
  set app(v) { if (v != null && v !== this.getAttribute('app')) this.setAttribute('app', String(v)); }
  async connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.f = {};
    this.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';
    try {
      // an owner sees every app's changes; anyone else, this app's (umbrella says which)
      let r;
      try { r = await call('GET', '/api/activity?limit=500'); this.all = true; this.scope = r.scope || null; this.mine = Array.isArray(r.apps) ? r.apps : null; }
      catch (e) { if (e.status !== 403 || !this.app) throw e; r = await call('GET', `/api/activity?app=${encodeURIComponent(this.app)}&limit=500`); this.all = false; }
      this.items = r.items || [];
    } catch (e) { this.innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; return; }
    if (this.all && this.app) this.f.app = { keep: [this.app] };
    this.draw();
    this.addEventListener('click', (e) => {
      const b = e.target.closest('[data-colmenu]');
      if (!b) return;
      const k = b.dataset.colmenu;
      openColMenu(b, { label: CHANGE_COLS[k], sortable: false, values: valueCounts(this.items.map((i) => changeValue(i, k))), filter: this.f[k],
        onFilter: (fv) => { if (fv) this.f[k] = fv; else delete this.f[k]; this.draw(); this.querySelector(`[data-colmenu="${k}"]`)?.focus(); } });
    });
  }
  rows() {
    const fs = Object.entries(this.f).filter(([, f]) => isOn(f));
    const xs = this.items.filter((i) => fs.every(([k, f]) => passes(changeValue(i, k), f)));
    if (!xs.length) return `<tr><td colspan="4"><div class="m-empty"><div class="m-empty__title">Nothing yet</div>Changes show here as they're made.</div></td></tr>`;
    return xs.map((i) => `<tr><td class="when" data-label="When" title="${esc(day(i.at, { weekday: true }))}">${esc(ago(i.at))}</td><td data-label="Who">${esc(i.by)}</td><td data-label="App"><span class="m-set__app">${mark(i.app, { size: 14, label: false })}${esc(i.app)}</span></td>
      <td data-label="What"><div>${esc(i.what)} ${i.target ? (i.href ? `<a href="${esc(i.href)}"><b>${esc(i.target)}</b></a>` : `<b>${esc(i.target)}</b>`) : ''}${diff(i)}</div></td></tr>`).join('');
  }
  draw() {
    const col = (k) => `<th><div class="th m-colhead"><span>${CHANGE_COLS[k]}</span>${colButton({ key: k, label: CHANGE_COLS[k], on: isOn(this.f[k]) })}</div></th>`;
    this.innerHTML = `<div class="m-set__head"><h2 class="m-set__title">changes</h2></div>
    <p class="m-set__lede">${esc(changesLede(this))}</p>
    <div class="m-set__scroll"><table class="m-grid"><thead><tr><th><div class="th">When</div></th>${col('who')}${this.all ? col('app') : '<th><div class="th">App</div></th>'}${col('what')}</tr></thead><tbody>${this.rows()}</tbody></table></div>`;
  }
}
// the line under the heading: every app for Sales Ops; anyone else, their own apps (umbrella's scope and apps, Dec 15);
// an umbrella that doesn't say scope (before Dec 15) is read as before
export function changesLede({ all, scope, mine, app }) {
  if (!all || scope === 'app') return `Every change in ${(scope === 'app' && mine?.[0]) || app}, newest first.`;
  if (scope === 'yours') return mine?.length === 1 ? `Every change in ${mine[0]}, newest first.` : mine?.length ? `Every change in your apps (${mine.join(', ')}), newest first.` : 'Every change in your apps, newest first.';
  return 'Every change in every app, newest first.';
}
// the columns of the log a header's menu filters, and a change as one value in each
const CHANGE_COLS = { who: 'Who', app: 'App', what: 'What' };
const changeValue = (i, k) => (k === 'who' ? String(i.by ?? '') : k === 'app' ? String(i.app ?? '') : String(i.what ?? ''));
// what a change to the people list changed: roles, switched on or off, Sales Ops
function diff(i) {
  const rolesOf = (x) => (!x?.roles ? {} : Array.isArray(x.roles) ? Object.fromEntries(x.roles.map((r) => [r.app, r.role])) : x.roles);
  const b = rolesOf(i.before), a = rolesOf(i.after), parts = [];
  for (const app of new Set([...Object.keys(b), ...Object.keys(a)])) if (b[app] !== a[app]) parts.push(`${app}: ${b[app] || '·'} → ${a[app] || '·'}`);
  if (i.before && i.after) {
    if (!!i.before.active !== !!i.after.active) parts.push(i.after.active ? 'switched on' : 'switched off');
    if (!!i.before.owner !== !!i.after.owner) parts.push(i.after.owner ? 'made Sales Ops' : 'no longer Sales Ops');
  }
  return parts.length ? `<div class="when">${esc(parts.join(' · '))}</div>` : '';
}

if (!customElements.get('mammoth-settings-nav')) customElements.define('mammoth-settings-nav', SettingsNav);
if (!customElements.get('mammoth-people')) customElements.define('mammoth-people', People);
if (!customElements.get('mammoth-changes')) customElements.define('mammoth-changes', Changes);
if (!customElements.get('mammoth-email')) customElements.define('mammoth-email', Email);
window.mammoth = Object.assign(window.mammoth || {}, { SHARED_PAGES, SETTINGS_PATH });
