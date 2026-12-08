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
