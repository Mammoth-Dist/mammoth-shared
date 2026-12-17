// What every app that hosts umbrella's header does to the page, once (ecomm and leads each carried 198 lines of it in
// app/src/lib/umbrella.ts; core's ui.js and spiff's app.js carry the same by hand). Browser side, no framework: each
// function that binds something returns the function that undoes it, so a React effect is
//   useLayoutEffect(() => bindLang(set), [set])
// and a plain-JS app calls it once. Nothing runs at import; every function takes an optional `doc` (and `win`) for tests.
//
// What the kit's header.js already does, and this does not repeat: draw the bar (logo, app switcher, search, bell, account
// menu, the data chip and its tooltip card), read the attributes below, send the events below. What it never did was the
// page's half: put the element on the page, load the kit's CSS and scripts, and set the attributes and listen for the
// events. That half is here:
//
//   mountHeader        load kit.css, header.js (and tables.js), put <mammoth-header> first on the page
//   settingsUrl        where an app's Settings page is in umbrella, old section names mapped
//   signInUrl, toUmbrella    off to umbrella to sign in and come back, or to say this app isn't theirs yet
//   headerPart         one of the app's own pieces in the header (slot tabs or presence)
//   setPage            the browser tab's page name
//   setSettings        the account menu's Settings, and the count beside it
//   bindViewAs         the account menu's View as
//   bindLang           the language each person picks, kept by umbrella
//   bindLinks          a notification's link to one of the app's pages opens in place
//   setData            the data chip: when the data loaded, and fresh, late or failed
//   bindShare          the header's link icon: read the view for it, and apply a link that is opened (share.js)
//   bindTour           the account menu's Take the tour
//   bindSettingsNav    the kit's <mammoth-settings-nav>: the app's pages in, a picked page out

import { deniedUrl, signInHref, parseView } from './share.js';

export { bindShare, pinTo, parseView, encodeView, isShareHash, shareLink } from './share.js';   // the link icon's other half (docs/share.md)

const trim = (at) => String(at ?? '').replace(/\/+$/, '');

/** The header element, or null. */
export const headerEl = (doc = document) => doc.querySelector('mammoth-header');

/**
 * Loads the kit from umbrella and puts the header first on the page (or before `before`). Safe to call twice: the second
 * call finds the header and returns it.
 * @param {{ url: string, app: string, tables?: boolean, before?: Element | null, doc?: Document }} o
 * @returns {{ url: string, bar: Element }}
 */
export function mountHeader({ url: at, app, tables = true, before = null, doc = document }) {
  const url = trim(at);
  const had = headerEl(doc);
  if (had) return { url, bar: had };
  const link = (href) => Object.assign(doc.createElement('link'), { rel: 'stylesheet', href });
  const script = (src) => Object.assign(doc.createElement('script'), { type: 'module', src });
  const parts = [link(`${url}/kit/v1/kit.css`), script(`${url}/kit/v1/header.js`)];
  // every app's tables sort and filter by their headers the same way (the kit's tables.js)
  if (tables) parts.push(script(`${url}/kit/v1/tables.js`));
  doc.head.append(...parts);
  const bar = doc.createElement('mammoth-header');
  bar.setAttribute('app', app);
  bar.setAttribute('umbrella', url);
  doc.body.insertBefore(bar, before || doc.body.firstChild);
  doc.documentElement.classList.add('has-umbrella');
  return { url, bar };
}

/**
 * Where an app's Settings are in umbrella: its own part (/settings/<app>), a page of it (/settings/<app>/<section>), or,
 * for a section the app used to have that umbrella keeps for every app, that page (`sharedAt` maps the old section to it:
 * { people: '', email: 'email', health: 'health?app=ecomm' }).
 */
export function settingsUrl(at, app, section, sharedAt = {}) {
  const where = !section ? app : Object.prototype.hasOwnProperty.call(sharedAt, section) ? sharedAt[section] : `${app}/${encodeURIComponent(section)}`;
  return `${trim(at)}/settings/${where}`;
}

/**
 * Umbrella's front door: to sign in and come back to `here`, or (denied) to say this app isn't theirs yet, with where they
 * were going in `next`. `here` is cleaned first (no from, View as or tokens; this site only).
 */
export const signInUrl = (at, app, { denied = false, here = '' } = {}) => (denied ? deniedUrl(at, app, here) : signInHref(at, here));

/** Off to umbrella. Never resolves (the page is leaving). */
export function toUmbrella(at, app, denied = false, win = window) {
  win.location.href = signInUrl(at, app, { denied, here: win.location.href });
  return new Promise(() => undefined);
}

/**
 * One of the app's own pieces in the header, as a light child the kit lays out: slot 'tabs' (its screens, in the middle)
 * or 'presence' (beside the icons). Returns the element to draw into (a React portal, or innerHTML) and remove(); null
 * when there is no header.
 * @returns {{ el: HTMLElement, remove: () => void } | null}
 */
export function headerPart(key, tag, slot, props = {}, doc = document) {
  const bar = headerEl(doc);
  if (!bar) return null;
  const el = doc.createElement(tag);
  el.slot = slot;
  el.dataset.part = key;
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  bar.appendChild(el);
  return { el, remove: () => el.remove() };
}

