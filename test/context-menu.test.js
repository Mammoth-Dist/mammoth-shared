import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LONG_PRESS, MOVE_SLOP, marksOf, resolveTarget, hasAddress, menuItems, menuHead, menuKey, typeahead, opensMenu, placeMenu, moved } from '../src/context-menu.js';

const btn = (o = {}) => ({ app: 'core', kind: 'store', id: 'C1', label: 'Green Leaf', pin: null, hidden: false, ...o });

test('marksOf: the three words an element carries about itself, cut to the link grabber\'s caps', () => {
  const m = marksOf((a) => ({ 'data-rec': ' store:C010447 ', 'data-open': 'so:SO123', 'data-pin': 'goal-card' })[a]);
  assert.deepEqual(m, { rec: 'store:C010447', open: 'so:SO123', pin: 'goal-card' });
  assert.deepEqual(marksOf(() => null), { rec: '', open: '', pin: '' });
  assert.equal(marksOf(() => 'x'.repeat(500)).pin.length, 120);
});

test('resolveTarget: the first record up the chain is the spot; a card is the spot when the row is not', () => {
  const row = { el: 'row', rec: 'store:C1', comment: btn() }, card = { el: 'card', pin: 'goal-card', comment: btn({ kind: 'rep', id: 'drew' }) };
  const cell = { el: 'cell' }, body = { el: 'body' };
  assert.equal(resolveTarget([cell, row, card, body]).el, 'row');
  const t = resolveTarget([cell, row, card]);
  assert.deepEqual({ rec: t.rec, open: t.open, pin: t.pin }, { rec: 'store:C1', open: '', pin: '' });
  assert.equal(t.comment.label, 'Green Leaf');
  assert.equal(resolveTarget([cell, { el: 'tr' }, card]).el, 'card', 'a row with nothing to say is passed over');
  assert.equal(resolveTarget([cell, body]), null);
  assert.equal(resolveTarget([]), null);
  assert.equal(resolveTarget(undefined), null);
  // a comment button alone is a spot (no address), and a comment's pin is the spot to light
  const own = resolveTarget([{ el: 'b', comment: btn({ pin: 'line-4' }) }]);
  assert.equal(own.rec, '');
  assert.equal(own.pin, 'line-4');
  assert.equal(hasAddress(own), true);
  assert.equal(hasAddress(resolveTarget([{ el: 'b', comment: btn() }])), false);
});

test('resolveTarget: the browser\'s own menu stays on a text field, in a marked place, and on a link inside the record', () => {
  const row = { el: 'row', rec: 'store:C1' };
  assert.equal(resolveTarget([{ el: 'input', field: true }, row]), null, 'a text field has its own menu');
  assert.equal(resolveTarget([{ el: 'span' }, { el: 'x', native: true }, row]), null, 'data-native-menu');
  assert.equal(resolveTarget([{ el: 'a', link: true }, { el: 'td' }, row]), null, 'a link inside the record keeps its own menu (Open in new tab, Copy link address)');
  // the record itself being a link is the app's own mark: its menu is ours
  assert.equal(resolveTarget([{ el: 'a', link: true, rec: 'store:C1' }]).rec, 'store:C1');
  // a link above the record does not matter
  assert.equal(resolveTarget([{ el: 'td' }, row, { el: 'a', link: true }]).el, 'row');
});

test('menuItems: Copy link and Open in new tab where there is an address, Add a comment only where the person can write', () => {
  const t = resolveTarget([{ el: 'row', rec: 'store:C1', comment: btn() }]);
  assert.deepEqual(menuItems(t, { comments: true }).map((i) => i.key), ['copy', 'comment', 'open']);
  assert.deepEqual(menuItems(t, { comments: false }).map((i) => i.key), ['copy', 'open'], 'the page has no comments, or it is View as: read only');
  assert.deepEqual(menuItems(t, {}).map((i) => i.label), ['Copy link', 'Open in new tab']);
  const hidden = resolveTarget([{ el: 'row', rec: 'store:C1', comment: btn({ hidden: true }) }]);
  assert.deepEqual(menuItems(hidden, { comments: true }).map((i) => i.key), ['copy', 'open'], 'umbrella has not said this person may see the record');
  const onlyComment = resolveTarget([{ el: 'b', comment: btn() }]);
  assert.deepEqual(menuItems(onlyComment, { comments: true }).map((i) => i.key), ['comment']);
  assert.deepEqual(menuItems(onlyComment, { comments: false }), [], 'nothing to offer: the browser\'s menu stays');
  assert.deepEqual(menuItems(null, { comments: true }), []);
  assert.deepEqual(menuItems(resolveTarget([{ el: 'c', pin: 'goal-card' }]), { comments: true }).map((i) => i.key), ['copy', 'open']);
  assert.ok(menuItems(t, { comments: true }).every((i) => ['link', 'comment', 'external'].includes(i.icon)));
  assert.equal(menuHead(t), 'Green Leaf');
  assert.equal(menuHead(resolveTarget([{ el: 'c', pin: 'x' }])), '');
});

test('menu keys: arrows move round the list, Home and End jump, Enter and Space pick, Escape and Tab close, other keys are the page\'s', () => {
  const k = (i, key, n = 3) => menuKey({ i, n }, key);
  assert.deepEqual(k(0, 'ArrowDown'), { i: 1, act: null, handled: true });
  assert.equal(k(2, 'ArrowDown').i, 0, 'down from the last wraps to the first');
  assert.equal(k(0, 'ArrowUp').i, 2, 'up from the first wraps to the last');
  assert.equal(k(1, 'Home').i, 0);
  assert.equal(k(0, 'End').i, 2);
  assert.deepEqual(k(1, 'Enter'), { i: 1, act: 'pick', handled: true });
  assert.deepEqual(k(2, ' '), { i: 2, act: 'pick', handled: true });
  assert.equal(k(1, 'Escape').act, 'close');
  assert.equal(k(1, 'Tab').act, 'close');
  assert.deepEqual(k(1, 'a'), { i: 1, act: null, handled: false });
  assert.equal(k(1, 'PageDown').handled, false);
  // no items: only closing is handled
  assert.equal(menuKey({ i: 0, n: 0 }, 'ArrowDown').handled, false);
  assert.equal(menuKey({ i: 0, n: 0 }, 'Escape').act, 'close');
  // a menu opened with no state given is the first item of none
  assert.equal(menuKey(undefined, 'Escape').act, 'close');
});

