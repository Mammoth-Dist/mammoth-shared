import test from 'node:test';
import assert from 'node:assert/strict';
import {
  headerEl, mountHeader, settingsUrl, signInUrl, toUmbrella, headerPart, setPage, setSettings, bindViewAs, bindLang, bindLinks,
  setData, bindTour, bindSettingsNav,
} from '../src/header-helper.js';

// a stand-in page: just enough element for what the helper touches
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.kids = []; this.listeners = new Map(); this.dataset = {}; this.classes = new Set(); this.parent = null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  toggleAttribute(k, on) { if (on) this.attrs.set(k, ''); else this.attrs.delete(k); }
  appendChild(c) { c.parent = this; this.kids.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  insertBefore(c, ref) { c.parent = this; const i = ref ? this.kids.indexOf(ref) : -1; if (i < 0) this.kids.push(c); else this.kids.splice(i, 0, c); return c; }
  get firstChild() { return this.kids[0] ?? null; }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  addEventListener(t, f) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)).add(f); }
  removeEventListener(t, f) { this.listeners.get(t)?.delete(f); }
  fire(t, e = {}) { for (const f of [...(this.listeners.get(t) ?? [])]) f({ type: t, ...e }); }
  count(t) { return this.listeners.get(t)?.size ?? 0; }
}
function page() {
  const html = new El('html'); html.classList = { add: (c) => html.classes.add(c) };
  const head = new El('head'), body = new El('body');
  const doc = {
    head, body, documentElement: html,
    createElement: (t) => new El(t),
    querySelector: (sel) => (sel === 'mammoth-header' ? body.kids.find((k) => k.tagName === 'MAMMOTH-HEADER') ?? null : null),
  };
  return doc;
}
const withHeader = () => { const doc = page(); mountHeader({ url: 'https://umbrella.test/', app: 'ecomm', doc }); return { doc, bar: headerEl(doc) }; };

test('mountHeader: kit css, header and tables scripts, the bar first on the page, once', () => {
  const doc = page();
  doc.body.appendChild(new El('div'));
  const { url, bar } = mountHeader({ url: 'https://umbrella.test//', app: 'ecomm', doc });
  assert.equal(url, 'https://umbrella.test');
  assert.deepEqual(doc.head.kids.map((k) => k.href || k.src), ['https://umbrella.test/kit/v1/kit.css', 'https://umbrella.test/kit/v1/header.js', 'https://umbrella.test/kit/v1/tables.js']);
  assert.equal(bar.getAttribute('app'), 'ecomm');
  assert.equal(bar.getAttribute('umbrella'), 'https://umbrella.test');
  assert.equal(doc.body.kids[0], bar);
  assert.ok(doc.documentElement.classes.has('has-umbrella'));
  assert.equal(mountHeader({ url: 'https://umbrella.test', app: 'ecomm', doc }).bar, bar);
  assert.equal(doc.head.kids.length, 3);
});

test('mountHeader: no tables script when told, and before another element when given one', () => {
  const doc = page();
  const root = doc.body.appendChild(new El('div'));
  mountHeader({ url: 'https://u.test', app: 'spiff', tables: false, before: root, doc });
  assert.equal(doc.head.kids.length, 2);
  assert.equal(doc.body.kids[0].tagName, 'MAMMOTH-HEADER');
  assert.equal(doc.body.kids[1], root);
});

test('settingsUrl: the app\'s part, a page of it, or the shared page an old section moved to', () => {
  const shared = { people: '', email: 'outbox', health: 'health?app=ecomm' };
  assert.equal(settingsUrl('https://u.test/', 'ecomm'), 'https://u.test/settings/ecomm');
  assert.equal(settingsUrl('https://u.test', 'ecomm', 'compliance', shared), 'https://u.test/settings/ecomm/compliance');
  assert.equal(settingsUrl('https://u.test', 'ecomm', 'people', shared), 'https://u.test/settings/');
  assert.equal(settingsUrl('https://u.test', 'ecomm', 'health', shared), 'https://u.test/settings/health?app=ecomm');
  assert.equal(settingsUrl('https://u.test', 'ecomm', 'a b', shared), 'https://u.test/settings/ecomm/a%20b');
  assert.equal(settingsUrl('https://u.test', 'ecomm', 'toString', shared), 'https://u.test/settings/ecomm/toString');
});

