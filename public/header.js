// <mammoth-header>: the one header every app uses, served once from umbrella (/kit/v1/header.js).
// Works the same in a React app and a plain-JS one: load kit.css and this file, then
//   <mammoth-header app="core" page="your stores" tabs='[{"label":"Dashboard","href":"/"},...]' data-loaded="2026-12-03T13:12:00Z"></mammoth-header>
// It asks umbrella who's signed in (the shared cookie), sends anyone signed out to the one sign-in page, and draws:
// the Mammoth logo, the app's mark and name (opening the switcher), the tabs, the data chip, search (Ctrl K), the link
// icon, the bell with its count, and the account menu. On a phone the tabs move to a bar along the bottom.
// Arriving from another app through the switcher, the header plays the switch: dark, the app's animation builds,
// holds, plays out, and the header builds back in: about 3 s in all (--m-dur-brand; it was 7.5 s), the page's content
// showing from about a second in. Off with reduced motion.
// Search (Ctrl K, Dec 10) finds anything in every app the person can open: orders, customers, products, lines, Settings,
// pages, people, licences and addresses (umbrella's /api/search asks each app, src/search.js). It asks as they type
// (from two characters, once typing pauses), groups what comes back by kind with each app's mark, and moves with the
// arrow keys; Enter opens, Esc closes.
// Events it sends (on the element, bubbling): mammoth:search {q}, mammoth:tour, mammoth:save, mammoth:me {me},
// mammoth:viewas, mammoth:lang {lang}, mammoth:share {view, url, said, wait} (the link icon: the page answers with bindShare).
// An app's own pieces go in as light children: slot="tabs" (its screens, in the middle of the bar) and slot="presence"
// (who's here, beside the icons). The account menu is the same in every app (Settings, Email settings, View as,
// Language, theme, tour, sign out) and takes nothing of an app's own: its Settings opens umbrella's Settings at the
// app's part (/settings/core; settings="rules" opens that page of it, /settings/core/rules), and settings-count puts a
// count beside it. The data chip (data-loaded, data-state) shows the kit's tooltip card on hover, focus or a tap (the source, how long ago, the exact time, its status, and, when the app gives them, data-next, data-source, data-sources and data-problems), and a
// click opens umbrella's Data health with the app picked (/settings/health?app=core). The switcher's last row is umbrella's app chooser. view-as
// says the app does View as itself (the menu row sends mammoth:viewas). The Mammoth logo goes to the app's home screen:
// its root, or home="<address>"; in umbrella, the app chooser.
import { mark, favicon, APPS } from './src/marks.js';
import { icon } from './src/icons.js';
import { animation, BASE_CSS, SWITCH_CSS } from './src/anim.js';
import { tabTitle, time, ago } from './src/format.js';
import { face, hasPicture, watchFaces } from './src/face.js';
import { dataSaid, dataTip } from './src/info.js';
import { THEMES, readTheme, currentTheme, applyTheme, saveTheme, startTheme } from './src/theme.js';
import { install as infoTips } from './info.js';   // the "i" tooltip, in every app the header is in (Dec 9), and in the header (the data chip)
import './context-menu.js';   // the right-click menu on a marked record or card (Dec 17, docs/context-menu.md); nothing happens until an app marks one
import { DEBOUNCE_MS, RECENT_KEY, asks, groupsFrom, moved, remembered } from './src/search.js';
import { arrivingThread } from './src/comments.js';
import { shareLink, deniedUrl, signInHref } from './src/share.js';   // the link icon asks the page what it is looking at (docs/share.md)
import { mReduced, mDur, mRetime, mJustAdded } from './motion.js';   // the kit's motion rule: tokens, and one reduced-motion check (docs/motion.md)

