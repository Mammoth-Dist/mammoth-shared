import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STRIP, MAX_URL, WORDS, cleanView, encodeView, parseView, isShareHash, cleanShare, shareUrl, deniedUrl, signInHref, lostSaid,
  copyText, shareLink, pinTo, bindShare, sortWord, filterWord,
} from '../src/share.js';

const ORIGIN = 'https://core.woolyai.org';

test('encodeView writes readable words in a fixed order; parseView reads them back', () => {
  const view = { at: 'team', rep: 'Drew Smith', rec: 'store:C010447', tab: 'orders', q: 'green leaf', f: [['Status', 'Open'], ['Brand', 'HH']], sort: 'name', m: '2026-11', open: 'so:SO123', pin: 'goal-card', c: 'a1' };
  const hash = encodeView(view);
  assert.equal(hash, '#at=team&rep=Drew%20Smith&rec=store:C010447&tab=orders&q=green%20leaf&f=Status:Open&f=Brand:HH&sort=name&m=2026-11&open=so:SO123&pin=goal-card&c=a1');
  assert.deepEqual(parseView(hash), view);
  assert.equal(encodeView({}), '');
  assert.equal(encodeView(null), '');
});

test('parseView: no words is null; build\'s older addresses (plus for a space, its own words) still read', () => {
  assert.equal(parseView('#leadership'), null);
  assert.equal(parseView('#rep/devin'), null);
  assert.equal(parseView(''), null);
  assert.equal(parseView(undefined), null);
  const old = parseView('#at=items&b=hh&sel=line:hh-slow&tab=supply&m=Sep+2026&win=6~Jan+26~Jun+26&card=kpi-3&c=7');
  assert.equal(old.at, 'items');
  assert.equal(old.b, 'hh');
  assert.equal(old.m, 'Sep 2026');
  assert.equal(old.win, '6~Jan 26~Jun 26');
  assert.equal(old.tab, 'supply');
  assert.equal(old.c, '7');
  assert.deepEqual(old.x, { sel: 'line:hh-slow', card: 'kpi-3' });
  // x.<name> and <name> are the same word
  assert.deepEqual(parseView('#at=a&x.card=kpi-3').x, { card: 'kpi-3' });
  // a hash with none of the kit's words is not a link (build's #tour=builder, a stray #utm=1)
  assert.equal(parseView('#tour=builder'), null);
  // a route with words after it (a comment's thread on a hash-route app) is the app's own address
  assert.equal(parseView('#c/C1&c=12'), null);
  assert.equal(parseView('#rep/devin.park%40mammoth.org/c/C9&c=3'), null);
  assert.equal(parseView('#team&c=12'), null);
  assert.equal(isShareHash('#c/C1&c=12'), false);
  assert.equal(parseView('#at=team&c=12').c, '12');
  assert.equal(parseView('#utm=1&sel=line:a'), null);
  assert.equal(parseView('#x.card=kpi-3').x.card, 'kpi-3');
  // an app's own words may be written bare
  assert.equal(encodeView({ at: 'kpi', x: { card: 'hh-slow', other: '1' } }, { plain: ['card'] }), '#at=kpi&card=hh-slow&x.other=1');
  assert.equal(shareUrl({ at: 'kpi', x: { card: 'c1' } }, { href: 'https://b.woolyai.org/', origin: 'https://b.woolyai.org', plain: ['card'] }), 'https://b.woolyai.org/#at=kpi&card=c1');
  assert.equal(isShareHash('#at=team'), true);
  assert.equal(isShareHash('#team'), false);
});

