import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r/g, '');

test('every bar is the kit\'s (Jared, Dec 22): thin and with no arrow buttons, the page\'s own included, and a list\'s own look comes after it', () => {
  const css = read('kit.css'), page = css.search(/^ {2}::-webkit-scrollbar \{/m), list = css.search(/^ {2}\.m-scroll::-webkit-scrollbar,/m);
  assert.ok(page > 0 && list > page, 'the rule for every bar comes before the lists\'');
  assert.match(css, /^ {2}::-webkit-scrollbar-button \{ display: none;/m);
  assert.match(read('tokens.css'), /^::-webkit-scrollbar-button \{ display: none;/m);
});
test('Chrome keeps the kit\'s bar: scrollbar-width and scrollbar-color only where ::-webkit-scrollbar is not known, or to hide one', () => {
  for (const f of ['kit.css', 'tokens.css', 'header.js', 'colmenu.js']) {
    const out = read(f).replace(/@supports not selector\(::-webkit-scrollbar\) \{[^{}]*\{[^{}]*\}\s*\}/g, '');
    assert.doesNotMatch(out, /scrollbar-color|scrollbar-width: (?!none)/, f);
  }
});
test('the search results, in the header\'s shadow root, have the bar too; a column menu\'s list shows its own on hover', () => {
  assert.match(read('header.js'), /\.box \.res::-webkit-scrollbar-button \{ display: none;/);
  assert.match(read('colmenu.js'), /class="m-colmenu__list m-scrollbar"/);
});
test('a full-width row in the header keeps its padding inside its width: button { all: unset } undoes box-sizing, and the open account menu made the page scroll sideways (Dec 22)', () => {
  const rows = read('header.js').split('\n').filter((l) => /^\.[^{]*\{/.test(l) && /[ ;{]width: 100%/.test(l) && /padding: (?!0;)/.test(l));
  assert.ok(rows.some((l) => l.startsWith('.menu .row {')), 'the menu\'s rows are looked at');
  for (const l of rows) assert.match(l, /box-sizing: border-box/, l.slice(0, 40));
});