/** The browser tab: the header names it "<app>. · <page>". */
export function setPage(page, doc = document) {
  const bar = headerEl(doc);
  if (bar && bar.getAttribute('page') !== page) bar.setAttribute('page', page);
}

/**
 * The account menu's Settings (every app's menu has it): on shows it, at the app's part (page names one of its pages),
 * with a count beside it for whoever it is for. Returns the undo (Settings off, no count).
 */
export function setSettings(on, count = 0, page = '', doc = document) {
  const bar = headerEl(doc);
  if (!bar) return () => undefined;
  if (on) bar.setAttribute('settings', page); else bar.removeAttribute('settings');
  if (on && count > 0) bar.setAttribute('settings-count', String(count)); else bar.removeAttribute('settings-count');
  return () => { bar.removeAttribute('settings'); bar.removeAttribute('settings-count'); };
}

/** The account menu's View as, for whoever may: `open` is the app's own way of picking someone. Returns the undo. */
export function bindViewAs(open, doc = document) {
  const bar = headerEl(doc);
  if (!bar) return () => undefined;
  bar.toggleAttribute('view-as', !!open);
  if (!open) return () => undefined;
  bar.addEventListener('mammoth:viewas', open);
  return () => { bar.removeEventListener('mammoth:viewas', open); bar.removeAttribute('view-as'); };
}

/**
 * The language each person picks in the account menu, kept by umbrella for every app: `set(lang)` is called as the header
 * first learns who's signed in (mammoth:me) and whenever they pick another (mammoth:lang). Returns the undo.
 */
export function bindLang(set, doc = document) {
  const bar = headerEl(doc);
  if (!bar) return () => undefined;
  const fromMe = (e) => { const l = e.detail?.me?.lang; if (l) set(l); };
  const picked = (e) => { const l = e.detail?.lang; if (l) set(l); };
  if (bar.me?.lang) set(bar.me.lang);
  bar.addEventListener('mammoth:me', fromMe);
  bar.addEventListener('mammoth:lang', picked);
  return () => { bar.removeEventListener('mammoth:me', fromMe); bar.removeEventListener('mammoth:lang', picked); };
}

/**
 * A link in the header to one of the app's own pages (a notification's) opens in place, without loading the page:
 * `go('/path?query', '#words')`. Links to another origin, to /api/, with a modifier key, or already handled are left alone.
 * Returns the undo.
 */
export function bindLinks(go, doc = document, win = window) {   // go(path, hash): the link's own words (docs/share.md) come as the second argument
  const bar = headerEl(doc);
  if (!bar) return () => undefined;
  const click = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.composedPath?.() || []).find((n) => n && n.tagName === 'A');
    if (!a || !a.href) return;
    const u = new URL(a.href);
    if (u.origin !== win.location.origin || u.pathname.startsWith('/api/')) return;
    e.preventDefault();
    go(u.pathname + u.search, u.hash);
    // a link's words open the view once the page is there (bindShare listens for the address's "#" to change)
    if (parseView(u.hash)) setTimeout(() => { win.location.hash = u.hash; }, 0);
  };
  bar.addEventListener('click', click);
  return () => bar.removeEventListener('click', click);
}

/**
 * The data chip: when the data last loaded (an ISO time) and whether it is fresh, late or failed. The kit says so in its
 * tooltip, and a click opens umbrella's Data health with the app picked. Optional, as header.js reads them: next (when it
 * loads again), source, sources, problems. With no loaded or state the chip is cleared. Returns the undo.
 * @param {{ loaded?: string | null, state?: 'fresh' | 'late' | 'failed' | null, next?: string, source?: string, sources?: string, problems?: string }} d
 */
export function setData(d = {}, doc = document) {
  const bar = headerEl(doc);
  if (!bar) return () => undefined;
  const names = { loaded: 'data-loaded', state: 'data-state', next: 'data-next', source: 'data-source', sources: 'data-sources', problems: 'data-problems' };
  const clear = () => { for (const a of Object.values(names)) bar.removeAttribute(a); };
  clear();
  if (d.loaded && d.state) for (const [k, a] of Object.entries(names)) if (d[k]) bar.setAttribute(a, String(d[k]));
  return clear;
}

/** The account menu's Take the tour. Returns the undo (nothing to undo without a handler). */
export function bindTour(onTour, doc = document) {
  const bar = headerEl(doc);
  if (!bar || !onTour) return () => undefined;
  bar.addEventListener('mammoth:tour', onTour);
  return () => bar.removeEventListener('mammoth:tour', onTour);
}

/**
 * The kit's Settings menu down the side (<mammoth-settings-nav app="...">): the app's own pages in, a picked page out
 * (`shared`: which of every app's pages sit in the menu). onPick(key, shared). Returns the undo. Call it again when
 * pages or current change (it sets them again and swaps the listener).
 * @param {HTMLElement} el
 * @param {{ pages: { key: string, label: string, count?: number, group?: string }[], current: string, shared?: string[], onPick: (key: string, shared: boolean) => void }} o
 */
export function bindSettingsNav(el, { pages, current, shared = ['people', 'email', 'activity', 'health'], onPick }) {
  el.shared = shared;
  el.pages = pages;
  el.setAttribute('current', current);
  const h = (e) => onPick(e.detail.key, e.detail.shared);
  el.addEventListener('mammoth:settings-page', h);
  return () => el.removeEventListener('mammoth:settings-page', h);
}
