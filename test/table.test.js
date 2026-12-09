import test from 'node:test';
import assert from 'node:assert/strict';
import { sortValue, compareValues, distinctValues, nextSort, arrange, matches } from '../src/table.js';

test('a cell sorts as a number, a day or text; blanks are null', () => {
  assert.equal(sortValue('$1,234'), 1234);
  assert.equal(sortValue('45%'), 45);
  assert.equal(sortValue('−12'), -12);
  assert.equal(sortValue('$3.01M'), 3010000);
  assert.equal(sortValue('49.2k'), 49200);
  assert.equal(sortValue('—'), null);
  assert.equal(sortValue('Heavy Hitters'), 'Heavy Hitters');
  assert.equal(sortValue('$23.4k of $97.0k'), 23400);
  assert.equal(sortValue('12 days'), 12);
  assert.equal(sortValue('−$833 behind'), -833);
  assert.ok(sortValue('Dec 7, 2026') > sortValue('Nov 30, 2026'));
  assert.ok(sortValue('12/7/26, 7:09 PM PT') > sortValue('12/7/26, 8:04 AM PT'));
});
test('blanks go last whichever way, numbers before words', () => {
  const xs = ['b', null, 3, 'a', 10].sort((a, b) => compareValues(a, b, 'asc'));
  assert.deepEqual(xs, [3, 10, 'a', 'b', null]);
  assert.deepEqual(['b', null, 'a'].sort((a, b) => compareValues(a, b, 'desc')), ['b', 'a', null]);
});
test('a header pressed: up, down, back to the table’s own order', () => {
  assert.deepEqual(nextSort(null, 2), { col: 2, dir: 'asc' });
  assert.deepEqual(nextSort({ col: 2, dir: 'asc' }, 2), { col: 2, dir: 'desc' });
  assert.equal(nextSort({ col: 2, dir: 'desc' }, 2), null);
  assert.deepEqual(nextSort({ col: 2, dir: 'desc' }, 0), { col: 0, dir: 'asc' });
});
test('rows are put in order and filtered by what a cell contains', () => {
  const rows = [{ cells: ['Rae', '51'] }, { cells: ['Arjay', '—'] }, { cells: ['Kaye', '9'] }];
  assert.deepEqual(arrange(rows, { sort: { col: 1, dir: 'desc' }, filters: {} }).map((x) => x.i), [0, 2, 1]);
  assert.deepEqual(arrange(rows, { sort: null, filters: { 0: 'a' } }).filter((x) => x.keep).map((x) => x.i), [0, 1, 2]);
  assert.deepEqual(arrange(rows, { sort: null, filters: { 0: 'ay' } }).filter((x) => x.keep).map((x) => x.i), [1, 2]);
  assert.equal(matches('Heavy Hitters', ' hit '), true);
  assert.deepEqual(distinctValues(['b', 'a', 'a', '—', '']), ['a', 'b']);
});

test('a column filter keeps the ticked values, or figures between a min and a max', async () => {
  const { passes, isOn, columnKind, valueCounts } = await import('../src/table.js');
  assert.equal(passes('Heavy Hitters', { keep: ['Heavy Hitters', 'Almora'] }), true);
  assert.equal(passes('Papa & Barkley', { keep: ['Heavy Hitters'] }), false);
  assert.equal(passes('—', { keep: [''] }), true, 'a blank is the empty value');
  assert.equal(passes('$4.5k', { min: 1000, max: 5000 }), true);
  assert.equal(passes('$6.1k', { min: 1000, max: 5000 }), false);
  assert.equal(passes('·', { min: 0 }), false, 'a blank is never in a range');
  assert.equal(passes('anything', null), true);
  assert.equal(passes('1g ULTRA Carts', 'ultra'), true, 'typed text still means contains');
  assert.equal(isOn({ keep: [] }), true, 'nothing ticked hides every row');
  assert.equal(isOn({ min: null, max: null }), false);
  assert.equal(columnKind(['12', '$4.5k', '—', '7%', '3', 'x']), 'number');
  assert.equal(columnKind(['core', 'leads', '3']), 'text');
  assert.deepEqual(valueCounts(['b', 'a', 'a', '—', '10', '9']), [{ v: '9', n: 1 }, { v: '10', n: 1 }, { v: 'a', n: 2 }, { v: 'b', n: 1 }, { v: '', n: 1 }]);
});
test('arrange takes list and range filters', async () => {
  const { arrange } = await import('../src/table.js');
  const rows = [{ cells: ['a', '5'] }, { cells: ['b', '50'] }, { cells: ['a', '500'] }];
  assert.deepEqual(arrange(rows, { filters: { 0: { keep: ['a'] }, 1: { max: 100 } } }).filter((x) => x.keep).map((x) => x.i), [0]);
});