test('every part is held to its shape and its cap: nothing in a link is trusted', () => {
  const v = parseView('#at=<script>&rec=nokind&open=also bad&m=Smarch 2026&c=a b&view=a/b&q=' + 'x'.repeat(500) + '&b=' + 'y'.repeat(200));
  assert.equal(v.at, undefined);
  assert.equal(v.rec, undefined);
  assert.equal(v.open, undefined);
  assert.equal(v.m, undefined);
  assert.equal(v.c, undefined);
  assert.equal(v.view, undefined);
  assert.equal(v.q.length, 200);
  assert.equal(v.b.length, 80);
  assert.equal(parseView('#at=<script>'), null);
  // control characters go; too many filters and x words are cut
  const many = parseView(`#${Array.from({ length: 40 }, (_, i) => `f=c${i}:v`).join('&')}&${Array.from({ length: 30 }, (_, i) => `w${i}=1`).join('&')}`);
  assert.equal(many.f.length, 24);
  assert.equal(Object.keys(many.x).length, 16);
  assert.equal(parseView('#q=' + 'x'.repeat(MAX_URL)), null);
  assert.deepEqual(cleanView({ f: [['a:b', 'v'], ['ok', '']], x: { 'bad key': '1', good_1: '2' } }), { x: { good_1: '2' } });
  assert.deepEqual(cleanView('nope'), {});
});

test('a filter value may hold a colon; a word may repeat; the first of a single word wins', () => {
  const v = parseView('#f=Time:10:30&f=Note:a%26b&at=one&at=two');
  assert.deepEqual(v.f, [['Time', '10:30'], ['Note', 'a&b']]);
  assert.equal(v.at, 'one');
  assert.equal(parseView(encodeView({ f: [['Note', 'a&b=c#d']] })).f[0][1], 'a&b=c#d');
});

test('View as, where you came from and tokens are never read from, or written to, a link', () => {
  for (const k of STRIP) {
    assert.equal(parseView(`#at=team&${k}=x`).x, undefined, k);
    assert.equal(encodeView({ at: 'team', x: { [k]: 'x' } }), '#at=team', k);
    assert.equal(parseView(`#at=team&x.${k}=x`).x, undefined, k);
  }
  assert.ok(STRIP.includes('as') && STRIP.includes('view-as') && STRIP.includes('viewas') && STRIP.includes('from'));
  assert.equal(WORDS.includes('as'), false);
});

test('tables travel as words: sort, and the three kinds of filter, by column name', () => {
  const tables = { orders: { sort: { col: 'Total', dir: 'desc' }, filters: [{ col: 'Status', filter: { keep: ['Open', 'Late, very', '50%'] } }, { col: 'Qty', filter: { min: 5, max: null } }, { col: 'Name', filter: 'green' }] }, t2: { sort: { col: 'A:B', dir: 'asc' } } };
  const hash = encodeView({ at: 'orders', tables });
  assert.match(hash, /ts=orders\/Total:desc/);
  assert.match(hash, /tf=orders\/Status:keep,Open,Late%252C%20very,50%2525/);
  const back = parseView(hash);
  assert.deepEqual(back.tables, tables);
  assert.equal(sortWord('t1', { col: 'Name', dir: 'asc' }), 't1/Name:asc');
  assert.equal(filterWord('t1', { col: 'N', filter: { min: null, max: 9 } }), 't1/N:range,,9');
  // an odd table word is dropped, not trusted
  assert.deepEqual(parseView('#at=a&ts=1bad/Col:asc&tf=orders/Col:wat,1'), { at: 'a' });
  assert.deepEqual(parseView('#at=a&tf=t1/Qty:range,abc,').tables, undefined);
});

test('cleanShare: this site only, https (or the dev host), no from / as / tokens, in the query or the words, and not too long', () => {
  assert.equal(cleanShare('https://core.woolyai.org/?from=umbrella&as=drew%40x.org&x=1#at=team&as=drew&rec=store:C1', { origin: ORIGIN }), 'https://core.woolyai.org/?x=1#at=team&rec=store:C1');
  assert.equal(cleanShare('https://core.woolyai.org/#access_token=abc&state=z', { origin: ORIGIN }), 'https://core.woolyai.org/');
  assert.equal(cleanShare('https://core.woolyai.org/a?view-as=1&viewas=2&token=3&id_token=4&code=5&next=6&denied=7', { origin: ORIGIN }), 'https://core.woolyai.org/a');
  assert.equal(cleanShare('https://core.woolyai.org/#leadership', { origin: ORIGIN }), 'https://core.woolyai.org/#leadership');
  assert.equal(cleanShare('https://evil.test/', { origin: ORIGIN }), null);
  assert.equal(cleanShare('http://core.woolyai.org/', { origin: 'http://core.woolyai.org' }), null);
  assert.equal(cleanShare('http://localhost:5173/x?from=a', { origin: 'http://localhost:5173' }), 'http://localhost:5173/x');
  assert.equal(cleanShare('http://127.0.0.1:8080/', {}), 'http://127.0.0.1:8080/');
  assert.equal(cleanShare('https://user:pw@core.woolyai.org/', { origin: ORIGIN }), null);
  assert.equal(cleanShare('javascript:alert(1)'), null);
  assert.equal(cleanShare('not a url'), null);
  assert.equal(cleanShare(`https://core.woolyai.org/?q=${'x'.repeat(MAX_URL)}`, { origin: ORIGIN }), null);
});

