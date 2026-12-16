import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchValues } from '../public/colmenu.js';

const values = [{ v: 'Blue Dream 1g', n: 4 }, { v: 'Blue Dream 3.5g', n: 2 }, { v: 'Dream Catcher', n: 1 }, { v: '', n: 3 }, { v: 'Sour Diesel', n: 5 }];
const said = (t) => matchValues(values, t).map((x) => x.v);

test('colmenu search: nothing typed lists everything', () => {
  assert.equal(matchValues(values, ''), values);
  assert.equal(matchValues(values, '   '), values);
  assert.equal(matchValues(values, undefined), values);
});
test('colmenu search: one word is a part of the value, any case', () => {
  assert.deepEqual(said('DREAM'), ['Blue Dream 1g', 'Blue Dream 3.5g', 'Dream Catcher']);
});
test('colmenu search: several words match in any order, not only as one phrase', () => {
  assert.deepEqual(said('blue dream'), ['Blue Dream 1g', 'Blue Dream 3.5g']);
  assert.deepEqual(said('dream blue'), ['Blue Dream 1g', 'Blue Dream 3.5g']);
  assert.deepEqual(said('1g blue'), ['Blue Dream 1g']);
  assert.deepEqual(said('  blue   3.5g '), ['Blue Dream 3.5g']);
  assert.deepEqual(said('blue diesel'), []);
});
test('colmenu search: a blank value is found as (blanks)', () => {
  assert.deepEqual(said('blanks'), ['']);
});
