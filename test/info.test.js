import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataSaid, info } from '../src/info.js';

const at = '2026-12-09T17:12:00Z', now = new Date('2026-12-09T20:00:00Z');

test('the data chip says where the data stands, when it loaded in the person’s zone, and what a click does', () => {
  assert.equal(dataSaid({ state: 'fresh', loaded: at, now, open: true }), 'Current. Loaded Dec 9, 9:12 AM PT. Click to open Data health.');
  assert.equal(dataSaid({ state: 'late', loaded: at, now, tz: 'America/New_York' }), 'Late. Last loaded Dec 9, 12:12 PM ET.');
  assert.equal(dataSaid({ state: 'failed', loaded: at, now, open: true }), 'Failed. Last loaded Dec 9, 9:12 AM PT. Click to open Data health.');
});

test('an unknown state reads as current, and no time says nothing about one', () => {
  assert.equal(dataSaid({ state: 'odd', loaded: at, now }), 'Current. Loaded Dec 9, 9:12 AM PT.');
  assert.equal(dataSaid({ state: 'late' }), 'Late.');
});

test('the i escapes its words', () => {
  assert.match(info('a < b'), /data-m-info="a &lt; b"/);
});

// ---- Dec 16: the structured tooltip (.m-tip), docs/tips.md ----
import { readFileSync } from 'node:fs';
import { dataTip, since, tipWords } from '../src/info.js';
import { place, tipHtml, tipSpec } from '../public/info.js';

test('info(): a plain string is as it was; the object form carries the card as JSON and its words as the plain tip', () => {
  assert.match(info('Dropped Dec 9'), /^<span class="m-info" tabindex="0" role="button" aria-label="More: Dropped Dec 9" data-m-info="Dropped Dec 9"><span aria-hidden="true">i<\/span><\/span>$/);
  assert.doesNotMatch(info('Dropped Dec 9'), /data-m-tip/);
  assert.equal(info(''), '');
  assert.equal(info(undefined), '');
  const rich = info({ head: 'Points', body: 'What a store earns.', rows: [{ label: 'Rate', value: '2 pts' }], link: { label: 'How points work', href: '/help' } });
  assert.match(rich, /data-m-info="Points\. What a store earns\. Rate: 2 pts"/);
  const json = rich.match(/data-m-tip="([^"]*)"/)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  assert.equal(JSON.parse(json).head, 'Points');
  assert.equal(info({}), '');
  assert.equal(tipWords({ status: { tone: 'pos', text: 'Current' } }), 'Current');
});

test('the card: a string is one line; an object gets head, main line, rows, status, link, every word escaped', () => {
  assert.equal(tipHtml('a < b'), '<div class="m-tip__body">a &lt; b</div>');
  const html = tipHtml({ head: 'core data', body: 'Updated 2 h ago', rows: [{ label: 'Sources', value: '8' }, { label: 'With problems', value: '1', tone: 'neg' }, { label: 'Empty', value: '' }], status: { tone: 'late', text: 'Late' }, link: { label: 'Data <health>', href: '/settings/health?app=core&x=1' } });
  assert.match(html, /^<div class="m-tip__head m-label">core data<\/div><div class="m-tip__body">Updated 2 h ago<\/div><dl class="m-tip__rows">/);
  assert.equal((html.match(/<div class="m-tip__row">/g) || []).length, 2, 'a row with no value is left out');
  assert.match(html, /<dd class="m-tip__v m-tip__v--neg">1<\/dd>/);
  assert.match(html, /<i class="m-tip__dot m-tip__dot--late" aria-hidden="true"><\/i><span>Late<\/span>/);
  assert.match(html, /<a class="m-tip__link" href="\/settings\/health\?app=core&amp;x=1">Data &lt;health&gt;<\/a>$/);
  assert.equal(tipHtml({}), '');
});

test('the card: a link only goes somewhere safe, and unknown tones read as muted', () => {
  assert.equal(tipSpec({ body: 'x', link: { label: 'Go', href: 'javascript:alert(1)' } }).link, null);
  assert.equal(tipSpec({ body: 'x', link: { label: 'Go', href: 'https://umbrella.woolyai.org/settings/health' } }).link.href, 'https://umbrella.woolyai.org/settings/health');
  assert.equal(tipSpec({ status: { tone: 'odd', text: 'Hm' } }).status.tone, 'muted');
  assert.equal(tipSpec({ status: { tone: 'bad', text: 'Failed' } }).status.tone, 'neg');
});

