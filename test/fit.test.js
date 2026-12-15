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
