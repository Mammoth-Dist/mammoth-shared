import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { railItem, railMatch, railFilter, railGroups, railView, railStep, tabStop, countText, readFolded, saveFolded, storeKey, rowHtml, listHtml, railHtml, WORDS } from '../src/rail.js';

const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
const mk = (rows) => rows.map(railItem);
const SHOPS = mk([
  { id: 1, name: 'Green Leaf', detail: 'Ventura, 3 of 8 answered', tag: 'C4', group: 'C4', keys: ['C-1001', 'Acme Holdings'] },
  { id: 2, name: 'Sunset Dispensary', detail: 'Oxnard', tag: { text: 'C3', tone: 'navy' }, group: 'C3', done: true },
  { id: 3, name: 'Caf\u00e9 Verde', detail: 'Santa Barbara', tag: 'C4', group: 'C4' },
  { id: 4, name: 'High Tide', detail: 'Goleta', tag: 'C2' },
  { id: 5, name: 'The Roots', detail: 'Ojai', tag: 'C3', group: 'C3' },
]);
const ids = (xs) => xs.map((x) => x.id);

test('search: every word typed has to be somewhere in the row; case and accents do not matter', () => {
  assert.deepEqual(ids(railFilter(SHOPS, 'green')), ['1']);
  assert.deepEqual(ids(railFilter(SHOPS, 'GREEN  leaf')), ['1']);
  assert.deepEqual(ids(railFilter(SHOPS, 'cafe')), ['3'], 'an accent is not in the way');
  assert.deepEqual(ids(railFilter(SHOPS, 'green oxnard')), [], 'both words, in the same row');
  assert.deepEqual(ids(railFilter(SHOPS, 'ventura answered')), ['1'], 'the detail line is searched');
  assert.deepEqual(ids(railFilter(SHOPS, 'c-1001')), ['1'], 'keys are searched though they are not drawn');
  assert.deepEqual(ids(railFilter(SHOPS, 'c3')), ['2', '5'], 'a tag or a group is searched');
  assert.equal(railFilter(SHOPS, '   '), SHOPS, 'nothing typed shows everything');
  assert.equal(railMatch(SHOPS[0], ''), true);
});

test('groups: a group sits where its first row is, its rows together; a row with no group stands alone', () => {
  const g = railGroups(SHOPS);
  assert.deepEqual(g.map((x) => [x.key, ids(x.items)]), [['C4', ['1', '3']], ['C3', ['2', '5']], [null, ['4']]]);
  const ordered = railGroups(SHOPS, { order: ['C3', 'C4'] });
  assert.deepEqual(ordered.map((x) => x.key), ['C3', 'C4', null], 'an order puts those groups first, in that order');
  assert.deepEqual(railGroups(SHOPS, { order: ['C4'] }).map((x) => x.key), ['C4', 'C3', null], 'the rest keep the order given');
  assert.deepEqual(railGroups([]), []);
});

test('the view: what matches, in groups with counts and a line from the app; the count of shown and of all', () => {
  const v = railView(SHOPS, { q: 'c3', meta: (k, rows) => `${rows.length} here` });
  assert.deepEqual(v.groups.map((g) => [g.key, g.items.length, g.meta]), [['C3', 2, '2 here']]);
  assert.deepEqual(v.ids, ['2', '5']);
  assert.equal(v.shown, 2); assert.equal(v.total, 5);
  assert.equal(railView(SHOPS).groups[2].meta, '', 'an unnamed group has no line');
  assert.equal(countText(5, 5), '5');
  assert.equal(countText(2, 5), '2 of 5');
});

test('an item: ids are text, a tag has a tone that is one of the five, detail and keys are optional', () => {
  const it = railItem({ id: 7, name: 'X', tag: { text: 'B', tone: 'loud' }, keys: ['a', 'b'] });
  assert.equal(it.id, '7'); assert.deepEqual(it.tag, { text: 'B', tone: 'state' }); assert.equal(it.keys, 'a b'); assert.equal(it.detail, ''); assert.equal(it.done, false); assert.equal(it.group, null);
  assert.equal(railItem({ id: 1, name: 'Y', tag: '' }).tag, null);
  assert.deepEqual(railItem({ id: 1, name: 'Y', tag: 'C4' }).tag, { text: 'C4', tone: 'state' });
});