// the screen is 1440x900 or a phone 390x844; a tip 300x120
const T = { width: 300, height: 120 }, view = { width: 390, height: 844 };
const inside = (p, t, v) => p.left >= 0 && p.top >= 0 && p.left + t.width <= v.width && p.top + t.height <= v.height;
test('placement: above the thing if it fits, below if not, and never off the screen', () => {
  const mid = place({ anchor: { top: 400, left: 180, width: 30, height: 20 }, tip: T, view });
  assert.equal(mid.below, false); assert.equal(mid.top, 400 - 8 - 120); assert.equal(mid.left, 45);
  const top = place({ anchor: { top: 20, left: 180, width: 30, height: 20 }, tip: T, view });
  assert.equal(top.below, true); assert.equal(top.top, 20 + 20 + 8);
  for (const [x, y] of [[0, 0], [360, 0], [0, 820], [380, 400], [195, 830], [-20, 400], [500, 400]]) {
    const p = place({ anchor: { top: y, left: x, width: 20, height: 20 }, tip: T, view });
    assert.ok(inside(p, T, view), `at ${x},${y}: ${JSON.stringify(p)}`);
  }
});
test('placement: the point stays over the thing and inside the card; a tip taller than the room is held on the screen', () => {
  const edge = place({ anchor: { top: 300, left: 2, width: 20, height: 20 }, tip: T, view });
  assert.equal(edge.left, 6); assert.equal(edge.arrow, 12);   // the i's centre is 6 px in from the card's edge: the point is held 12 px in
  const right = place({ anchor: { top: 300, left: 368, width: 20, height: 20 }, tip: T, view });
  assert.equal(right.left, 84); assert.ok(right.arrow > T.width - 12 - 1 && right.arrow <= T.width - 12);
  const tall = { width: 300, height: 700 };
  const p = place({ anchor: { top: 420, left: 100, width: 20, height: 20 }, tip: tall, view: { width: 390, height: 844 } });
  assert.ok(inside(p, tall, { width: 390, height: 844 }), JSON.stringify(p));
  const huge = place({ anchor: { top: 420, left: 100, width: 20, height: 20 }, tip: { width: 300, height: 2000 }, view });
  assert.equal(huge.top, 6, 'taller than the screen: from the top');
});

test('"2 h ago": minutes, then hours up to a day, then ago()', () => {
  const now = new Date('2026-12-16T20:00:00Z');
  assert.equal(since('2026-12-16T19:59:40Z', { now }), 'just now');
  assert.equal(since('2026-12-16T19:48:00Z', { now }), '12 min ago');
  assert.equal(since('2026-12-16T18:05:00Z', { now }), '1 h ago');
  assert.equal(since('2026-12-16T17:50:00Z', { now }), '2 h ago');
  assert.equal(since('2026-12-15T17:50:00Z', { now }), 'yesterday');
  assert.equal(since('nonsense', { now }), '');
});

test('the data chip card: source, how long ago, exact Pacific time, status, next run, counts, a link; what is not known is left out', () => {
  const now = new Date('2026-12-16T19:30:00Z'), loaded = '2026-12-16T17:12:00Z';
  const full = dataTip({ app: 'core', state: 'late', loaded, next: '2026-12-17T11:00:00Z', sources: 8, problems: 1, href: 'https://umbrella.woolyai.org/settings/health?app=core', now });
  assert.deepEqual(full, {
    head: 'core data', body: 'Updated 2 h ago',
    rows: [{ label: 'Last loaded', value: 'Dec 16, 9:12 AM PT' }, { label: 'Next run', value: 'Dec 17, 3:00 AM PT' }, { label: 'Sources', value: '8' }, { label: 'With problems', value: '1', tone: 'neg' }],
    status: { tone: 'late', text: 'Late' }, link: { label: 'Data health', href: 'https://umbrella.woolyai.org/settings/health?app=core' },
  });
  const bare = dataTip({ app: 'build', loaded, now });
  assert.deepEqual(bare, { head: 'build data', body: 'Updated 2 h ago', rows: [{ label: 'Loaded', value: 'Dec 16, 9:12 AM PT' }], status: { tone: 'pos', text: 'Current' } });
  assert.equal(dataTip({ app: 'core', source: 'Snowflake nightly', state: 'failed', loaded, sources: 5, problems: 0, now }).rows[2].value, 'None');
  assert.equal(dataTip({ state: 'odd', now }).status.text, 'Current');
  assert.equal(dataTip({ loaded: 'nope', next: 'nope', sources: 'x', now }).rows.length, 0);
  // it goes straight into the card
  assert.match(tipHtml(full), /Data health<\/a>$/);
});

