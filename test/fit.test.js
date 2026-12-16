import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { judge, said, scrollsSideways, tooSmall, WIDTHS, PHONE } from '../src/fit.js';

const box = (o) => ({ name: 'div.x', overflowX: 'visible', scrollWidth: 300, clientWidth: 300, width: 300, height: 40, tappable: false, hidden: false, ...o });

test('a box scrolls sideways only when it may and its content is wider; a pixel or two is rounding', () => {
  assert.equal(scrollsSideways(box({ overflowX: 'auto', scrollWidth: 880, clientWidth: 302 })), true);
  assert.equal(scrollsSideways(box({ overflowX: 'hidden', scrollWidth: 880, clientWidth: 302 })), false);
  assert.equal(scrollsSideways(box({ overflowX: 'auto', scrollWidth: 302, clientWidth: 300 })), false);
  assert.equal(scrollsSideways(box({ overflowX: 'scroll', scrollWidth: 880, clientWidth: 302, hidden: true })), false);
});

test('a tap target under 24 px either way is too small; words that are not tappable are not', () => {
  assert.equal(tooSmall(box({ tappable: true, width: 120, height: 18 })), true);
  assert.equal(tooSmall(box({ tappable: true, width: 120, height: 28 })), false);
  assert.equal(tooSmall(box({ tappable: false, width: 120, height: 18 })), false);
});

test('a page judged at one width: the worst sideways scroll first, and one line each', () => {
  const r = judge({ width: 390, docWidth: 390, elements: [
    box({ name: 'div.tblwrap', overflowX: 'auto', scrollWidth: 880, clientWidth: 302 }),
    box({ name: 'div.mx-wrap', overflowX: 'auto', scrollWidth: 666, clientWidth: 358 }),
    box({ name: 'button.mvg__go', tappable: true, width: 200, height: 18 }),
    box({ name: 'button.mvg__go', tappable: true, width: 200, height: 18 }),
  ] });
  assert.equal(r.ok, false);
  assert.deepEqual(r.sideways.map((s) => s.name), ['div.tblwrap', 'div.mx-wrap']);
  assert.match(said(r), /^390 px: does not fit\n {2}scrolls sideways: div\.tblwrap \(shows 302 of 880 px\)/);
  assert.match(said(r), /under 24 px to tap: button\.mvg__go \(2\)/);
  assert.equal(judge({ width: 1440, docWidth: 1440, elements: [box()] }).ok, true);
  assert.equal(judge({ width: 390, docWidth: 420, elements: [] }).page, true);
});

test('the widths and the phone width agree with kit.css', () => {
  assert.deepEqual(WIDTHS, [390, 768, 1024, 1440]);
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`@media \\(max-width: ${PHONE}px\\) \\{\\s*\\.m-dialog--wide`));
});