test('shareUrl: the page\'s path and query, the view\'s words after the "#"; the page\'s own "#" where the view has none', () => {
  const href = 'https://core.woolyai.org/team?x=1&from=umbrella#old';
  assert.equal(shareUrl({ at: 'team', rec: 'store:C1' }, { href, origin: ORIGIN }), 'https://core.woolyai.org/team?x=1#at=team&rec=store:C1');
  assert.equal(shareUrl(null, { href, origin: ORIGIN }), 'https://core.woolyai.org/team?x=1#old');
  assert.equal(shareUrl({}, { href: 'https://core.woolyai.org/#leadership', origin: ORIGIN }), 'https://core.woolyai.org/#leadership');
  assert.equal(shareUrl({ at: 'a' }, { href: 'https://other.test/', origin: ORIGIN }), null);
});

test('denied carries next; sign-in carries next; both cleaned', () => {
  assert.equal(deniedUrl('https://u.test/', 'core', 'https://core.woolyai.org/#at=team&rec=store:C1&as=x', ORIGIN), 'https://u.test/?denied=core&next=' + encodeURIComponent('https://core.woolyai.org/#at=team&rec=store:C1'));
  assert.equal(deniedUrl('https://u.test', 'core'), 'https://u.test/?denied=core');
  assert.equal(deniedUrl('https://u.test', 'core', 'https://evil.test/', ORIGIN), 'https://u.test/?denied=core');
  assert.equal(signInHref('https://u.test', 'https://core.woolyai.org/?from=x#at=team', ORIGIN), 'https://u.test/?next=' + encodeURIComponent('https://core.woolyai.org/#at=team'));
});

test('lostSaid: one toast for everything left out, nothing when nothing was', () => {
  assert.equal(lostSaid([]), '');
  assert.equal(lostSaid(undefined), '');
  assert.equal(lostSaid(['a filter you cannot use']), 'Part of that link is gone: it pointed at a filter you cannot use. The page opened without it.');
  assert.equal(lostSaid(['a', 'b', 'a', 'c']), 'Part of that link is gone: it pointed at a, b, and c. The page opened without them.');
});