test('kit.css: the tooltip is a card in the kit’s own variables (no black, no new colours), ASCII, CRLF kept', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const block = css.slice(css.indexOf('.m-tip {'), css.indexOf('/* a short-list dropdown'));
  assert.match(block, /\.m-tip\b[^}]*background: var\(--m-card\)[^}]*border: 1px solid var\(--m-line\)/);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,6}\b/);
  for (const c of ['__head', '__body', '__rows', '__row', '__v', '__status', '__dot', '__link']) assert.ok(block.includes(`.m-tip${c}`), c);
  assert.doesNotMatch(css, /[^\x00-\x7f]/);
  assert.match(css, /\r\n/);
});

// ---- Dec 17: one tooltip system: data-tip, and a native title upgraded to the card (docs/tips.md) ----
import { tipWordsOf, upgradable, keptAs, isCut, upgradeTitle } from '../public/info.js';

// an element, faked just enough: attributes, its text, what it sits in
function el(tag, attrs = {}, { text = '', inside = [], ns = 'http://www.w3.org/1999/xhtml' } = {}) {
  const a = new Map(Object.entries(attrs));
  return {
    tagName: tag.toUpperCase(), namespaceURI: ns, textContent: text,
    getAttribute: (k) => (a.has(k) ? a.get(k) : null), setAttribute: (k, v) => a.set(k, String(v)), removeAttribute: (k) => a.delete(k), hasAttribute: (k) => a.has(k),
    closest: (sel) => (sel === '[data-native-title]' && (a.has('data-native-title') || inside.includes('data-native-title')) ? {} : null),
    attrs: a,
  };
}

test('title upgrade: a title on app content moves to data-tip, and its words are kept for a screen reader', () => {
  // an icon button: no text, no name: the title becomes its name
  const b = el('button', { title: 'Open the store' });
  assert.equal(upgradeTitle(b), 'Open the store');
  assert.equal(b.attrs.get('data-tip'), 'Open the store');
  assert.equal(b.attrs.has('title'), false, 'the browser\'s own box is gone');
  assert.equal(b.attrs.get('aria-label'), 'Open the store');
  // a button with words keeps its name; the title is its description (a hidden copy of the words, pointed at)
  const made = [];
  const t = el('button', { title: 'Show only core in the tables' }, { text: 'Core' });
  upgradeTitle(t, { describe: (w) => { made.push(w); return 'd1'; } });
  assert.equal(t.attrs.get('aria-label'), undefined);
  assert.equal(t.attrs.get('aria-describedby'), 'd1');
  assert.deepEqual(made, ['Show only core in the tables']);
  // an element that already points at something keeps it
  const p = el('span', { title: 'More', 'aria-describedby': 'x' }, { text: 'n' });
  upgradeTitle(p, { describe: () => 'd2' });
  assert.equal(p.attrs.get('aria-describedby'), 'x d2');
  upgradeTitle(p, { describe: () => 'd2' });   // (title already gone: nothing happens again)
  assert.equal(p.attrs.get('aria-describedby'), 'x d2');
  // no way to make a hidden copy: aria-description
  const q = el('span', { title: 'More' }, { text: 'n' });
  upgradeTitle(q, {});
  assert.equal(q.attrs.get('aria-description'), 'More');
  // an img with an alt is named by it
  const im = el('img', { title: 'A photo of Heavy Hitters', alt: 'Heavy Hitters' });
  upgradeTitle(im, { describe: () => 'd3' });
  assert.equal(im.attrs.get('aria-label'), undefined);
  assert.equal(im.attrs.get('aria-describedby'), 'd3');
});