test('signInUrl and toUmbrella: sign in and come back, or denied', () => {
  assert.equal(signInUrl('https://u.test/', 'leads', { here: 'https://leads.test/a?b=1' }), 'https://u.test/?next=https%3A%2F%2Fleads.test%2Fa%3Fb%3D1');
  assert.equal(signInUrl('https://u.test', 'leads', { denied: true }), 'https://u.test/?denied=leads');
  // denied carries where they were going (cleaned: no from, View as or tokens), so the view is not lost
  assert.equal(signInUrl('https://u.test', 'leads', { denied: true, here: 'https://leads.test/lead/7?from=umbrella&as=a#at=x' }), 'https://u.test/?denied=leads&next=' + encodeURIComponent('https://leads.test/lead/7#at=x'));
  assert.equal(signInUrl('https://u.test', 'leads', { here: 'https://leads.test/a?from=core&b=1' }), 'https://u.test/?next=' + encodeURIComponent('https://leads.test/a?b=1'));
  const win = { location: { href: 'https://leads.test/x' } };
  toUmbrella('https://u.test', 'leads', false, win);
  assert.equal(win.location.href, 'https://u.test/?next=https%3A%2F%2Fleads.test%2Fx');
});

test('headerPart: a light child in its slot, taken away again; nothing without a header', () => {
  assert.equal(headerPart('tabs', 'div', 'tabs', {}, page()), null);
  const { doc, bar } = withHeader();
  const p = headerPart('tabs', 'div', 'tabs', { class: 'app-tabs' }, doc);
  assert.equal(p.el.slot, 'tabs');
  assert.equal(p.el.dataset.part, 'tabs');
  assert.equal(p.el.getAttribute('class'), 'app-tabs');
  assert.deepEqual(bar.kids, [p.el]);
  p.remove();
  assert.deepEqual(bar.kids, []);
});

test('setPage: writes the page name once', () => {
  const { doc, bar } = withHeader();
  setPage('to-dos', doc);
  assert.equal(bar.getAttribute('page'), 'to-dos');
  setPage('', doc);
  assert.equal(bar.getAttribute('page'), '');
  setPage('x', page());   // no header: nothing happens
});

test('setSettings: shown at the app\'s page with a count, undone to nothing', () => {
  const { doc, bar } = withHeader();
  const off = setSettings(true, 3, 'rules', doc);
  assert.equal(bar.getAttribute('settings'), 'rules');
  assert.equal(bar.getAttribute('settings-count'), '3');
  setSettings(true, 0, '', doc);
  assert.equal(bar.getAttribute('settings'), '');
  assert.equal(bar.hasAttribute('settings-count'), false);
  setSettings(false, 5, '', doc);
  assert.equal(bar.hasAttribute('settings'), false);
  assert.equal(bar.hasAttribute('settings-count'), false);
  setSettings(true, 2, '', doc);
  off();
  assert.equal(bar.hasAttribute('settings'), false);
});

test('bindViewAs: the menu row and its event while there is a handler', () => {
  const { doc, bar } = withHeader();
  let n = 0;
  const open = () => { n += 1; };
  const undo = bindViewAs(open, doc);
  assert.ok(bar.hasAttribute('view-as'));
  bar.fire('mammoth:viewas');
  assert.equal(n, 1);
  undo();
  assert.equal(bar.hasAttribute('view-as'), false);
  assert.equal(bar.count('mammoth:viewas'), 0);
  bindViewAs(null, doc);
  assert.equal(bar.hasAttribute('view-as'), false);
});

test('bindLang: the language already known, when the header learns who it is, and when another is picked', () => {
  const { doc, bar } = withHeader();
  bar.me = { lang: 'es' };
  const got = [];
  const undo = bindLang((l) => got.push(l), doc);
  bar.fire('mammoth:me', { detail: { me: { lang: 'fil' } } });
  bar.fire('mammoth:me', { detail: { me: {} } });
  bar.fire('mammoth:lang', { detail: { lang: 'ceb' } });
  assert.deepEqual(got, ['es', 'fil', 'ceb']);
  undo();
  assert.equal(bar.count('mammoth:me') + bar.count('mammoth:lang'), 0);
});