// one line about each app, under its name in the switcher
export const ABOUT = { build: 'forecast, stock and the build plan', core: 'core retail slots and goals', ecomm: 'listings, copy and photos', leads: 'new doors and win-backs', spiff: 'goal and payout', survey: 'store questions' };
const KIT = new URL('.', import.meta.url).href;            // .../kit/v1/
const UMBRELLA = new URL('../../', KIT).href.replace(/\/$/, '');
// the languages the apps can be read in, each named in its own language; only these apps are translated so far
const LANGS = [['en', 'English'], ['fil', 'Filipino'], ['ceb', 'Bisaya'], ['es', 'Español']];
const LANG_APPS = ['ecomm'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = (name, email) => (String(name || email || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase();

// the theme: follows the system unless the account menu set one. Kept in a cookie on the parent domain so one choice
// reaches every app (each is its own site, and localStorage is per site), and mirrored to umbrella (src/theme.js)
export { applyTheme };
const isDark = () => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);

// a toast goes out over --m-dur-fast (kit.css .m-note--out); at once for reduced motion
function leaveNote(n) {
  const ms = mDur('fast');
  if (!ms) { n.remove(); return; }
  n.classList.add('m-note--out');
  setTimeout(() => n.remove(), ms);
}

// pop-up messages, bottom left, coloured by outcome: ok (with Undo, ten seconds), bad (stays until closed), navy
export function note(text, { tone = 'ok', undo, action, onAction, field, stay } = {}) {
  let box = document.querySelector('.m-notes');
  if (!box) { box = document.createElement('div'); box.className = 'm-notes'; box.setAttribute('role', 'status'); document.body.append(box); }
  const n = document.createElement('div');
  n.className = `m-note m-note--${tone}`;
  n.innerHTML = `<span>${esc(text)}</span>`;
  const act = undo ? 'Undo' : action;
  if (act) { const b = document.createElement('button'); b.type = 'button'; b.textContent = act; b.onclick = () => { (undo || onAction)?.(); leaveNote(n); }; n.append(b); }
  // a link to copy by hand (field): shown in a box that is selected, and kept until closed
  if (field) { const i = document.createElement('input'); i.className = 'm-note__field'; i.readOnly = true; i.value = field; i.setAttribute('aria-label', text); i.onfocus = () => i.select(); n.append(i); setTimeout(() => { i.focus(); i.select(); }, 0); }
  if (tone === 'bad' || stay) { const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.innerHTML = icon('close', { size: 12 }); x.onclick = () => leaveNote(n); n.append(x); }
  box.append(n);
  if (tone !== 'bad' && !stay) setTimeout(() => leaveNote(n), 10000);
  return n;
}

const CSS = `
:host { display: block; font-family: var(--m-sans); color: var(--m-ink); --h: 3.5rem; }
* { box-sizing: border-box; }
button { all: unset; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; position: relative; }
button:focus-visible, a:focus-visible, .chip:focus-visible { box-shadow: var(--m-focus); outline: none; }
a { color: inherit; text-decoration: none; }
.bar { position: relative; height: var(--h); display: flex; align-items: center; gap: .875rem; padding: 0 1.25rem; background: var(--m-card); border-bottom: 1px solid var(--m-line); }
.logo { height: 1.25rem; display: block; }
.home { display: inline-flex; align-items: center; height: 40px; }
.div { width: 1px; height: 1.625rem; background: var(--m-line); }
.app { gap: .625rem; height: 40px; padding: 0 .25rem; }
.word { font: 600 1.375rem/1 var(--m-display); letter-spacing: -.03em; color: var(--m-ink); }
.word i { font-style: normal; color: var(--m-navy); }
.tabs { display: flex; gap: 1.375rem; margin: 0 auto; height: 100%; }
.tab { display: flex; align-items: center; height: 100%; border-bottom: 2px solid transparent; font: 600 .71875rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; color: var(--m-muted); }
.tab[aria-current="page"] { color: var(--m-ink); border-bottom-color: var(--m-navy); }
.right { display: flex; align-items: center; gap: .375rem; margin-left: auto; }
.tabs + .right { margin-left: 0; }
.chip { display: inline-flex; align-items: center; gap: .5rem; padding: 0 .5rem; height: 32px; font: 600 .71875rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; }
.sq { width: .5rem; height: .5rem; background: var(--m-ok); }
.sq.late { background: var(--m-late); } .sq.failed { background: var(--m-bad); }
.ic { width: 40px; height: 40px; }
.count { position: absolute; top: .25rem; right: 2px; min-width: 1rem; height: 1rem; padding: 0 .25rem; background: var(--m-navy); color: #fff; font: 600 .625rem/1rem var(--m-sans); text-align: center; }
.me { width: 2.125rem; height: 2.125rem; background: var(--m-ink); color: var(--m-page); font: 600 .75rem/1 var(--m-sans); margin-left: .25rem; }
.me .m-face { width: 2.125rem; height: 2.125rem; border-radius: 50%; overflow: hidden; display: inline-flex; } .me .m-face img { width: 100%; height: 100%; object-fit: cover; display: block; } .me:has(.m-face) { padding: 0; border: 0; background: transparent; }
.tip { position: absolute; top: calc(100% + .5rem); left: 50%; transform: translateX(-50%); box-sizing: border-box; background: var(--m-card); color: var(--m-ink); border: 1px solid var(--m-line); box-shadow: 0 6px 20px rgba(0, 0, 0, .14); font: 500 .75rem/1.2 var(--m-sans); padding: .3125rem .5625rem; white-space: nowrap; pointer-events: none; opacity: 0; translate: 0 -4px; transition: opacity var(--m-dur-fast) var(--m-ease) .4s, translate var(--m-dur-fast) var(--m-ease) .4s; z-index: 30; }
.tip::before { content: ""; position: absolute; bottom: 100%; left: 50%; width: .5625rem; height: .5625rem; margin: 0 0 -.3125rem -.3125rem; box-sizing: border-box; background: var(--m-card); border: solid var(--m-line); border-width: 1px 0 0 1px; transform: rotate(45deg); }
.tip kbd { margin-left: .5rem; padding: 0 .25rem; border: 1px solid var(--m-line); background: var(--m-sunken); color: var(--m-muted); font: inherit; font-size: .65625rem; }
button:hover .tip, button:focus-visible .tip { opacity: 1; translate: none; }
.menu { position: absolute; top: calc(var(--h) - .25rem); z-index: 40; background: var(--m-card); border: 1px solid var(--m-line); box-shadow: 0 10px 28px rgba(0,0,0,.14); min-width: 16.25rem; }
.menu[hidden] { display: none; }
@keyframes mPop { from { opacity: 0; translate: 0 4px; } to { opacity: 1; translate: none; } }
.menu:not([hidden]) { animation: mPop var(--m-dur-fast) var(--m-ease) backwards; }   /* a menu pops in; closing is instant (kit.css .m-pop) */
.menu .row { box-sizing: border-box; display: flex; align-items: center; justify-content: flex-start; gap: .625rem; width: 100%; padding: .625rem .875rem; border-top: 1px solid var(--m-line); font-size: .8125rem; }
.menu .row:first-child { border-top: 0; }
.menu .row:hover { background: var(--m-sunken); }
.menu .row.off { opacity: .5; }
.menu .role { color: var(--m-muted); font-size: .75rem; }
.menu .ask { margin-left: auto; color: var(--m-navy); font-size: .75rem; }
.menu .push { margin-left: auto; }
.menu .lab, .res .lab { padding: .5rem .875rem .25rem; font: 600 .625rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; color: var(--m-muted); background: var(--m-sunken); border-top: 1px solid var(--m-line); }
/* the theme toggle is the kit's one toggle look (kit.css .m-seg, docs/toggles.md), copied here because this is a shadow root */
.menu .seg { display: inline-flex; gap: .75rem; margin-left: auto; }
.menu .seg button { box-sizing: border-box; min-width: 24px; min-height: 24px; border-bottom: 2px solid transparent; font: 500 .6875rem/1.2 var(--m-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--m-muted); transition: color var(--m-dur-fast) var(--m-ease), border-color var(--m-dur-fast) var(--m-ease); }
.menu .seg button:hover, .menu .seg button[aria-pressed="true"] { color: var(--m-ink); }
.menu .seg button[aria-pressed="true"] { border-bottom-color: var(--m-ink); }
@media (pointer: coarse) { .menu .seg button { min-width: 44px; min-height: 44px; } }
.switcher { left: 7.5rem; } .acct { right: 1.25rem; } .bellm { right: 4.375rem; width: 22.5rem; }
.panel { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,.25); display: flex; justify-content: center; padding-top: 12vh; }
.panel[hidden] { display: none; }
.box { width: min(35rem, 92vw); background: var(--m-card); border: 1px solid var(--m-line); box-shadow: 0 14px 34px rgba(0,0,0,.18); align-self: flex-start; }
.box input { all: unset; flex: 1; font: 400 .9375rem/1 var(--m-sans); color: var(--m-ink); }
.box .top { display: flex; align-items: center; gap: .625rem; padding: .75rem .875rem; border-bottom: 1px solid var(--m-line); }
.box .res { max-height: 50vh; overflow: auto; }
/* the kit's scroll bar (kit.css "every other bar"), copied here because this is a shadow root */
@media (hover: hover) and (pointer: fine) {
  .box .res::-webkit-scrollbar { width: .625rem; background: transparent; }
  .box .res::-webkit-scrollbar-track { background: transparent; }
  .box .res::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
  .box .res::-webkit-scrollbar-thumb { background-color: var(--m-grey); background-clip: padding-box; border: 2px solid transparent; }
  .box .res::-webkit-scrollbar-thumb:hover { background-color: var(--m-muted); }
}
.box .hint { display: flex; gap: .875rem; padding: .5rem .875rem; border-top: 1px solid var(--m-line); font-size: .6875rem; color: var(--m-muted); }
.box .empty { padding: 1.125rem .875rem; color: var(--m-muted); font-size: .8125rem; }
/* search's results: the bell's group labels and rows (each kind a group, each row the app's mark), the row the arrow keys
   are on shaded; a number (an order's total, a customer number) on the right in the kit's figure font */
.res .row { display: flex; align-items: center; gap: .625rem; padding: .5rem .875rem; border-top: 1px solid var(--m-line); font-size: .8125rem; color: var(--m-ink); }
.res .lab + .row { border-top: 0; }
.res .row:hover, .res .row.on { background: var(--m-sunken); }
.res .row svg { flex: none; }
.res .nm { display: flex; flex-direction: column; gap: .1875rem; flex: 1; min-width: 0; }
.res .nm b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.res .nm span { font-size: .71875rem; color: var(--m-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.res .fig { flex: none; font-size: .75rem; color: var(--m-muted); }
.m-figure { font-family: var(--m-mono); font-variant-numeric: tabular-nums; }
.res .quiet { padding: .5rem .875rem; border-top: 1px solid var(--m-line); font-size: .71875rem; color: var(--m-muted); }
.res .recent { display: inline; color: var(--m-navy); }
.unread { width: .375rem; height: .375rem; background: var(--m-navy); flex: none; }
/* an app's own tabs (light children with slot="tabs") sit in the middle */
.tabslot { display: flex; align-items: stretch; height: 100%; margin: 0 auto; }
.tabslot + .right { margin-left: 0; }
::slotted([slot="tabs"]) { display: flex; align-items: stretch; height: 100%; }
.menu .row .m-count { margin-left: auto; }
.menu .langrow select { margin-left: auto; height: 1.75rem; padding: 0 .375rem; border: 1px solid var(--m-line); background: var(--m-card); color: var(--m-ink); font: 400 .78125rem/1 var(--m-sans); }
.menu .who { flex-direction: column; align-items: flex-start; gap: .25rem; }
.menu .who .role { font: 600 .65625rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; }
.switcher { min-width: 21.25rem; }
.switcher .app-row { align-items: flex-start; }
.switcher .app-row svg { margin-top: 2px; flex: none; }
.switcher .nm { display: flex; flex-direction: column; gap: .1875rem; flex: 1; }
.switcher .nm b { font: 600 .9375rem/1 var(--m-display); letter-spacing: -.02em; } .switcher .nm b i { font-style: normal; color: var(--m-navy); }
.switcher .nm span { font-size: .75rem; color: var(--m-muted); }
.switcher .side { display: flex; align-items: center; gap: .5rem; margin-left: auto; }
.switcher .here { font: 600 .625rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; color: var(--m-navy); }
.switcher .rtag { font: 600 .625rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; color: var(--m-muted); }
.switcher .heads { display: flex; justify-content: space-between; padding: .5rem .875rem; font: 600 .625rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; color: var(--m-muted); background: var(--m-sunken); }
.switcher .set span { color: var(--m-muted); font-size: .75rem; }
.app.only { cursor: default; }
/* Settings has something waiting: a dot on the account button, the count beside Settings in its menu */
.me { position: relative; } .me .dot { position: absolute; top: 0; right: 0; width: .625rem; height: .625rem; background: var(--m-navy); border: 2px solid var(--m-card); box-sizing: border-box; }
.m-count { display: inline-flex; min-width: 1rem; height: 1rem; padding: 0 .25rem; align-items: center; justify-content: center; background: var(--m-navy); color: #fff; font: 600 .625rem/1 var(--m-sans); }
/* wide screens: the tabs centred on the page, not in the space left between the logo and the icons (the two sides are
   not the same width, so the tabs sat off the centre of the screens under them, Dec 8) */
@media (min-width: 900px) {
  .tabs, .tabslot { position: absolute; left: 50%; top: 0; transform: translateX(-50%); margin: 0; }
  .tabs + .right, .tabslot + .right { margin-left: auto; }
}
/* phones: the tabs move to a bar along the bottom */
.bottom { display: none; }
@media (max-width: 640px) {
  .bar { padding: 0 .75rem; gap: .5rem; } .home, .logo, .div, .tabs, .chip, .lk, .me-wide { display: none; }
  .tabslot { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; height: 3.25rem; margin: 0; justify-content: center; background: var(--m-card); border-top: 1px solid var(--m-line); }
  .bottom { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; background: var(--m-card); border-top: 1px solid var(--m-line); }
  .bottom a { flex: 1; text-align: center; padding: .75rem 0 1rem; border-top: 2px solid transparent; font: 600 .625rem/1 var(--m-sans); letter-spacing: .05em; text-transform: uppercase; color: var(--m-muted); }
  .bottom a[aria-current="page"] { color: var(--m-ink); border-top-color: var(--m-navy); }
  .switcher { left: .5rem; } .acct, .bellm { right: .5rem; }
  .tabslot + .right { margin-left: auto; }   /* the tabs have moved to the bottom bar: the icons keep to the right */
}
/* the switch: the header goes dark with the app's mark, name and animation, then builds back in */
/* the dark switch lays out as the bar does (its gap, the app button's mark size, gap and padding), so the mark and name
   land where the header draws them when it fades in (Dec 9) */
.dark { position: absolute; inset: 0; background: #000; display: none; align-items: center; gap: .875rem; padding: 0 1.25rem; z-index: 20; }
.dark .app { display: inline-flex; align-items: center; pointer-events: none; }
.dark .word { color: #fff; } .dark .word i { color: var(--m-blue); }
.dark .anim { margin-left: auto; width: 14.375rem; }
:host(.switching) .dark { display: flex; animation: mSwDark var(--m-dur-brand) ease-in-out 1 both; }
:host(.switching) .live { animation: mSwNew var(--m-dur-brand) ease-in-out 1 both; }
/* the new header fades in under the dark one (z-index 20) before the dark fades, so the bar is never blank (Dec 9) */
/* own names: SWITCH_CSS (the switcher's demo loop) also defines hdrNew and hdrDark, and comes later in the sheet */
@keyframes mSwNew { 0%, 74% { opacity: 0 } 78%, 100% { opacity: 1 } }
@keyframes mSwDark { 0%, 80% { opacity: 1 } 88%, 100% { opacity: 0 } }
/* leaving through the switcher: the bar goes dark at once while the page fades out */
:host(.leaving) .dark { display: flex; animation: none; opacity: 1; }
:host(.leaving) .dark > :not(.logo) { visibility: hidden; }
@media (prefers-reduced-motion: reduce) { :host(.switching) .dark { display: none; } :host(.switching) .live { animation: none; } }
/* what changes (the name, tabs, icons, menus) is drawn inside .live; the dark switch beside it is drawn once and never
   again, so a redraw mid-switch (umbrella answering, the app setting its Settings address) can't start the switch over */
.live { display: flex; align-items: center; gap: .875rem; flex: 1; min-width: 0; height: 100%; }
@media (max-width: 640px) { .live { gap: .5rem; } }
`;

class MammothHeader extends HTMLElement {
  static get observedAttributes() { return ['tabs', 'page', 'data-loaded', 'data-state', 'data-next', 'data-source', 'data-sources', 'data-problems', 'settings', 'settings-count', 'view-as']; }
  constructor() { super(); this.attachShadow({ mode: 'open' }); this.me = null; this.open = null; }
  get app() { return this.getAttribute('app'); }
  get umbrella() { return (this.getAttribute('umbrella') || UMBRELLA).replace(/\/$/, ''); }
  get tabs() { try { return JSON.parse(this.getAttribute('tabs') || '[]'); } catch { return []; } }

  async connectedCallback() {
    startTheme(this.umbrella);
    if (!this.live) this.shell();
    this.render();
    this.keys = (e) => this.onKey(e);
    this.clicks = (e) => { if (!e.composedPath().includes(this)) this.close(); };
    addEventListener('keydown', this.keys);
    addEventListener('click', this.clicks);
    this.playSwitch();
    this.loadSettingsFlags();   // in the background, not waited on: Settings is drawn now and goes if umbrella says there is none
    await this.loadMe();
    this.refresh = setInterval(() => this.loadMe(), 5 * 60 * 1000);   // keeps counts current and the session fresh
  }
  disconnectedCallback() { removeEventListener('keydown', this.keys); removeEventListener('click', this.clicks); clearInterval(this.refresh); }
  // an app sets several attributes at once (settings, its count, view-as): one redraw for all of them
  attributeChangedCallback() { if (this.live) this.later(); }
  later() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; this.render(); });
  }

  // Drawn once: the styles (the app's animation is a large stylesheet), the dark switch, and the two places what changes
  // goes (.live in the bar; .foot for the phone's tab bar and the search panel). One listener each for clicks and
  // changes, so a redraw adds none.
  shell() {
    const app = this.app, anim = animation(app, 'header');
    this.shadowRoot.innerHTML = `<style>${CSS}${BASE_CSS}${SWITCH_CSS}${anim.css}</style>
<div class="bar">
  <div class="dark" aria-hidden="true"><img class="logo" src="${KIT}img/logo-primary-white-blue.png" alt=""><span class="div" style="background:#34373e"></span><span class="app">${mark(app, { size: 24, dark: true, label: false })}<span class="word">${esc(app)}<i>.</i></span></span><span class="anim">${anim.svg}</span></div>
  <div class="live"></div>
</div>
<div class="foot"></div>`;
    document.documentElement.classList.add('m-header');   // the page's stand-in bar (before the header is here) can go
    this.live = this.shadowRoot.querySelector('.live');
    this.foot = this.shadowRoot.querySelector('.foot');
    // the account button's picture: a picture that can't be loaded turns into the initials (src/face.js; an image's
    // error stays inside the shadow root, so it's watched here), and the button is drawn again as it is without one
    watchFaces(this.shadowRoot);
    this.shadowRoot.addEventListener('mammoth:face', () => this.render());
    // the chip's card is redrawn as the pointer or focus reaches it (before the tip reads it)
    const chipNow = (e) => { const c = e.target instanceof Element ? e.target.closest('.chip[data-m-tip]') : null; if (c && this.dataset.loaded) c.setAttribute('data-m-tip', JSON.stringify(this.chipTip())); };
    for (const t of ['pointerover', 'focusin', 'click']) this.shadowRoot.addEventListener(t, chipNow, true);
    infoTips(this.shadowRoot);
    this.shadowRoot.addEventListener('click', (e) => {
      // a link in a menu or the search (Settings, a notification, an app, a result) closes it once the click has gone
      // through: in an app that changes screen without loading a page, it would otherwise stay open over the new screen
      const go = e.target.closest?.('.switcher a.app-row, .switcher a.set');
      if (go && go.getAttribute('href') !== '#' && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0 && !go.querySelector('.here')) {
        e.preventDefault(); this.leave(go.href); return;
      }
      if (e.target.closest?.('.menu a, .panel a')) { setTimeout(() => this.close(), 0); return; }
      // only the header's own buttons: an app's tabs placed in it (core's Leadership and Team, data-act="nav") are the
      // app's, and their click must go on to the app (stopped here, Team did nothing, Dec 8)
      const b = e.target.closest?.('[data-act]');
      if (b && b.getRootNode() === this.shadowRoot) this.act(b.dataset.act, b, e);
    });
    this.shadowRoot.addEventListener('change', (e) => { if (e.target.dataset.act === 'lang') this.setLang(e.target.value); });
    this.shadowRoot.addEventListener('input', (e) => { if (e.target.matches?.('.panel input')) this.search(e.target.value); });
    // the arrow keys move through the results, Enter opens the one they're on (or the first)
    this.shadowRoot.addEventListener('keydown', (e) => { if (e.target.matches?.('.panel input')) this.searchKey(e); });
    // a result opened: kept among the recent searches
    this.shadowRoot.addEventListener('click', (e) => { const a = e.target.closest?.('.res a.row'); if (a) this.remember(); });
  }

  async loadMe() {
    try {
      const res = await fetch(`${this.umbrella}/api/me?app=${encodeURIComponent(this.app)}`, { credentials: 'include', headers: { Accept: 'application/json' } });
      if (res.status === 401) { location.href = signInHref(this.umbrella, location.href, location.origin); return; }
      if (!res.ok) throw new Error(String(res.status));
      this.me = await res.json();
      if (this.app !== 'umbrella' && !this.me.apps?.find((a) => a.app === this.app && a.role)) { location.href = deniedUrl(this.umbrella, this.app, location.href, location.origin); return; }
      this.syncTheme();
      this.render();
      this.dispatchEvent(new CustomEvent('mammoth:me', { detail: { me: this.me }, bubbles: true }));
    } catch { /* offline or umbrella down: keep the header as it is */ }
  }

  // The Settings flags (Dec 15): umbrella's GET /api/me/settings says per app whether this person has Settings pages of
  // that app's own. Asked once a page load, after the header has drawn and apart from /api/me (umbrella may ask every
  // app for it, up to 1.5 s, and the header's first draw waits on /api/me): the Settings row is drawn at first and goes
  // when the answer says false. An older umbrella (no such address: 404), an error, a timeout or an answer of another
  // shape: nothing changes. Kept in this.flags, so the five-minute /api/me refresh leaves them be.
  async loadSettingsFlags() {
    if (this.flagsAsked || !this.app || this.app === 'umbrella') return;
    this.flagsAsked = true;
    try {
      const res = await fetch(`${this.umbrella}/api/me/settings`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(10000) });
      if (!res.ok) return;
      const apps = (await res.json())?.apps;
      if (!apps || typeof apps !== 'object') return;
      const was = this.settingsShown();
      this.flags = apps;
      if (this.settingsShown() !== was) this.render();   // only a change redraws (an open menu is left alone otherwise)
    } catch { /* offline, umbrella down or older, not JSON, too slow: the header stays as it is */ }
  }

  // the theme umbrella keeps for this person: a pick made on another computer comes here; a pick umbrella hasn't had
  // yet (made before it kept them, or while it couldn't be reached) goes to it
  syncTheme() {
    const theirs = this.me?.theme, mine = currentTheme();
    if (THEMES.includes(theirs) && theirs !== mine && !this.themeUnsaved) { saveTheme(theirs, this.umbrella); return; }
    applyTheme(mine);   // a pick made in another tab or app since this page opened
    if ((!THEMES.includes(theirs) || this.themeUnsaved) && readTheme(document.cookie)) this.putTheme(mine);
  }
  async putTheme(theme) {
    try {
      const r = await fetch(`${this.umbrella}/api/me`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme }) });
      this.themeUnsaved = !r.ok;
      if (r.ok && this.me) this.me.theme = theme;
    } catch { this.themeUnsaved = true; }   // kept on this computer all the same (the cookie); sent again at the next refresh
  }

  // the switch out: the bar goes dark and the page fades (html.m-leaving, kit.css), then the next app loads; the page comes
  // back as it was if the browser brings it back from its cache (Back)
  leave(href) {
    this.close();
    if (mReduced()) { location.href = href; return; }
    document.documentElement.classList.add('m-leaving');
    this.classList.add('leaving');
    setTimeout(() => { location.href = href; }, mDur());
    addEventListener('pageshow', (e) => { if (e.persisted) { document.documentElement.classList.remove('m-leaving'); this.classList.remove('leaving'); } }, { once: true });
  }

  playSwitch(demoFrom) {
    // the switcher's links carry ?from=<app> (each app is its own site, so nothing else is shared between them);
    // demoFrom plays it without the address (docs/motion-demo.html)
    const u = new URL(location.href), from = demoFrom || u.searchParams.get('from');
    if (!demoFrom && from) { u.searchParams.delete('from'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); }
    const root = document.documentElement;
    if (!from || (from === this.app && !demoFrom) || mReduced()) { root.classList.remove('m-arriving'); return; }
    const ms = mDur('brand');   // about 3 s: the dark bar, the app's animation building and playing out, the header building back in
    root.classList.add('m-arriving');
    this.classList.remove('switching');
    void this.offsetWidth;   // so a second play starts over
    this.classList.add('switching');
    // the app's animation is drawn on a cycle of 8 s: bring it to the switch's length, every piece in step
    mRetime(this.shadowRoot.querySelector('.dark .anim'), ms);
    // the page's content shows from about 30% in (under the dark bar, a second in), fading over --m-dur, while the header is still building
    clearTimeout(this.arrive); clearTimeout(this.switchEnd);
    this.arrive = setTimeout(() => root.classList.remove('m-arriving'), Math.round(ms * 0.3));
    this.switchEnd = setTimeout(() => this.classList.remove('switching'), ms + 100);
  }

  render() {
    const app = this.app, me = this.me, tabs = this.tabs, here = location.pathname;
    const waiting = me?.apps?.find((a) => a.app === app)?.waiting || 0;
    document.title = tabTitle(app, this.getAttribute('page') || '', waiting);
    this.setFavicon(app);
    const loaded = this.dataset.loaded, state = this.dataset.state || 'fresh';
    // the data chip: the kit's tooltip says where the data stands; a click opens umbrella's Data health with this app picked
    const health = this.settingsHref() && app !== 'umbrella' ? `${this.umbrella}/settings/health?app=${encodeURIComponent(app)}` : '';
    const said = loaded ? dataSaid({ state, loaded, tz: me?.tz || undefined, open: !!health }) : '';
    const tipJson = loaded ? esc(JSON.stringify(this.chipTip())) : '';
    const chipIn = `<span class="sq ${esc(state)}"></span>${state === 'failed' ? 'Failed' : esc(time(loaded, { tz: me?.tz || undefined }))}`;
    const chip = !loaded ? '' : health ? `<a class="chip" href="${esc(health)}" data-m-info="${esc(said)}" data-m-tip="${tipJson}" aria-label="Data: ${esc(said)}">${chipIn}</a>`
      : `<span class="chip" tabindex="0" data-m-info="${esc(said)}" data-m-tip="${tipJson}" aria-label="Data: ${esc(said)}">${chipIn}</span>`;
    const tabHtml = (cls) => tabs.map((t) => `<a class="${cls}" href="${esc(t.href)}"${(t.active ?? here === new URL(t.href, location.href).pathname) ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`).join('');
    const bell = me?.bell || 0;
    const logo = `${KIT}img/${isDark() ? 'logo-primary-white-blue' : 'logo-primary-black'}.png`;
    this.live.innerHTML = `<a class="home" href="${esc(this.homeHref())}" aria-label="Mammoth: ${esc(app)} home"><img class="logo" src="${logo}" alt=""></a>
  <span class="div"></span>
  ${this.canSwitch() ? `<button class="app" data-act="switcher" aria-haspopup="menu" aria-expanded="${this.open === 'switcher'}">${mark(app, { size: 24, dark: isDark(), label: false })}<span class="word">${esc(app)}<i>.</i></span>${icon('caret', { size: 14 })}</button>`
    : `<span class="app only" style="display:inline-flex;align-items:center">${mark(app, { size: 24, dark: isDark(), label: false })}<span class="word">${esc(app)}<i>.</i></span></span>`}
  ${tabs.length ? `<nav class="tabs" aria-label="${esc(app)}">${tabHtml('tab')}</nav>` : '<div class="tabslot"><slot name="tabs"></slot></div>'}
  <div class="right">
    ${chip}
    <slot name="presence"></slot>
    <button class="ic" data-act="search" aria-label="Search">${icon('search')}<span class="tip">Search<kbd>Ctrl K</kbd></span></button>
    <button class="ic lk" data-act="link" aria-label="Copy a link to this view">${icon('link')}<span class="tip">Copy a link to this view</span></button>
    <button class="ic" data-act="bell" aria-label="Notifications${bell ? `, ${bell} new` : ''}" aria-haspopup="menu">${icon('bell')}${bell ? `<span class="count">${bell}</span>` : ''}<span class="tip">Notifications</span></button>
    <button class="me" data-act="account" aria-label="Account${Number(this.getAttribute('settings-count')) > 0 ? ', Settings needs a look' : ''}" aria-haspopup="menu">${hasPicture(me?.person) ? face(me.person, { size: 34 }) : esc(initials(me?.person?.name, me?.person?.email))}${Number(this.getAttribute('settings-count')) > 0 ? '<span class="dot" aria-hidden="true"></span>' : ''}</button>
  </div>
  ${this.switcherHtml()}${this.bellHtml()}${this.accountHtml()}`;
    // the phone's tab bar is redrawn with the rest; the search panel only as it opens or closes, so a redraw while
    // someone is typing in it (the five-minute refresh, an app changing an attribute) keeps what they typed
    const searching = this.open === 'search';
    if (!this.foot.firstChild) this.foot.innerHTML = '<div class="bnav"></div><div class="srch"></div>';
    this.foot.firstChild.innerHTML = tabs.length ? `<nav class="bottom" aria-label="${esc(app)}">${tabHtml('')}</nav>` : '';
    if (searching !== this.searchShown) { this.foot.lastChild.innerHTML = this.searchHtml(); this.searchShown = searching; }
  }

  setFavicon(app) {
    const href = favicon(app);
    if (this.fav === href) return;
    this.fav = href;
    let l = document.querySelector('link[rel="icon"][data-mammoth]');
    if (!l) { l = document.createElement('link'); l.rel = 'icon'; l.dataset.mammoth = ''; document.head.append(l); }
    l.href = href;
  }

  // the Mammoth logo goes to the home screen of the app you're in: home="<address>" if the app gives one, else its own
  // root; in umbrella (Your apps, Settings), the app chooser
  homeHref() { return this.getAttribute('home') || (this.app === 'umbrella' ? `${this.umbrella}/?apps` : '/'); }

  // someone with one app has nowhere to switch to: no caret, no menu (Settings is in the account menu)
  canSwitch() {
    const mine = (this.me?.apps || []).filter((a) => a.role);
    return !this.me || mine.length > 1 || this.app === 'umbrella';
  }
  switcherHtml() {
    const me = this.me, apps = (me?.apps || APPS.map((a) => ({ app: a }))).filter((a) => !me || a.role);
    const link = (a) => (a.url ? a.url + (a.url.includes('?') ? '&' : '?') + 'from=' + encodeURIComponent(this.app) : '#');
    const rows = apps.map((a) => `<a class="row app-row" role="menuitem" href="${esc(link(a))}">${mark(a.app, { size: 22, dark: isDark(), label: false })}<span class="nm"><b>${esc(a.app)}<i>.</i></b><span>${esc(ABOUT[a.app] || '')}</span></span>
      <span class="side">${a.app === this.app ? '<span class="here">You’re here</span>' : `${a.role ? `<span class="rtag">${esc(String(a.role).replace('_', ' '))}</span>` : ''}${a.waiting ? `<span class="m-count">${a.waiting}</span>` : ''}`}</span></a>`).join('');
    // the last row goes back to umbrella's app chooser, every app's animation playing (Settings is in the account menu)
    const home = this.app === 'umbrella' ? '' : `<a class="row set" role="menuitem" href="${esc(`${this.umbrella}/?apps&from=${encodeURIComponent(this.app)}`)}">${mark('umbrella', { size: 16, dark: isDark(), label: false })}<b style="font-weight:600">umbrella<i style="font-style:normal;color:var(--m-navy)">.</i></b><span>all your apps</span></a>`;
    return `<div class="menu switcher" role="menu" ${this.open === 'switcher' ? '' : 'hidden'}><div class="heads"><span>Your apps</span><span>Waiting on you</span></div>${rows}${home}</div>`;
  }
  bellHtml() {
    const items = this.notes || [];
    const today = new Date().toDateString();
    const group = (lab, xs) => (xs.length ? `<div class="lab">${lab}</div>` + xs.map((n) => `<a class="row" href="${esc(n.href || '#')}">${n.read ? '<span style="width:6px"></span>' : '<span class="unread"></span>'}${mark(n.app, { size: 16, dark: isDark(), label: false })}<span style="flex:1"><b>${esc(n.who)}</b> ${esc(n.what)}</span><span class="role">${esc(ago(n.at, { tz: this.me?.tz }))}</span></a>`).join('') : '');
    const t = items.filter((n) => new Date(n.at).toDateString() === today), e = items.filter((n) => new Date(n.at).toDateString() !== today);
    return `<div class="menu bellm" role="menu" ${this.open === 'bell' ? '' : 'hidden'}><div class="row" style="justify-content:space-between"><b style="font:600 .65625rem/1 var(--m-sans);letter-spacing:.05em;text-transform:uppercase">Notifications</b><button class="ask" data-act="readall" style="margin:0">Mark all read</button></div>
${items.length ? group('Today', t) + group('Earlier', e) : '<div class="row" style="color:var(--m-muted)">Nothing new for you.</div>'}${this.me?.canSettings ? `<a class="row" href="${this.umbrella}/settings/activity" style="color:var(--m-navy)">See everything in Activity</a>` : ''}</div>`;
  }
  accountHtml() {
    const me = this.me, theme = currentTheme();
    const seg = ['system', 'light', 'dark'].map((t) => `<button data-act="theme" data-theme="${t}" aria-pressed="${t === theme}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
    return `<div class="menu acct" role="menu" ${this.open === 'account' ? '' : 'hidden'}>
<div class="row who"><b>${esc(me?.person?.name || '')}</b><span class="role">${esc(this.roleLine())}</span></div>
${this.settingsShown() ? `<a class="row" href="${esc(this.settingsHref())}">${icon('sliders', { size: 16 })}Settings${this.settingsCount()}</a>` : ''}
<a class="row" href="${this.umbrella}/email-settings">${icon('bell', { size: 16 })}Email settings</a>
<a class="row" href="${this.umbrella}/threads">${icon('comment', { size: 16 })}My threads</a>
${this.hasAttribute('view-as') ? `<button class="row" data-act="viewas">${icon('eye', { size: 16 })}View as</button>` : me?.canViewAs ? `<a class="row" href="${this.umbrella}/view-as?app=${esc(this.app)}">${icon('eye', { size: 16 })}View as</a>` : ''}
${this.langHtml()}
<div class="row">Theme<span class="seg">${seg}</span></div>
<button class="row" data-act="tour">${icon('info', { size: 16 })}Take the tour</button>
<button class="row" data-act="signout">${icon('back', { size: 16 })}Sign out</button></div>`;
  }
  // Settings: umbrella's, open at this app's part (Dec 9: no app has a Settings screen of its own), in every app's menu
  // alike, whether or not the app sets settings; settings="<page>" opens that page of it. An address an app still gives
  // (#settings, /admin) opens the part. On umbrella's own pages, umbrella's Settings for an owner.
  // what the data chip's card says (src/info.js dataTip): only what the page was given. The app's data-next, data-source,
  // data-sources and data-problems are optional; without them those lines are left out. Redrawn as the pointer or focus
  // arrives, so "Updated 2 h ago" is true when it is read.
  chipTip() {
    const d = this.dataset, health = this.settingsHref() && this.app !== 'umbrella' ? `${this.umbrella}/settings/health?app=${encodeURIComponent(this.app)}` : '';
    return dataTip({ app: this.app, source: d.source, state: d.state || 'fresh', loaded: d.loaded, next: d.next, sources: d.sources, problems: d.problems, href: health, tz: this.me?.tz || undefined });
  }
  settingsHref() {
    if (this.app === 'umbrella' || !this.app) return this.me?.canSettings ? `${this.umbrella}/settings` : '';
    const page = this.getAttribute('settings') || '';
    return `${this.umbrella}/settings/${encodeURIComponent(this.app)}${/^[a-z0-9-]+$/.test(page) ? `/${page}` : ''}`;
  }
  // the account menu's Settings row: hidden in an app where umbrella says this person has no Settings pages (Dec 15: a
  // rep's core, say). The answer is the background ask's (loadSettingsFlags), else /api/me's apps[].settings where umbrella
  // had it kept; an umbrella that doesn't say (no flag, no such address) shows it, as before
  settingsShown() {
    if (!this.settingsHref()) return false;
    if (this.app === 'umbrella' || !this.app) return true;
    const said = this.flags?.[this.app], kept = this.me?.apps?.find((a) => a.app === this.app)?.settings;
    return (typeof said === 'boolean' ? said : kept) !== false;
  }
  settingsCount() { const n = Number(this.getAttribute('settings-count')) || 0; return n > 0 ? `<span class="m-count">${n}</span>` : ''; }
  // one language for every app, for people in an app that's translated (ecomm today)
  langHtml() {
    const me = this.me;
    if (!me?.apps?.some((a) => LANG_APPS.includes(a.app) && a.role)) return '';
    const cur = me.lang || 'en';
    return `<label class="row langrow">${icon('globe', { size: 16 })}Language<select data-act="lang" aria-label="Language">${LANGS.map(([c, n]) => `<option value="${c}"${c === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  }
  async setLang(lang) {
    if (!this.me) return;
    const was = this.me.lang;
    this.me.lang = lang;
    this.dispatchEvent(new CustomEvent('mammoth:lang', { detail: { lang }, bubbles: true }));
    try {
      const r = await fetch(`${this.umbrella}/api/me`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang }) });
      if (!r.ok) throw new Error();
    } catch { this.me.lang = was; this.dispatchEvent(new CustomEvent('mammoth:lang', { detail: { lang: was }, bubbles: true })); note('Your language wasn’t saved. Try again.', { tone: 'bad' }); this.render(); }
  }

  // your role in this app, as the account menu shows it under your name: OWNER · CORE, ADMIN · BUILD
  roleLine() {
    const me = this.me;
    if (!me) return '';
    const role = me.owner ? 'owner' : me.apps?.find((a) => a.app === this.app)?.role;
    return [role && String(role).replace('_', ' '), this.app].filter(Boolean).join(' · ');
  }
  searchHtml() {
    return `<div class="panel" ${this.open === 'search' ? '' : 'hidden'} data-act="panel"><div class="box" role="dialog" aria-label="Search"><div class="top">${icon('search', { size: 16 })}<input type="search" placeholder="Search orders, stores, products, people, settings" aria-label="Search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="m-search-res" autocomplete="off" spellcheck="false"></div><div class="res" id="m-search-res" role="listbox" aria-label="Results"><div class="empty">${this.recentHtml()}</div></div><div class="hint"><span>↑↓ to move</span><span>Enter to open</span><span>Esc to close</span></div></div></div>`;
  }
  recent() { try { return remembered(JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'), ''); } catch { return []; } }
  recentHtml() {
    const r = this.recent();
    return r.length ? 'Recent: ' + r.map((x) => `<button class="recent" data-act="recent" data-q="${esc(x)}">${esc(x)}</button>`).join(' · ') : 'Type to search every app you’re in.';
  }
  remember() { try { localStorage.setItem(RECENT_KEY, JSON.stringify(remembered(this.recent(), this.query))); } catch { /* private window: not kept */ } }

  // As they type: nothing under two characters; otherwise asked once typing pauses (DEBOUNCE_MS), an earlier question
  // still on its way called off, and an answer that comes back after a newer one never drawn over it
  search(q) {
    this.dispatchEvent(new CustomEvent('mammoth:search', { detail: { q }, bubbles: true }));
    this.query = q;
    clearTimeout(this.typing);
    this.asking?.abort();
    if (!asks(q)) { this.hits = []; this.at = -1; this.drawResults(`<div class="empty">${q.trim() ? 'Keep typing: two letters or more.' : this.recentHtml()}</div>`); return; }
    this.typing = setTimeout(() => this.ask(q), DEBOUNCE_MS);
  }
  async ask(q) {
    const seq = (this.seq = (this.seq || 0) + 1), ctl = new AbortController();
    this.asking = ctl;
    if (!this.hits?.length) this.drawResults('<div class="empty">Searching…</div>');
    try {
      const r = await fetch(`${this.umbrella}/api/search?q=${encodeURIComponent(q.trim())}`, { credentials: 'include', signal: ctl.signal });
      const answer = r.ok ? await r.json() : null;
      if (seq !== this.seq) return;
      if (!answer) throw new Error(String(r.status));
      this.showResults(groupsFrom(answer), answer.skipped || []);
    } catch (e) {
      if (e?.name === 'AbortError' || seq !== this.seq) return;
      this.hits = []; this.at = -1;
      this.drawResults('<div class="empty">Search isn’t answering. Try again.</div>');
    }
  }
  showResults(groups, skipped = []) {
    let i = 0;
    this.hits = [];
    const html = groups.map((g) => `<div class="lab" role="presentation">${esc(g.label)}</div>` + g.rows.map((x) => {
      const n = i++;
      this.hits.push(x);
      return `<a class="row" id="m-hit-${n}" role="option" aria-selected="false" href="${esc(x.href)}">${mark(x.app, { size: 16, dark: isDark(), label: false })}<span class="nm"><b>${esc(x.title)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}</span>${x.figure ? `<span class="fig m-figure">${esc(x.figure)}</span>` : ''}</a>`;
    }).join('')).join('');
    const late = skipped.length ? `<div class="quiet">${esc(skipped.join(', '))} didn’t answer in time.</div>` : '';
    this.at = -1;
    this.drawResults(html ? html + late : `<div class="empty">Nothing found.</div>${late}`);
  }
  drawResults(html) {
    const res = this.shadowRoot.querySelector('.res'), input = this.shadowRoot.querySelector('.panel input');
    if (res) res.innerHTML = html;
    input?.setAttribute('aria-expanded', String(!!this.hits?.length));
    input?.removeAttribute('aria-activedescendant');
  }
  searchKey(e) {
    const n = this.hits?.length || 0;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!n) return;
      this.at = moved(this.at ?? -1, e.key === 'ArrowDown' ? 1 : -1, n);
      const rows = this.shadowRoot.querySelectorAll('.res a.row');
      rows.forEach((r, k) => { r.classList.toggle('on', k === this.at); r.setAttribute('aria-selected', String(k === this.at)); });
      rows[this.at]?.scrollIntoView({ block: 'nearest' });
      e.target.setAttribute('aria-activedescendant', `m-hit-${this.at}`);
      return;
    }
    if (e.key === 'Enter' && n) {
      e.preventDefault();
      const hit = this.hits[this.at >= 0 ? this.at : 0];
      this.remember();
      this.close();
      location.href = hit.href;
    }
  }

  // Opening the switcher warms the person's other apps (once a visit each): their page is fetched ahead (prefetch, so the
  // browser has it when they pick one) and their server woken, so the switch lands on a function already running
  // rather than one starting cold. Nothing is read from the answers.
  warm() {
    this.warmed ??= new Set();
    for (const a of this.me?.apps || []) {
      if (!a.role || !a.url || a.app === this.app || this.warmed.has(a.app)) continue;
      this.warmed.add(a.app);
      try {
        const l = Object.assign(document.createElement('link'), { rel: 'prefetch', href: a.url, as: 'document' });
        document.head.appendChild(l);
        fetch(new URL('/api/me', a.url), { mode: 'no-cors', credentials: 'include', cache: 'no-store' }).catch(() => undefined);
      } catch { /* an address that isn't one: nothing warmed */ }
    }
  }
  async act(what, el, e) {
    if (what === 'panel') { if (e.target === el) this.close(); return; }
    e.stopPropagation();
    if (['switcher', 'bell', 'account'].includes(what)) { this.open = this.open === what ? null : what; if (what === 'bell' && this.open) await this.loadNotes(); if (what === 'switcher' && this.open) this.warm(); this.render(); return; }
    if (what === 'search') { this.openSearch(); return; }
    if (what === 'recent') { const input = this.shadowRoot.querySelector('.panel input'); if (input) { input.value = el.dataset.q; input.focus(); this.search(el.dataset.q); } return; }
    if (what === 'link') { await shareLink(this, { note }); return; }
    if (what === 'theme') { saveTheme(el.dataset.theme, this.umbrella); this.render(); this.putTheme(el.dataset.theme); return; }
    if (what === 'tour') { this.close(); this.dispatchEvent(new CustomEvent('mammoth:tour', { bubbles: true })); return; }
    if (what === 'viewas') { this.close(); this.dispatchEvent(new CustomEvent('mammoth:viewas', { bubbles: true })); return; }
    if (what === 'lang') return;
    if (what === 'readall') { await fetch(`${this.umbrella}/api/notifications/read`, { method: 'POST', credentials: 'include' }); this.notes = (this.notes || []).map((n) => ({ ...n, read: true })); if (this.me) this.me.bell = 0; this.render(); return; }
    if (what === 'ask') {
      const r = await fetch(`${this.umbrella}/api/access-request`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: el.dataset.app }) });
      if (r.ok) { const a = this.me?.apps?.find((x) => x.app === el.dataset.app); if (a) a.asked = true; note(`Asked for ${el.dataset.app}. You’ll get an email when it’s on.`, { tone: 'navy' }); this.render(); }
      return;
    }
    if (what === 'signout') { await fetch(`${this.umbrella}/api/signout`, { method: 'POST', credentials: 'include' }); location.href = `${this.umbrella}/`; }
  }
  async loadNotes() {
    try { const r = await fetch(`${this.umbrella}/api/notifications`, { credentials: 'include' }); this.notes = r.ok ? (await r.json()).items : []; } catch { this.notes = []; }
  }
  openSearch() { if (this.open !== 'search') { this.hits = []; this.at = -1; this.query = ''; } this.open = 'search'; this.render(); this.shadowRoot.querySelector('.panel input')?.focus(); }
  close() { if (this.open === 'search') { clearTimeout(this.typing); this.asking?.abort(); this.seq = (this.seq || 0) + 1; } if (this.open) { this.open = null; this.render(); } }

  onKey(e) {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); this.openSearch(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); this.dispatchEvent(new CustomEvent('mammoth:save', { bubbles: true, cancelable: true })); return; }
    if (k === 'escape') { this.close(); return; }
    const typing = /^(input|textarea|select)$/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    if (!typing && e.key === '?') { note('Ctrl K search · Ctrl S save · / filter the table · Esc close', { tone: 'navy' }); }
  }
}

if (!customElements.get('mammoth-header')) customElements.define('mammoth-header', MammothHeader);
window.mammoth = Object.assign(window.mammoth || {}, { note, applyTheme, glow: (el) => mJustAdded(el, { scroll: true }) });   // glow: the pin of a link (src/share.js pinTo)
// A link's thread (c=<id>), kept for the comments (comments.js waiting()): the page clears the address, often before they have loaded, and an
// app that built bindShare in from a kit before 1.0.52 (ecomm, leads) doesn't hand it over itself
{
  const id = arrivingThread(location.href, document.querySelector('mammoth-header')?.getAttribute('app'));
  if (id && !window.mammoth.comments && !window.mammoth.thread) window.mammoth.thread = { id, hash: location.hash, at: Date.now() };
}