test('typeahead: a letter goes to the next item that starts with it, round the list', () => {
  const labels = ['Copy link', 'Add a comment', 'Open in new tab'];
  assert.equal(typeahead(labels, 0, 'o'), 2);
  assert.equal(typeahead(labels, 2, 'c'), 0);
  assert.equal(typeahead(labels, 0, 'A'), 1);
  assert.equal(typeahead(labels, 1, 'z'), 1, 'no match stays');
  assert.equal(typeahead(labels, 1, ' '), 1);
  assert.equal(typeahead(labels, 1, 'Enter'), 1);
  assert.equal(typeahead(['Copy link', 'Copy text'], 0, 'c'), 1, 'from after the current one');
});

test('opening from the keyboard: the context-menu key, or Shift+F10 alone', () => {
  assert.equal(opensMenu({ key: 'ContextMenu' }), true);
  assert.equal(opensMenu({ key: 'F10', shiftKey: true }), true);
  assert.equal(opensMenu({ key: 'F10', shiftKey: false }), false);
  assert.equal(opensMenu({ key: 'F10', shiftKey: true, ctrlKey: true }), false);
  assert.equal(opensMenu({ key: 'Enter' }), false);
});

test('placement: down and right of the point, up and left where that does not fit, always inside the screen', () => {
  const size = { width: 220, height: 130 }, phone = { width: 390, height: 844 }, desk = { width: 1440, height: 900 };
  assert.deepEqual(placeMenu({ x: 100, y: 100, ...size, view: desk }), { left: 100, top: 100 });
  // too near the right and the bottom: it opens up and to the left of the point
  assert.deepEqual(placeMenu({ x: 1400, y: 880, ...size, view: desk }), { left: 1180, top: 750 });
  const inside = (p, v) => p.left >= 0 && p.top >= 0 && p.left + size.width <= v.width && p.top + size.height <= v.height;
  for (const v of [phone, desk, { width: 240, height: 140 }]) {
    for (const x of [0, 5, 195, 389, 1439]) for (const y of [0, 5, 400, 839, 899]) {
      const p = placeMenu({ x: Math.min(x, v.width), y: Math.min(y, v.height), ...size, view: v });
      assert.ok(inside(p, v) || v.width < size.width + 12 || v.height < size.height + 12, `${x},${y} in ${v.width}x${v.height}: ${JSON.stringify(p)}`);
    }
  }
  // a screen too small for it: held at the margin, never negative
  assert.deepEqual(placeMenu({ x: 50, y: 50, width: 400, height: 300, view: { width: 300, height: 200 } }), { left: 6, top: 6 });
});

test('long press: half a second, and a finger that drifts is a scroll', () => {
  assert.equal(LONG_PRESS, 500);
  assert.equal(moved({ x: 10, y: 10 }, { x: 10 + MOVE_SLOP, y: 10 }), false);
  assert.equal(moved({ x: 10, y: 10 }, { x: 10 + MOVE_SLOP + 1, y: 10 }), true);
  assert.equal(moved({ x: 10, y: 10 }, { x: 10, y: 25 }), true);
});

test('kit.css: the menu is in the kit\'s own variables, opens with the menu pop, has a touch size; ASCII, CRLF kept', () => {
  const raw = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const css = raw.replace(/\r\n/g, '\n');
  assert.ok(!/[^\x00-\x7f]/.test(raw), 'kit.css must stay ASCII');
  assert.ok(raw.includes('\r\n') && !/[^\r]\n/.test(raw), 'kit.css keeps its CRLF line endings');
  const sec = css.slice(css.indexOf('/* Context menu (Dec 17'));
  for (const c of ['.m-ctx {', '.m-ctx__head', '.m-ctx__item', '.m-ctx__item:focus-visible', '@media (pointer: coarse) { .m-ctx__item { min-height: 44px; } }']) assert.ok(sec.includes(c), c);
  assert.doesNotMatch(sec, /#[0-9a-fA-F]{3,8}\b/, 'no hex colours');
  assert.match(css, /\.m-pop, \.m-tip, \.m-colmenu, \.m-ctx \{ animation: mPop var\(--m-dur-fast\) var\(--m-ease\) backwards; \}/, 'the existing menu motion, nothing new');
  assert.doesNotMatch(sec, /@keyframes|transition/, 'no animation of its own');
});

test('the header loads the menu, and the comments page registers what "Add a comment" needs', () => {
  const header = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
  assert.match(header, /import '\.\/context-menu\.js';/);
  const comments = readFileSync(new URL('../public/comments.js', import.meta.url), 'utf8');
  assert.match(comments, /comments: \{ open: openThreads, readOnly: \(\) => !!viewAs \}/);
  assert.match(comments, /compose: !!o\.compose/);
  const menu = readFileSync(new URL('../public/context-menu.js', import.meta.url), 'utf8');
  for (const w of ['shareLink(', 'shareAddress(', 'comments?.open(', "'contextmenu'", 'opensMenu(', 'LONG_PRESS', 'e.shiftKey', 'data-native-menu']) assert.ok(menu.includes(w), w);
});