// ---- the page, faked just enough ----
function fakeWin(href = 'https://core.woolyai.org/#leadership') {
  const u = new URL(href);
  const listeners = new Map();
  const win = {
    isSecureContext: true, mammoth: {}, navigator: {},
    location: { get href() { return u.href; }, get origin() { return u.origin; }, get pathname() { return u.pathname; }, get search() { return u.search; }, get hash() { return u.hash; }, set hash(v) { u.hash = v; } },
    history: { state: null, replaceState(s, t, path) { const n = new URL(path, u); u.pathname = n.pathname; u.search = n.search; u.hash = n.hash; } },
    addEventListener: (t, f) => (listeners.get(t) ?? listeners.set(t, new Set()).get(t)).add(f),
    removeEventListener: (t, f) => listeners.get(t)?.delete(f),
    fire: (t) => Promise.all([...(listeners.get(t) ?? [])].map((f) => f())),
    count: (t) => listeners.get(t)?.size ?? 0,
    setHash: (h) => { u.hash = h; },
    console: { error() {} },
  };
  return win;
}
function fakeBar() {
  const l = new Map();
  return {
    addEventListener: (t, f) => (l.get(t) ?? l.set(t, new Set()).get(t)).add(f),
    removeEventListener: (t, f) => l.get(t)?.delete(f),
    dispatchEvent: (e) => { for (const f of [...(l.get(e.type) ?? [])]) f(e); return true; },
    count: (t) => l.get(t)?.size ?? 0,
  };
}
function fakeDoc(bar, { hand = false } = {}) {
  const body = { kids: [], appendChild(c) { this.kids.push(c); } };
  const pins = new Map();
  return {
    body, bar, copied: [], pins,
    querySelector(sel) { if (sel === 'mammoth-header') return bar; const m = /^\[data-pin="(.*)"\]$/.exec(sel); return m ? pins.get(m[1].replace(/\\(["\\])/g, '$1')) ?? null : null; },
    createElement: () => ({ style: {}, setAttribute() {}, select() {}, remove() {} }),
    execCommand() { return hand; },
  };
}

test('copyText: true only when it was copied; the clipboard, then by hand, then no', async () => {
  const win = { isSecureContext: true };
  const seen = [];
  assert.equal(await copyText('x', { nav: { clipboard: { writeText: async (t) => seen.push(t) } }, doc: fakeDoc(null), win }), true);
  assert.deepEqual(seen, ['x']);
  // refused: by hand works
  assert.equal(await copyText('x', { nav: { clipboard: { writeText: async () => { throw new Error('no'); } } }, doc: fakeDoc(null, { hand: true }), win }), true);
  // refused and by hand fails
  assert.equal(await copyText('x', { nav: { clipboard: { writeText: async () => { throw new Error('no'); } } }, doc: fakeDoc(null, { hand: false }), win }), false);
  // no clipboard (an http page), nothing by hand
  assert.equal(await copyText('x', { nav: {}, doc: fakeDoc(null), win }), false);
  // an insecure context is not asked
  assert.equal(await copyText('x', { nav: { clipboard: { writeText: async () => seen.push('asked') } }, doc: fakeDoc(null), win: { isSecureContext: false } }), false);
  assert.equal(seen.includes('asked'), false);
});

test('shareLink: asks the page, copies the cleaned address and says so only when it did', async () => {
  const win = fakeWin('https://core.woolyai.org/?from=umbrella#leadership'), bar = fakeBar(), doc = fakeDoc(bar);
  const told = [], copied = [];
  const nav = { clipboard: { writeText: async (t) => copied.push(t) } };
  const note = (text, o) => told.push([text, o]);
  // a page that never listens: today's behaviour, the address as it is (cleaned)
  let r = await shareLink(bar, { note, win, doc, nav });
  assert.deepEqual(copied, ['https://core.woolyai.org/#leadership']);
  assert.deepEqual(told.pop(), ['Link copied', { tone: 'navy' }]);
  assert.equal(r.copied, true);
  // a page that answers
  bar.addEventListener('mammoth:share', (e) => { e.detail.view = { at: 'team', rec: 'store:C1', x: { as: 'drew' } }; e.detail.said = 'It opens Green Leaf.'; });
  r = await shareLink(bar, { note, win, doc, nav });
  assert.equal(copied.pop(), 'https://core.woolyai.org/#at=team&rec=store:C1');
  assert.deepEqual(told.pop(), ['Link copied. It opens Green Leaf.', { tone: 'navy' }]);
  // the browser refuses: the link is shown to copy by hand, and "Link copied" is not said
  r = await shareLink(bar, { note, win, doc, nav: { clipboard: { writeText: async () => { throw new Error('denied'); } } } });
  assert.equal(r.copied, false);
  assert.deepEqual(told.pop(), ['Copy this link', { tone: 'navy', field: 'https://core.woolyai.org/#at=team&rec=store:C1', stay: true }]);
  assert.equal(told.length, 0);
});

test('shareLink: a page that is slow or fails to answer does not stop the copy; a link that cannot be made safe says so', async () => {
  const win = fakeWin('https://core.woolyai.org/#leadership'), bar = fakeBar(), doc = fakeDoc(bar);
  const copied = [], told = [];
  const nav = { clipboard: { writeText: async (t) => copied.push(t) } };
  const note = (text, o) => told.push([text, o]);
  bar.addEventListener('mammoth:share', (e) => { e.detail.wait.push(new Promise((res) => setTimeout(() => { e.detail.view = { at: 'late' }; res(); }, 10))); });
  await shareLink(bar, { note, win, doc, nav });
  assert.equal(copied.pop(), 'https://core.woolyai.org/#at=late');
  const bar2 = fakeBar();
  bar2.addEventListener('mammoth:share', (e) => { e.detail.wait.push(Promise.reject(new Error('boom'))); });
  await shareLink(bar2, { note, win, doc: fakeDoc(bar2), nav });
  assert.equal(copied.pop(), 'https://core.woolyai.org/#leadership');
  // a page that sets its own address, off this site
  const bar3 = fakeBar();
  bar3.addEventListener('mammoth:share', (e) => { e.detail.url = 'https://evil.test/'; });
  told.length = 0;
  assert.equal(await shareLink(bar3, { note, win, doc: fakeDoc(bar3), nav }), null);
  assert.equal(copied.length, 0);
  assert.equal(told[0][1].tone, 'bad');
});

test('pinTo: lights the element carrying data-pin, through the kit\'s glow; null when the page has none', async () => {
  const win = fakeWin(), doc = fakeDoc(fakeBar());
  const lit = [];
  win.mammoth.glow = (el) => lit.push(el);
  const el = { id: 'goal' };
  doc.pins.set('goal-card', el);
  assert.equal(await pinTo('goal-card', { doc, win }), el);
  assert.deepEqual(lit, [el]);
  assert.equal(await pinTo('nope', { doc, win, wait: 0 }), null);
  assert.equal(await pinTo('', { doc, win }), null);
  // with no glow function the approved class is added
  const win2 = fakeWin(), el2 = { classList: { add: (c) => el2.cls = c }, scrollIntoView() {} };
  doc.pins.set('b', el2);
  await pinTo('b', { doc, win: win2 });
  assert.equal(el2.cls, 'm-just-added');
});

test('bindShare: the icon is answered with the view and the kit\'s table state; undone, it is not', async () => {
  const win = fakeWin('https://core.woolyai.org/#leadership'), bar = fakeBar(), doc = fakeDoc(bar);
  win.mammoth.tables = { read: () => ({ t1: { sort: { col: 'Total', dir: 'desc' } } }) };
  const undo = bindShare({ read: async () => ({ at: 'team', rec: 'store:C1' }), said: (v) => `It opens ${v.rec}.` }, doc, win);
  const detail = { view: null, said: '', wait: [] };
  bar.dispatchEvent({ type: 'mammoth:share', detail });
  await Promise.all(detail.wait);
  assert.deepEqual(detail.view, { at: 'team', rec: 'store:C1', tables: { t1: { sort: { col: 'Total', dir: 'desc' } } } });
  assert.equal(detail.said, 'It opens store:C1.');
  undo();
  assert.equal(bar.count('mammoth:share'), 0);
  assert.equal(win.count('hashchange'), 0);
  // without table support, and with tables off
  const off = bindShare({ read: () => ({ at: 'a' }), tables: false }, doc, win);
  const d2 = { wait: [] };
  bar.dispatchEvent({ type: 'mammoth:share', detail: d2 });
  await Promise.all(d2.wait);
  assert.deepEqual(d2.view, { at: 'a' });
  off();
});

test('bindShare: a link opened is applied once, held to what the person can see, said once, and taken out of the address', async () => {
  const win = fakeWin('https://core.woolyai.org/#at=team&rec=store:C1&f=Brand:XX&pin=goal-card'), bar = fakeBar(), doc = fakeDoc(bar);
  const notes = [], lit = [];
  win.mammoth.note = (t, o) => notes.push([t, o]);
  win.mammoth.glow = (el) => lit.push(el);
  doc.pins.set('goal-card', { name: 'card' });
  const got = [];
  bindShare({
    apply(view, can) { got.push(view); can.lost('a filter on a brand you do not have'); },
  }, doc, win);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(got.length, 1);
  assert.deepEqual(got[0], { at: 'team', rec: 'store:C1', f: [['Brand', 'XX']], pin: 'goal-card' });
  assert.equal(win.location.hash, '', 'the words are not kept in the address');
  assert.equal(notes.length, 1);
  assert.match(notes[0][0], /^Part of that link is gone: it pointed at a filter on a brand you do not have\./);
  assert.equal(lit.length, 1, 'the pin is lit');
});

test('bindShare: a hash route is left alone (not a link); the app\'s own address is not taken out; a throw is said, not thrown', async () => {
  const win = fakeWin('https://core.woolyai.org/#leadership'), bar = fakeBar(), doc = fakeDoc(bar);
  const notes = [];
  win.mammoth.note = (t) => notes.push(t);
  let n = 0;
  bindShare({ apply(view) { n += 1; win.setHash('team'); if (view.at === 'boom') throw new Error('x'); } }, doc, win);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(n, 0);
  assert.equal(win.location.hash, '#leadership');
  // a link arrives in the same tab: applied; the app rewrote the address to its own route, which stays
  win.setHash('#at=team&rec=store:C1');
  await win.fire('hashchange');
  assert.equal(n, 1);
  assert.equal(win.location.hash, '#team');
  // the app's own writes are not links
  await win.fire('hashchange');
  assert.equal(n, 1);
  // apply throws
  win.setHash('#at=boom');
  await win.fire('hashchange');
  assert.match(notes.at(-1), /^Part of that link is gone/);
});

test('bindShare: the kit\'s tables are put back once drawn, and what is not there is said', async () => {
  const win = fakeWin('https://core.woolyai.org/#at=orders&ts=t1/Total:desc&ts=t9/X:asc'), bar = fakeBar(), doc = fakeDoc(bar);
  const notes = [], calls = [];
  win.mammoth.note = (t) => notes.push(t);
  win.mammoth.tables = { apply(map) { calls.push(Object.keys(map)); const pending = {}, lost = []; for (const id of Object.keys(map)) { if (id === 't1' && calls.length < 2) pending[id] = map[id]; else if (id === 't9') lost.push('a sort on a column that is not here'); } return { pending, lost }; } };
  bindShare({ apply() {} }, doc, win);
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(calls[0].sort(), ['t1', 't9']);
  assert.deepEqual(calls[1], ['t1']);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /a sort on a column that is not here/);
});

test('header.js asks the page through shareLink, and its toasts can hold a link to copy by hand', () => {
  const src = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
  assert.match(src, /if \(what === 'link'\) \{ await shareLink\(this, \{ note \}\); return; \}/);
  assert.doesNotMatch(src, /clipboard\?\.writeText\(location\.href\)/);
  assert.match(src, /deniedUrl\(this\.umbrella, this\.app, location\.href, location\.origin\)/);
  assert.match(src, /signInHref\(this\.umbrella, location\.href, location\.origin\)/);
  assert.match(src, /note\(text, \{ tone = 'ok', undo, action, onAction, field, stay \} = \{\}\)/);
  assert.match(src, /glow: \(el\) => mJustAdded\(el/);
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  assert.match(css, /\.m-note__field \{/);
});

test('bindShare plain: an app\'s own words are written bare in the copied address', async () => {
  const win = fakeWin('https://build.woolyai.org/#leadership'), bar = fakeBar(), doc = fakeDoc(bar);
  const copied = [];
  bindShare({ read: () => ({ at: 'kpi', b: 'hh', x: { card: 'hh-slow', sel: 'line:a' } }), plain: ['card', 'sel'] }, doc, win);
  await shareLink(bar, { note() {}, win, doc, nav: { clipboard: { writeText: async (t) => copied.push(t) } } });
  assert.deepEqual(copied, ['https://build.woolyai.org/#at=kpi&b=hh&card=hh-slow&sel=line:a']);
});

test('build\'s own addresses read through the kit and write back the same words', () => {
  const plain = ['sel', 'line', 'card', 'promo', 'ptab', 'cfg', 'issue', 'item'];
  const pairs = (h) => [...new URLSearchParams(h.slice(1)).entries()].map(([k, v]) => `${k}=${v}`).sort().join('&');
  for (const h of [
    '#at=items&b=hh&sel=line%3Ahh-slow&tab=supply&m=Sep+2026&win=6~Jan+26~Jun+26&view=table&q=green+leaf&f=tier%3A1&f=type%3AFlower',
    '#at=kpi&b=hh&card=hh-slow&line=a%3Ab&sort=name&win=custom~Jan+19~Feb+19',
    '#at=promos&promo=ev-12&ptab=rules&c=st9',
    '#at=config&cfg=supply',
    '#at=issues&issue=ex%2F7&c=abc',
    '#at=build&item=1042&c=th1&f=status%3AShort',
  ]) assert.equal(pairs(encodeView(parseView(h), { plain })), pairs(h), h);
});

// ---- Dec 17: the context menu's Copy link and Open in new tab, for one spot on the page (docs/context-menu.md) ----
import { viewForTarget, shareAddress } from '../src/share.js';

test('viewForTarget: a record or something that opens is named alone; a spot to light is the page as it is, with the pin', () => {
  const page = { at: 'team', rep: 'drew', m: '2026-11', c: '12', open: 'so:SO9', tables: { t1: { sort: { col: 'Total', dir: 'desc' } } } };
  assert.deepEqual(viewForTarget(page, { rec: 'store:C010447' }), { rec: 'store:C010447' });
  assert.deepEqual(viewForTarget(page, { open: 'so:SO123' }), { open: 'so:SO123' });
  assert.deepEqual(viewForTarget(page, { rec: 'store:C1', open: 'so:SO1', pin: 'goal-card' }), { rec: 'store:C1', open: 'so:SO1' }, 'a record has no spot of the page to light');
  // a pin keeps the page's own view, but not an open thread or a dialog that happens to be open
  assert.deepEqual(viewForTarget(page, { pin: 'goal-card' }), { at: 'team', rep: 'drew', m: '2026-11', tables: page.tables, pin: 'goal-card' });
  assert.deepEqual(viewForTarget(null, { pin: 'goal-card' }), { pin: 'goal-card' });
  // nothing to say: the page's view stays as it was
  assert.deepEqual(viewForTarget(page, {}), page);
  assert.equal(viewForTarget(null, {}), null);
  // caps and shapes are the link grabber's: a record that is not kind:key is left out when it is written
  assert.equal(encodeView(viewForTarget(null, { rec: 'C010447' })), '');
});

test('Copy link on a spot: the page is asked, the record is named alone, the copy and the toast are the link icon\'s', async () => {
  const win = fakeWin('https://core.woolyai.org/#at=team&rep=drew'), bar = fakeBar(), doc = fakeDoc(bar);
  const told = [], copied = [], reads = [];
  const nav = { clipboard: { writeText: async (t) => copied.push(t) } };
  const note = (text, o) => told.push([text, o]);
  bindShare({ read: () => { reads.push(1); return { at: 'team', rep: 'drew', m: '2026-11' }; }, said: (v) => (v.rec ? `It opens ${v.rec}.` : 'It opens the team.') }, doc, win);
  let r = await shareLink(bar, { note, win, doc, nav, target: { rec: 'store:C010447' } });
  assert.equal(copied.pop(), 'https://core.woolyai.org/#rec=store:C010447');
  assert.deepEqual(told.pop(), ['Link copied. It opens store:C010447.', { tone: 'navy' }]);
  assert.equal(reads.length, 0, 'a record is named alone: the page\'s own view is not read');
  assert.equal(r.copied, true);
  // a spot to light: the page's own view, then the pin
  await shareLink(bar, { note, win, doc, nav, target: { pin: 'goal-card' } });
  assert.equal(copied.pop(), 'https://core.woolyai.org/#at=team&rep=drew&m=2026-11&pin=goal-card');
  assert.equal(reads.length, 1);
  told.length = 0;
  // the icon itself is as it was
  await shareLink(bar, { note, win, doc, nav });
  assert.equal(copied.pop(), 'https://core.woolyai.org/#at=team&rep=drew&m=2026-11');
  // the browser refuses: the address is shown to copy by hand, as for the icon
  told.length = 0;
  r = await shareLink(bar, { note, win, doc, nav: { clipboard: { writeText: async () => { throw new Error('denied'); } } }, target: { rec: 'store:C1' } });
  assert.equal(r.copied, false);
  assert.deepEqual(told.pop(), ['Copy this link', { tone: 'navy', field: 'https://core.woolyai.org/#rec=store:C1', stay: true }]);
});

test('Open in new tab: shareAddress gives the same address without copying; a page that never answers still gets the spot', async () => {
  const win = fakeWin('https://core.woolyai.org/stores?from=umbrella#leadership'), bar = fakeBar(), doc = fakeDoc(bar);
  // no bindShare: the page's own path, the spot's words, nothing from View as or where they came from
  let a = await shareAddress(bar, { win, doc, target: { open: 'so:SO123' } });
  assert.equal(a.url, 'https://core.woolyai.org/stores#open=so:SO123');
  assert.equal(a.said, '');
  // a spot that has nothing to say is the page's own address
  a = await shareAddress(bar, { win, doc });
  assert.equal(a.url, 'https://core.woolyai.org/stores#leadership');
  // too long to make safe: null
  a = await shareAddress(bar, { win, doc, target: { pin: 'x'.repeat(200) } });
  assert.ok(a.url === null || a.url.length < 4000);
});

test('bindShare: a link\'s thread is handed to the comments before the address is cleared, whether they have loaded or not', async () => {
  // not loaded yet: it waits for them on window.mammoth
  const win = fakeWin('https://core.woolyai.org/#rec=store:C1&c=12');
  bindShare({ apply() {} }, fakeDoc(fakeBar()), win);
  assert.equal(win.mammoth.thread.id, '12', 'at once, not after apply');
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(win.location.hash, '', 'the words are still taken out');
  assert.equal(win.mammoth.thread.hash, '#rec=store:C1&c=12');
  // loaded: told straight away, and again when a link is pasted into the open page
  const win2 = fakeWin('https://core.woolyai.org/#rec=store:C1&c=12'), got = [];
  win2.mammoth.comments = { linked: (t) => got.push([t.id, !!t.pasted]) };
  bindShare({ apply() {} }, fakeDoc(fakeBar()), win2);
  await new Promise((r) => setTimeout(r, 5));
  win2.setHash('#rec=store:C2&c=13'); await win2.fire('hashchange');
  assert.deepEqual(got, [['12', false], ['13', true]]);
  assert.equal(win2.mammoth.thread, undefined);
  // no thread, nothing handed
  const win3 = fakeWin('https://core.woolyai.org/#rec=store:C1');
  bindShare({ apply() {} }, fakeDoc(fakeBar()), win3);
  assert.equal(win3.mammoth.thread, undefined);
});

test('a spot with its own address is copied as that address, cleaned, without asking the page; nothing but a web address is', async () => {
  let asked = 0;
  const win = { location: { href: 'https://umbrella.woolyai.org/threads#c=4', origin: 'https://umbrella.woolyai.org' }, CustomEvent };
  const bar = { dispatchEvent: () => { asked += 1; } }, doc = {};
  const of = async (href) => (await shareAddress(bar, { win, doc, target: { href } })).url;
  assert.equal(await of('/settings/?person=maya%40mammoth.org'), 'https://umbrella.woolyai.org/settings/?person=maya%40mammoth.org');
  assert.equal(await of('https://core.woolyai.org/#rec=store:C1&c=12&as=u-maya'), 'https://core.woolyai.org/#rec=store:C1&c=12', 'a thread\u2019s own link, in its app; never who is looking');
  assert.equal(await of('javascript:alert(1)'), null);
  assert.equal(await of('http://evil.example/x'), null);
  assert.equal(asked, 0);
});
