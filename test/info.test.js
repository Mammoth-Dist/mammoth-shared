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