test('kit.css: the small-screen parts are there, use only the kit\'s colours, and hide columns by data-fit', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const part = css.slice(css.indexOf('Small screens (Jared, Dec 15)'));
  for (const sel of ['.m-fit {', '.m-rowlink {', '.m-detail {', '.m-detail__back {', '.m-dialog--wide {', '@media (pointer: coarse)']) assert.ok(part.includes(sel), sel);
  assert.match(part, /container: m-fit \/ inline-size/);
  // range syntax, so a fractional width (839.5 px) can't fall between two queries and show both
  assert.match(part, /@container m-fit \(width < 840px\)[\s\S]*\[data-fit="wide"\][^{]*\{ display: none !important/);
  assert.match(part, /@container m-fit \(width < 560px\)[\s\S]*\[data-fit="mid"\] \{ display: none !important/);
  assert.match(part, /\.m-detail \.m-stats \{/, 'only a row page\'s figures reflow; every other .m-stats keeps its --n');
  assert.doesNotMatch(part.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,6}\b/i, 'no colour of its own: only the --m- tokens');
  assert.doesNotMatch(part, /nth-child/, 'columns are hidden by their mark, never by their place');
});

test('the people list fits: narrow app columns, and where its box is too narrow, name, last in and on, each name opening its page', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.match(js, /class="m-set__scroll m-people__fit"><table class="m-grid m-people">/);
  assert.match(js, /replace\('@', '@<wbr>'\)/, 'an email wraps after its @, not mid-word');
  assert.match(css, /\.m-people \.cell \{ flex-direction: column;/, 'each app\'s switch sits under its role');
  assert.match(css, /\.m-people__fit \{ container: m-people \/ inline-size; \}/);
  assert.match(css, /@container m-people \(width < 920px\) \{[\s\S]*?\.m-people \.m-people__more \{ display: none !important; \}/);
  assert.match(js, /data-open-person=/, 'a name opens the person page');
  assert.match(js, /class="m-detail m-people__page"/);
  assert.match(css, /@media \(pointer: coarse\) \{[\s\S]*\.m-switch, \.m-switch\.m-switch--sm \{ width: 44px; height: 24px; \}/, 'switches are 24 px tall on a touch screen');
});

test('an app Settings table drops columns as it narrows: the app marks them, or the kit picks', async () => {
  const { columnFit } = await import('../src/fit.js');
  const reps = [{ key: 'name', width: '1.2fr', format: 'strong' }, { key: '_email', width: '1.6fr' }, { key: '_market', width: '0.5fr' }, { key: 'territory', width: '1.1fr' },
    { key: '_boss', width: '1fr' }, { key: '_apps', width: '0.8fr' }, { key: 'active', width: '0.5fr', format: 'yesno' }];
  // Jared's Reps: Name (the link) and Active stay, Market is mid, the rest wide
  assert.deepEqual(columnFit(reps), { fit: [null, 'wide', 'mid', 'wide', 'wide', 'wide', null], name: 0, on: true });
  // four columns or fewer never drop (they stack under 720 px)
  assert.equal(columnFit(reps.slice(0, 4)).on, false);
  // a gathered table: the App column stays, the row's name is its first strong or person column
  const merged = [{ key: '_app', width: '0.55fr' }, { key: '_severity', width: '0.6fr' }, { key: 'title', format: 'strong', width: '1.6fr' }, { key: 'source', width: '0.8fr' }, { key: 'detail', width: '2fr' }];
  assert.deepEqual(columnFit(merged), { fit: [null, 'mid', null, 'wide', null], name: 2, on: true });
  // once the app marks any column, its word goes: unmarked columns always show, and the name never drops
  const marked = [{ key: 'a', fit: 'wide' }, { key: 'b' }, { key: 'c', fit: 'mid' }, { key: 'd' }, { key: 'e' }];
  assert.deepEqual(columnFit(marked), { fit: [null, null, 'mid', null, null], name: 0, on: true });
  assert.deepEqual(columnFit([{ key: 'a' }, { key: 'b', fit: 'wide' }]).fit, [null, 'wide']);
});

test('app-settings.js: a narrowed table marks its cells, each name opens the row page, and the page edits through the row\'s own dialog', () => {
  const js = readFileSync(new URL('../public/app-settings.js', import.meta.url), 'utf8');
  assert.match(js, /import \{ columnFit \} from '\.\/src\/fit\.js'/);
  assert.match(js, /class="m-set__scroll\$\{columnFit\(t\.columns\)\.on \? ' m-fit' : ''\}"/);
  assert.match(js, /<th\$\{F\.fit\[n\] \? ` data-fit="\$\{F\.fit\[n\]\}"` : ''\}/, 'header cells carry data-fit');
  assert.match(js, /<td data-label="\$\{esc\(c\.label\)\}"\$\{fitAt\(n\)\}>/, 'row cells carry data-fit and data-label');
  assert.match(js, /class="m-rowlink m-only-narrow" data-open-row=/);
  assert.match(js, /class="m-detail m-app__page"/);
  assert.match(js, /\[data-row-edit\]'\)\) \{ this\.dialog\(/, 'Edit on the page opens the same dialog as the row');
  assert.match(js, /e\.key === 'Escape' && this\.isConnected && this\.paged/, 'Escape goes back');
});

test('the shared parts mark their columns, so every app\'s Outbox, Viewer stats and Data health fit the same way', async () => {
  const { columnFit } = await import('../src/fit.js');
  const { HEALTH_BLOCKS, OUTBOX_BLOCK, VIEWERS_BLOCK } = await import('../src/parts.js');
  for (const b of [...HEALTH_BLOCKS, OUTBOX_BLOCK, VIEWERS_BLOCK]) {
    const f = columnFit([{ key: '_app' }, ...b.columns]);
    assert.ok(f.on, b.key);
    assert.ok(f.fit.filter((x) => !x).length <= 4, `${b.key}: at most four columns on a phone`);
  }
});

test('Settings > Email: Email and On stay, App is mid, When and Goes to wide; each email opens its page; Activity labels every cell', () => {
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.match(js, /const MAIL_FIT = \{ app: 'mid', when: 'wide', to: 'wide' \};/);
  assert.match(js, /<td data-label="App" data-fit="mid">/);
  assert.match(js, /<td data-label="When" data-fit="wide">\$\{when\}<\/td><td data-label="Goes to" data-fit="wide">/);
  assert.match(js, /class="m-set__scroll m-fit" data-mailbox/);
  assert.match(js, /class="m-rowlink m-only-narrow" data-open-mail/);
  assert.match(js, /class="m-detail m-mail__page" data-app=/, 'the page carries the row\'s keys, so its controls save as the row\'s do');
  for (const l of ['When', 'Who', 'App', 'What']) assert.match(js, new RegExp(`<td[^>]*data-label="${l}"`), l);
});

test('the Settings menu is one row up to 1200 px (a laptop table keeps its columns), and the header buttons are 24 px to tap (44 on touch) without a bigger icon', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  const menu = readFileSync(new URL('../public/colmenu.js', import.meta.url), 'utf8');
  assert.match(js, /class="m-side__now" data-side-toggle/);
  assert.match(css, /@media \(max-width: 1200px\) \{[\s\S]*?\.m-side:not\(\.is-open\) > :not\(\.m-side__now\) \{ display: none; \}/);
  assert.match(css, /\.m-side\.is-open \{ max-height: 70vh;[^}]*overflow-y: auto;/);
  assert.match(menu, /\.m-colbtn \{[^}]*width: 24px; height: 24px; padding: 3px; margin: -3px; background-clip: content-box;/, 'the 18 px icon sits in a 24 px button');
  assert.match(menu, /@media \(pointer: coarse\) \{ \.m-colbtn \{ width: 44px; height: 44px;/);
  assert.match(menu, /\.m-colbtn:hover[^{]*\{[^}]*background-color:/, 'the hover square stays the icon\'s size');
  assert.match(css, /\.m-grid \.sortbtn \{[^}]*min-width: 24px; padding: 7px 0; margin: -7px 0; \}/);
  assert.match(css, /@media \(pointer: coarse\) \{[\s\S]*\.m-grid \.sortbtn \{ padding: 17px 0; margin: -17px 0; \}/);
});

test('the Settings menu lists umbrella\'s own pages only where umbrella allows them (none set: all, as before)', () => {
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.match(js, /set allowed\(v\) \{ this\._allowed = Array\.isArray\(v\) \? v\.map\(String\) : null;/);
  assert.match(js, /const umbOwn = GATHERED\.filter\(\(k\) => !this\.shared\.includes\(k\) && \(!this\._allowed \|\| this\._allowed\.includes\(k\)\)\);/);
  assert.doesNotMatch(js, /\.\.\.GATHERED\.filter/, 'both lists come from the one allowed set');
});

test('Enter on a row\'s name opens its page, not the row (review, Dec 15); an open tip eats Escape', () => {
  const app = readFileSync(new URL('../public/app-settings.js', import.meta.url), 'utf8');
  const info = readFileSync(new URL('../public/info.js', import.meta.url), 'utf8');
  assert.match(app, /if \(e\.key !== 'Enter'\) return;\s*\/\/[^\n]*\n\s*if \(e\.target\.closest\?\.\('button, a, input/);
  assert.match(info, /e\.key === 'Escape' && on\) \{[^}]*hide\(\); e\.preventDefault\(\);/);
});
