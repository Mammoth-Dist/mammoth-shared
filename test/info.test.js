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
