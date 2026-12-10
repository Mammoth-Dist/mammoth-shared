// Search from the header (src/search.js): what umbrella answers, grouped by kind as the header draws it; the arrow keys;
// the recent searches; and the header's own wiring (public/header.js), read as text since it needs a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, KIND_LABEL, MIN_CHARS, DEBOUNCE_MS, asks, groupsFrom, moved, remembered } from '../src/search.js';

test('the kinds, each with its label', () => {
  assert.deepEqual(KINDS, ['order', 'customer', 'product', 'line', 'setting', 'page', 'person', 'license', 'address']);
  for (const k of KINDS) assert.match(KIND_LABEL[k], /^[A-Z][a-z]+$/);
  assert.equal(KIND_LABEL.setting, 'Settings');
  assert.equal(MIN_CHARS, 2);
  assert.equal(DEBOUNCE_MS, 200);
});

test('nothing is asked under two characters', () => {
  assert.equal(asks(''), false);
  assert.equal(asks(' o '), false);
  assert.equal(asks('oa'), true);
});

test('results are grouped by kind in umbrella’s order, each group where its best result falls', () => {
  const g = groupsFrom({ results: [
    { kind: 'customer', app: 'core', title: 'Oak Street', sub: 'C10234 · Oakland', figure: 'C10234', href: 'https://core.woolyai.org/?store=1' },
    { kind: 'order', app: 'core', title: 'SO1001', figure: '$1,240', href: 'https://core.woolyai.org/?so=SO1001' },
    { kind: 'customer', app: 'leads', title: 'Oak Leaf', href: 'https://leads.woolyai.org/lead/9' },
    { kind: 'nonsense', app: 'core', title: 'x', href: '/' },
    { kind: 'person', app: 'umbrella', title: '  ', href: '/' },
  ] });
  assert.deepEqual(g.map((x) => [x.kind, x.label, x.rows.length]), [['customer', 'Customers', 2], ['order', 'Orders', 1]]);
  assert.deepEqual(g[0].rows[1], { kind: 'customer', app: 'leads', title: 'Oak Leaf', sub: '', figure: '', href: 'https://leads.woolyai.org/lead/9' });
  assert.equal(g[1].rows[0].figure, '$1,240');
});

test('an answer from the umbrella before this one is still drawn', () => {
  const g = groupsFrom({ groups: [{ kind: 'Apps', rows: [{ app: 'core', name: 'core.', sub: 'Open core.', href: 'https://core.woolyai.org' }] }] });
  assert.deepEqual(g, [{ kind: 'Apps', label: 'Apps', rows: [{ kind: 'Apps', app: 'core', title: 'core.', sub: 'Open core.', figure: '', href: 'https://core.woolyai.org' }] }]);
  assert.deepEqual(groupsFrom(null), []);
});

test('the arrow keys: down from none to the first, up from none to the last, round at either end', () => {
  assert.equal(moved(-1, 1, 3), 0);
  assert.equal(moved(-1, -1, 3), 2);
  assert.equal(moved(2, 1, 3), 0);
  assert.equal(moved(0, -1, 3), 2);
  assert.equal(moved(1, 1, 3), 2);
  assert.equal(moved(-1, 1, 0), -1);
});

test('recent searches: newest first, once each, five at most', () => {
  assert.deepEqual(remembered(['oak', 'so1'], 'Oak'), ['Oak', 'so1']);
  assert.deepEqual(remembered(['a1', 'b2', 'c3', 'd4', 'e5'], 'f6'), ['f6', 'a1', 'b2', 'c3', 'd4']);
  assert.deepEqual(remembered(['oak'], 'o'), ['oak']);
  assert.deepEqual(remembered('nonsense', 'oak'), ['oak']);
});

test('the header asks umbrella’s /api/search as they type, and moves with the keys', () => {
  const h = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
  assert.match(h, /from '\.\/src\/search\.js'/);
  assert.match(h, /\/api\/search\?q=/);
  assert.match(h, /setTimeout\(\(\) => this\.ask\(q\), DEBOUNCE_MS\)/);
  assert.match(h, /ArrowDown/);
  assert.match(h, /role="listbox"/);
  assert.match(h, /aria-activedescendant/);
  assert.match(h, /class="fig m-figure"/);
  // the figure font only on a number: titles and sub lines are in the sans
  assert.doesNotMatch(h, /<b class="m-figure"/);
});