test('bindLinks: the app\'s own pages open in place; other origins, /api/ and modified clicks are left to the browser', async () => {
  const { doc, bar } = withHeader();
  const win = { location: { origin: 'https://leads.test' } };
  const went = [];
  const undo = bindLinks((p) => went.push(p), doc, win);
  const click = (href, o = {}) => { let prevented = false; bar.fire('click', { button: 0, composedPath: () => [{ tagName: 'SPAN' }, { tagName: 'A', href }], preventDefault: () => { prevented = true; }, ...o }); return prevented; };
  assert.equal(click('https://leads.test/board?m=NY#x'), true);
  assert.equal(click('https://other.test/board'), false);
  assert.equal(click('https://leads.test/api/thing'), false);
  assert.equal(click('https://leads.test/a', { metaKey: true }), false);
  assert.equal(click('https://leads.test/a', { button: 1 }), false);
  assert.equal(click('https://leads.test/a', { defaultPrevented: true }), false);
  assert.equal(click('https://leads.test/no-anchor', { composedPath: () => [{ tagName: 'SPAN' }] }), false);
  assert.deepEqual(went, ['/board?m=NY']);
  // a link's own words come as the second argument, and are then handed to the page (bindShare listens for them)
  const seen = [];
  const win2 = { location: { origin: 'https://leads.test', set hash(v) { seen.push(v); } } };
  const undo2 = bindLinks((p, h) => went.push(p + '|' + h), doc, win2);
  click.call(null, 'https://leads.test/lead/7/notes#at=lead&rec=lead:7');
  assert.equal(went.at(-1), '/lead/7/notes|#at=lead&rec=lead:7');
  await new Promise((r) => setTimeout(r, 5));
  undo2();
  undo();
  assert.equal(bar.count('click'), 0);
});

test('setData: the data chip\'s attributes while there is a time and a state, cleared otherwise', () => {
  const { doc, bar } = withHeader();
  setData({ loaded: '2026-12-16T13:00:00Z', state: 'late', next: '2026-12-17T07:00:00Z', source: 'Acumatica' }, doc);
  assert.equal(bar.getAttribute('data-loaded'), '2026-12-16T13:00:00Z');
  assert.equal(bar.getAttribute('data-state'), 'late');
  assert.equal(bar.getAttribute('data-next'), '2026-12-17T07:00:00Z');
  assert.equal(bar.getAttribute('data-source'), 'Acumatica');
  setData({ loaded: '2026-12-16T13:00:00Z', state: 'fresh' }, doc);
  assert.equal(bar.hasAttribute('data-next'), false);
  setData({ loaded: null, state: 'fresh' }, doc);
  assert.equal(bar.hasAttribute('data-loaded'), false);
  assert.equal(bar.hasAttribute('data-state'), false);
  const undo = setData({ loaded: 'x', state: 'failed' }, doc);
  undo();
  assert.equal(bar.hasAttribute('data-state'), false);
});

test('bindTour: Take the tour, only with a handler', () => {
  const { doc, bar } = withHeader();
  let n = 0;
  const undo = bindTour(() => { n += 1; }, doc);
  bar.fire('mammoth:tour');
  assert.equal(n, 1);
  undo();
  assert.equal(bar.count('mammoth:tour'), 0);
  bindTour(undefined, doc)();
  assert.equal(bar.count('mammoth:tour'), 0);
});

test('bindSettingsNav: pages and current in, the picked page out', () => {
  const nav = new El('mammoth-settings-nav');
  const picked = [];
  const pages = [{ key: 'rules', label: 'Rules' }];
  const undo = bindSettingsNav(nav, { pages, current: 'rules', onPick: (k, s) => picked.push([k, s]) });
  assert.equal(nav.pages, pages);
  assert.deepEqual(nav.shared, ['people', 'email', 'activity', 'health']);
  assert.equal(nav.getAttribute('current'), 'rules');
  nav.fire('mammoth:settings-page', { detail: { key: 'people', shared: true } });
  assert.deepEqual(picked, [['people', true]]);
  undo();
  assert.equal(nav.count('mammoth:settings-page'), 0);
});