test('title upgrade: form fields, the browser\'s own elements, SVG, data-native-title and empty titles are left alone', () => {
  for (const tag of ['input', 'textarea', 'select', 'option', 'iframe', 'object', 'embed', 'html', 'meta', 'link', 'script', 'style', 'title']) {
    const x = el(tag, { title: 'hint' });
    assert.equal(upgradeTitle(x), '', tag);
    assert.equal(x.attrs.get('title'), 'hint', `${tag} keeps its title`);
  }
  const marked = el('button', { title: 'native please', 'data-native-title': '' });
  assert.equal(upgradeTitle(marked), '');
  assert.equal(marked.attrs.get('title'), 'native please');
  const within = el('span', { title: 'inside a marked card' }, { inside: ['data-native-title'] });
  assert.equal(upgradeTitle(within), '', 'anything inside a data-native-title');
  assert.equal(upgradeTitle(el('path', { title: 'x' }, { ns: 'http://www.w3.org/2000/svg' })), '');
  assert.equal(upgradeTitle(el('span', { title: '   ' })), '', 'a blank title stays (it keeps a parent\'s tooltip off, as the browser does)');
  assert.equal(upgradeTitle(el('span', {})), '');
  assert.equal(upgradeTitle(null), '');
  assert.equal(upgradable({ tag: 'button', title: 'a' }), true);
  assert.equal(upgradable({ tag: 'BUTTON', title: 'a', native: true }), false);
});

test('title upgrade: a data-tip already there wins; a page with its own engine gets data-m-title instead', () => {
  const both = el('span', { 'data-tip': 'The kit\'s', title: 'The browser\'s' }, { text: 'x' });
  upgradeTitle(both);
  assert.equal(both.attrs.get('data-tip'), 'The kit\'s');
  assert.equal(both.attrs.has('title'), false);
  const own = el('button', { title: 'Words' });
  upgradeTitle(own, { attr: 'data-m-title' });
  assert.equal(own.attrs.get('data-m-title'), 'Words');
  assert.equal(own.attrs.has('data-tip'), false);
});

test('title words: spaces tidied, line breaks kept; an icon is named, a labelled button is described; a cut name is found', () => {
  assert.equal(tipWordsOf('  Not ready:\n  no photo \u00a0\n  no copy '), 'Not ready:\nno photo\nno copy');
  assert.equal(tipWordsOf(null), '');
  assert.equal(keptAs({}), 'label');
  assert.equal(keptAs({ hasName: true }), 'describe');
  assert.equal(keptAs({ hasText: true }), 'describe');
  assert.equal(isCut({ scrollWidth: 120, clientWidth: 100 }), true);
  assert.equal(isCut({ scrollWidth: 100, clientWidth: 100 }), false);
  assert.equal(isCut({ scrollWidth: 100, clientWidth: 100, children: [{ scrollWidth: 140, clientWidth: 100 }] }), true, 'a child that runs out counts');
});

test('kit.css: the day card and the comment button no longer draw their own CSS cards; the one card is a popover with its own defaults put back', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.doesNotMatch(css, /\.m-vday[^{]*:hover::after/);
  assert.doesNotMatch(css, /\.m-cmt-btn[^{]*::after/);
  assert.match(css, /\.m-tip\[popover\] \{ inset: auto; margin: 0; overflow: visible; \}/);
  assert.match(css, /\.m-tip--info \.m-tip__body \{ white-space: pre-line; \}/);
  // the engine itself: hover waits, the keyboard does not, a modal dialog gets the tip inside it, a touch tap is not a title
  const js = readFileSync(new URL('../public/info.js', import.meta.url), 'utf8');
  for (const w of ['const HOVER = 400', 'showPopover', "dialog[open]", 'focus-visible', 'data-tip-cut', 'appTip', 'data-own-tips', 'window.__mammothInfo = 2']) assert.ok(js.includes(w), w);
});