test('keyboard: arrows move between the search and the rows, Enter opens, Escape clears, "/" goes to the search', () => {
  const rows = ['a', 'b', 'c'];
  const step = (at, key, more = {}) => railStep({ ids: rows, at, key, current: 'b', q: '', ...more });
  assert.deepEqual(step('search', 'ArrowDown'), { focus: 'b' }, 'from the search to the open row');
  assert.deepEqual(step('search', 'ArrowDown', { current: 'zzz' }), { focus: 'a' }, 'or the first, when the open one is not shown');
  assert.deepEqual(step('a', 'ArrowDown'), { focus: 'b' });
  assert.deepEqual(step('c', 'ArrowDown'), { focus: 'c' }, 'stops at the last');
  assert.deepEqual(step('b', 'ArrowUp'), { focus: 'a' });
  assert.deepEqual(step('a', 'ArrowUp'), { focus: 'search' }, 'Up from the first goes to the search');
  assert.deepEqual(step('search', 'ArrowUp'), {}, 'the search keeps its own Up');
  assert.deepEqual(step('b', 'Home'), { focus: 'a' }); assert.deepEqual(step('b', 'End'), { focus: 'c' });
  assert.deepEqual(step('search', 'Home'), {}, 'Home in the search moves the caret');
  const long = Array.from({ length: 30 }, (_, k) => `r${k}`);
  assert.deepEqual(railStep({ ids: long, at: 'r2', key: 'PageDown' }), { focus: 'r10' });
  assert.deepEqual(railStep({ ids: long, at: 'r25', key: 'PageDown' }), { focus: 'r29' });
  assert.deepEqual(railStep({ ids: long, at: 'r5', key: 'PageUp' }), { focus: 'r0' });
  assert.deepEqual(step('b', 'Enter'), { open: 'b' });
  assert.deepEqual(step('search', 'Enter', { q: 'gr' }), { open: 'a' }, 'Enter in the search opens the first match');
  assert.deepEqual(step('search', 'Enter'), {}, 'with nothing typed there is nothing to open');
  assert.deepEqual(step('search', 'Escape', { q: 'gr' }), { clear: true });
  assert.deepEqual(step('b', 'Escape', { q: 'gr' }), { clear: true }, 'from a row too');
  assert.deepEqual(step('search', 'Escape'), { focus: 'b' }, 'nothing to clear: leave the search for the open row');
  assert.deepEqual(step('b', 'Escape'), {}, 'left to the page (on a phone it goes back)');
  assert.deepEqual(step('b', '/'), { focus: 'search' }); assert.deepEqual(step('search', '/'), {}, 'a slash typed in the search is a slash');
  assert.deepEqual(step('b', 'x'), {});
  assert.deepEqual(railStep({ ids: [], at: 'search', key: 'ArrowDown' }), {}, 'no rows, nowhere to go');
});

test('one tab stop: the row last on, else the open one, else the first', () => {
  assert.equal(tabStop(['a', 'b', 'c'], 'c', 'b'), 'c');
  assert.equal(tabStop(['a', 'b', 'c'], null, 'b'), 'b');
  assert.equal(tabStop(['a', 'b', 'c'], 'zz', 'yy'), 'a');
  assert.equal(tabStop([], null, null), null);
  const html = listHtml(railView(SHOPS), { current: '2', tab: tabStop(railView(SHOPS).ids, null, '2') });
  assert.equal((html.match(/tabindex="0"/g) || []).length, 1);
  assert.match(html, /data-id="2" tabindex="0" aria-current="true"/);
});

