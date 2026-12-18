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
  assert.deepEqual(WIDTHS, [390, 768, 1024, 1440, 1920]);
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`@media \\(max-width: ${PHONE}px\\) \\{\\s*\\.m-dialog--wide`));
});

test('kit.css: the small-screen parts are there, use only the kit\'s colours, and hide columns by data-fit', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const part = css.slice(css.indexOf('Small screens (Jared, Dec 15)'));
  for (const sel of ['.m-fit {', '.m-rowlink {', '.m-detail {', '.m-detail__back {', '.m-dialog--wide {', '@media (pointer: coarse)']) assert.ok(part.includes(sel), sel);
  assert.match(part, /container: m-fit \/ inline-size/);
  // range syntax, so a fractional width (839.5 px) can't fall between two queries and show both
  assert.match(part, /@container m-fit \(width < 52\.5rem\)[\s\S]*\[data-fit="wide"\][^{]*\{ display: none !important/);
  assert.match(part, /@container m-fit \(width < 35rem\)[\s\S]*\[data-fit="mid"\] \{ display: none !important/);
  assert.match(part, /\.m-detail \.m-stats \{/, 'only a row page\'s figures reflow; every other .m-stats keeps its --n');
  assert.doesNotMatch(part.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,6}\b/i, 'no colour of its own: only the --m- tokens');
  assert.doesNotMatch(part, /nth-child/, 'columns are hidden by their mark, never by their place');
});

test('the people list fits: narrow app columns, and where its box is too narrow, name, last in and on, each name opening its page', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.match(js, /class="m-set__scroll m-people__fit"><table class="m-grid m-people\$\{this\.s\.canEdit \? ' m-people--pages' : ''\}">/, 'Sales Ops get the name as a link at every width');
  assert.match(css, /\.m-people--pages \.m-people__open \{ display: block;/);
  assert.match(js, /replace\('@', '@<wbr>'\)/, 'an email wraps after its @, not mid-word');
  assert.match(css, /\.m-people \.cell \{ flex-direction: column;/, 'each app\'s switch sits under its role');
  assert.match(css, /\.m-people__fit \{ container: m-people \/ inline-size; \}/);
  assert.match(css, /@container m-people \(width < 57\.5rem\) \{[\s\S]*?\.m-people \.m-people__more \{ display: none !important; \}/);
  assert.match(js, /data-open-person=/, 'a name opens the person page');
  assert.match(js, /class="m-detail m-people__page"/);
  assert.match(css, /@media \(pointer: coarse\) \{[\s\S]*\.m-switch, \.m-switch\.m-switch--sm \{ width: 44px; height: 24px; \}/, 'switches are 24 px tall on a touch screen');
});

test('an app Settings table drops columns as it narrows: the app marks them, or the kit picks', async () => {
  const { columnFit } = await import('../src/fit.js');
  const reps = [{ key: 'name', width: '1.2fr', format: 'strong' }, { key: '_email', width: '1.6fr' }, { key: '_market', width: '0.5fr' }, { key: 'territory', width: '1.1fr' },
    { key: '_boss', width: '1fr' }, { key: '_apps', width: '0.8fr' }, { key: 'active', width: '0.5fr', format: 'yesno' }];
  // Jared's Reps: Name (the link) and Active stay, Market is mid, the rest wide
  // (seven columns: the later half of the wide ones wait for 1100 px, the table's row link showing until then)
  assert.deepEqual(columnFit(reps), { fit: [null, 'wide', 'mid', 'wide', 'xwide', 'xwide', null], name: 0, on: true, x: true });
  // four columns or fewer never drop (they stack under 720 px)
  assert.equal(columnFit(reps.slice(0, 4)).on, false);
  // a gathered table: the App column stays, the row's name is its first strong or person column
  const merged = [{ key: '_app', width: '0.55fr' }, { key: '_severity', width: '0.6fr' }, { key: 'title', format: 'strong', width: '1.6fr' }, { key: 'source', width: '0.8fr' }, { key: 'detail', width: '2fr' }];
  assert.deepEqual(columnFit(merged), { fit: [null, 'mid', null, 'wide', null], name: 2, on: true, x: false });
  // once the app marks any column, its word goes: unmarked columns always show, and the name never drops
  const marked = [{ key: 'a', fit: 'wide' }, { key: 'b' }, { key: 'c', fit: 'mid' }, { key: 'd' }, { key: 'e' }];
  assert.deepEqual(columnFit(marked), { fit: [null, null, 'mid', null, null], name: 0, on: true, x: false });
  assert.deepEqual(columnFit([{ key: 'a' }, { key: 'b', fit: 'wide' }]).fit, [null, 'wide']);
});

test('app-settings.js: a narrowed table marks its cells, each name opens the row page, and the page edits through the row\'s own dialog', () => {
  const js = readFileSync(new URL('../public/app-settings.js', import.meta.url), 'utf8');
  assert.match(js, /import \{ columnFit \} from '\.\/src\/fit\.js'/);
  assert.match(js, /class="m-set__scroll\$\{fitClass\(t\.columns\)\}"/);
  assert.match(js, /F\.on \? \(F\.x \? ' m-fit m-fit--x' : ' m-fit'\) : ''/);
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

test('Brands is one of umbrella\'s own Settings pages: in the menu after Rep mapping, gathered like Reps (Dec 17)', () => {
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.match(js, /export const SHARED = Object\.freeze\(\{[^}]*repmap: 'Rep mapping', brands: 'Brands', outbox: 'Outbox'/);
  assert.match(js, /export const GATHERED = Object\.freeze\(\['reps', 'repmap', 'brands', 'outbox', 'viewers', 'health'\]\);/);
});

test('Enter on a row\'s name opens its page, not the row (review, Dec 15); an open tip eats Escape', () => {
  const app = readFileSync(new URL('../public/app-settings.js', import.meta.url), 'utf8');
  const info = readFileSync(new URL('../public/info.js', import.meta.url), 'utf8');
  assert.match(app, /if \(e\.key !== 'Enter'\) return;\s*\/\/[^\n]*\n\s*if \(e\.target\.closest\?\.\('button, a, input/);
  assert.match(info, /e\.key === 'Escape' && on\) \{[^}]*hide\(\); e\.preventDefault\(\);/);
});

test('no sideways scroll in Settings (Jared, Dec 16): no Settings box scrolls, wide columns wait for their width, long cells wrap', async () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const { columnFit, FIT_AT } = await import('../src/fit.js');
  for (const sel of ['.m-set__scroll', '.m-vd__scroll']) assert.doesNotMatch(css, new RegExp(`${sel.replace('.', '\\.')} \\{[^}]*overflow-x: (auto|scroll)`), `${sel} must not scroll sideways`);
  // the three tiers, in kit.css and in src/fit.js, say the same widths
  assert.deepEqual(FIT_AT, { mid: 560, wide: 840, xwide: 1100 });
  assert.match(css, /@container m-fit \(width < 68\.75rem\) \{ \.m-fit \[data-fit="xwide"\], \.m-fit--x \.m-only-wide \{ display: none !important; \} \}/);
  assert.match(css, /@container m-fit \(width >= 68\.75rem\) \{ \.m-fit--x \.m-only-narrow \{ display: none !important; \} \}/);
  assert.match(css, /\.m-set__scroll \.m-grid td \{ overflow-wrap: anywhere; \}/, 'a long email or code wraps in a cell');
  // the Reps table of Jared's screenshot, nine columns as umbrella gives them: Name, Market, Territory and Active are what stays
  const reps = [['name', 'strong'], ['_email'], ['_market'], ['territory'], ['_boss'], ['_director'], ['_mso'], ['_apps'], ['active', 'yesno']].map(([key, format]) => ({ key, format }));
  const f = columnFit(reps);
  assert.equal(f.on && f.x, true);
  assert.deepEqual(f.fit.map((x) => x || 'always').filter((x, i) => ['_director', '_mso', '_apps'].includes(reps[i].key) === (x === 'xwide')).length, 9, 'Sales director, MSO owner and Used in are the ones that wait for 1100 px');
  // a table at Settings' own width (about 1020 px) shows no xwide column
  const shown = f.fit.filter((x) => !x || FIT_AT[x] <= 1020);
  assert.ok(shown.length <= 6, `${shown.length} columns at 1020 px`);
  // every Settings table of the kit is boxed by a wrapper that drops columns, or has four columns or fewer
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../public/app-settings.js', import.meta.url), 'utf8');
  for (const m of js.matchAll(/class="m-set__scroll([^"]*)"/g)) assert.ok(/m-fit|m-people__fit/.test(m[1]) || /changes/.test(js), m[0]);
  assert.match(app, /const fitClass = /);
  assert.match(css, /\.m-people select\.role \{[^}]*width: 100%; max-width: 9\.5em; min-width: 0;/, 'a role box shrinks before People would scroll');
});