test('folded: remembered per app (and per rail), the first visit takes the app\'s choice, a broken store changes nothing', () => {
  const data = new Map();
  const store = { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, v) };
  assert.equal(storeKey('survey'), 'mammoth-rail:survey'); assert.equal(storeKey('core', 'rep'), 'mammoth-rail:core:rep');
  assert.equal(readFolded(store, 'survey'), false); assert.equal(readFolded(store, 'survey', '', true), true, 'nothing saved: the app\'s choice');
  saveFolded(store, 'survey', '', true);
  assert.equal(data.get('mammoth-rail:survey'), '1'); assert.equal(readFolded(store, 'survey', '', false), true, 'what a person did wins');
  saveFolded(store, 'survey', '', false);
  assert.equal(readFolded(store, 'survey', '', true), false);
  assert.equal(readFolded(store, 'core', 'rep'), false, 'another app, another rail');
  const broken = { getItem() { throw new Error('private mode'); }, setItem() { throw new Error('private mode'); } };
  assert.equal(readFolded(broken, 'survey', '', true), true); assert.doesNotThrow(() => saveFolded(broken, 'survey', '', true));
  assert.equal(readFolded(undefined, 'survey'), false);
});

test('the rows: a name, a detail line, a tag and a done mark; everything typed by an app is escaped', () => {
  const it = railItem({ id: '<1>', name: 'A & "B"', detail: '<script>x</script>', tag: { text: '<C4>', tone: 'ok' }, done: true });
  const html = rowHtml(it, { words: WORDS });
  assert.doesNotMatch(html, /<script>|<C4>|<1>/);
  assert.match(html, /A &amp; &quot;B&quot;/);
  assert.match(html, /class="m-tag m-tag--ok">&lt;C4&gt;</);
  assert.match(html, /class="m-rail__done" role="img" aria-label="Done"><svg/);
  const bare = rowHtml(railItem({ id: 'x', name: 'Only a name' }));
  assert.doesNotMatch(bare, /m-rail__detail|m-tag|m-rail__done/);
  const open = rowHtml(railItem({ id: 'x', name: 'N', done: false }), { slot: true });
  assert.match(open, /<span class="m-rail__done" aria-hidden="true"><\/span>/, 'a row not done keeps the place of the check, so the tags line up');
  assert.equal(railView(SHOPS).marks, true); assert.equal(railView(mk([{ id: 1, name: 'A' }])).marks, false, 'no row says done or not: no place kept');
  assert.match(rowHtml(railItem({ id: 'x', name: 'N', detailHtml: '<b>2</b> open' })), /<span class="m-rail__detail"><b>2<\/b> open<\/span>/, 'detailHtml is the app\'s own markup');
});

test('the list: groups have a head with a count and the app\'s line, rows alone have none, no match says so and offers to clear', () => {
  const v = railView(SHOPS, { meta: (k) => (k === 'C4' ? '1 open' : '') });
  const html = listHtml(v, { uid: 't' });
  assert.match(html, /<div class="m-rail__group" role="group" aria-labelledby="m-rail-t-g0"><div class="m-rail__ghead" id="m-rail-t-g0"><span class="m-rail__gname">C4<\/span><span class="m-rail__gcount m-figure">2<\/span><span class="m-rail__gmeta">1 open<\/span>/);
  assert.match(html, /m-rail-t-g1/); assert.doesNotMatch(html, /m-rail-t-g2/, 'a row with no group has no head');
  assert.match(html, /<\/div><button type="button" class="m-rail__row" data-id="4"/, 'High Tide stands alone after the groups');
  const none = listHtml(railView(SHOPS, { q: 'zzzz' }), { q: 'zzzz' });
  assert.match(none, /Nothing matches/); assert.match(none, /data-rail="clear"/);
  assert.doesNotMatch(listHtml(railView([]), { q: '' }), /data-rail="clear"/, 'an empty list has nothing to clear');
});

test('the rail: head with the title and count, the search, the list, and the strip it folds into', () => {
  const html = railHtml(railView(SHOPS), { title: 'stores', words: { ...WORDS, noun: ['store', 'stores'] }, folded: true });
  assert.match(html, /<span class="m-label m-rail__title">stores<\/span><span class="m-rail__count m-figure" role="status" aria-live="polite" data-rail="count">5<\/span>/);
  assert.match(html, /data-rail="fold" aria-expanded="false"/); assert.match(html, /class="m-rail__strip" data-rail="unfold" aria-expanded="false"/);
  assert.match(html, /placeholder="Find a store"/); assert.match(html, /aria-keyshortcuts="/);
  assert.doesNotMatch(railHtml(railView(SHOPS), { search: false }), /m-rail__search/);
  assert.match(railHtml(railView(SHOPS), { words: { ...WORDS, search: 'Find a store or number' } }), /placeholder="Find a store or number"/);
  assert.match(railHtml(railView(SHOPS, { q: 'c3' }), { q: 'c3' }), />2 of 5</, 'a narrowed list says how many of how many');
});

test('kit.css: the rail classes, the fold on the motion tokens, and the phone as the list page', () => {
  for (const s of ['.m-railed {', '.m-railed--left', '.m-railed__main', '.m-rail {', '.m-rail--folded', '.m-rail__panel', '.m-rail__search', '.m-rail__ghead', '.m-rail__row', '.m-rail__row[aria-current="true"]', '.m-rail__row.m-just-added', '.m-rail__name', '.m-rail__detail', '.m-rail__done', '.m-rail__strip', '.m-rail__none']) assert.ok(css.includes(s), s);
  assert.match(css, /\.m-rail \{[^}]*transition: width var\(--m-dur\) var\(--m-ease\)/, 'the fold takes the 200 ms token and the one curve');
  assert.match(css, /\.m-rail--folded \.m-rail__panel \{[^}]*visibility: hidden/, 'a folded panel is out of the keyboard\'s way');
  const phone = css.slice(css.indexOf('.m-railed, .m-railed--left { display: block; }'));
  assert.match(phone, /\.m-railed:not\(\[data-page\]\) > \.m-railed__main \{ display: none; \}/, 'the list is the page until a row is picked');
  assert.match(phone, /\.m-railed\[data-page\] > \.m-rail \{ display: none; \}/);
  assert.match(phone, /\.m-rail__strip, \.m-rail__fold \{ display: none; \}/, 'no folding on a phone');
  assert.doesNotMatch(css, /transition: all/, 'never transition: all');
  assert.doesNotMatch(css, /[^\x00-\x7f]/, 'kit.css stays ASCII');
  assert.ok(css.split('\n').every((l) => l === '' || l.endsWith('\r')), 'kit.css keeps CRLF');
});

test('what umbrella copies: public/rail.js imports only files the kit has, and the package exports both halves', () => {
  const src = readFileSync(new URL('../public/rail.js', import.meta.url), 'utf8');
  for (const [, from] of src.matchAll(/from\s+'(\.\/[^']+)'/g)) {
    const file = from.startsWith('./src/') ? new URL(`..${from.slice(1)}`, import.meta.url) : new URL(`../public/${from.slice(2)}`, import.meta.url);
    assert.ok(existsSync(file), `${from} is in the kit`);
  }
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.exports['./rail'], './src/rail.js'); assert.equal(pkg.exports['./rail-ui'], './public/rail.js');
});

test('a row may carry its record (rec), which is the row\'s data-rec: the right-click menu\'s Copy link and Add a comment find it there', () => {
  assert.match(rowHtml(railItem({ id: '1001', name: 'Green Leaf', rec: 'store:C1001' })), /<button type="button" class="m-rail__row" data-id="1001" data-rec="store:C1001" tabindex="-1">/);
  assert.doesNotMatch(rowHtml(railItem({ id: '1001', name: 'Green Leaf' })), /data-rec/);
  assert.match(rowHtml(railItem({ id: '1', name: 'x', rec: 'store:"><b>' })), /data-rec="store:&quot;&gt;&lt;b&gt;"/, 'escaped');
});
