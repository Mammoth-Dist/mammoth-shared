import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money, count, percent, change, day, time, ago, range, tabTitle, NONE, MINUS } from '../src/format.js';

test('money: short in summaries, exact in tables, a true minus, a dot for nothing', () => {
  assert.equal(money(41206, { short: true }), '$41.2K');
  assert.equal(money(1284330, { short: true }), '$1.3M');
  assert.equal(money(41206), '$41,206');
  assert.equal(money(-3200), `${MINUS}$3,200`);
  assert.equal(money(null), NONE);
  assert.equal(money(112, { short: true }), '$112');
});
test('counts, percents and changes', () => {
  assert.equal(count(1284), '1,284');
  assert.equal(count(1284, { short: true }), '1.3K');
  assert.equal(percent(0.687), '69%');
  assert.equal(percent(0.004), '0.4%');
  assert.equal(change(6), '+6');
  assert.equal(change(-3), `${MINUS}3`);
  assert.equal(change(0), '0');
});
test('dates and times in the reader’s zone', () => {
  const now = new Date('2026-12-03T22:00:00Z');
  const d = new Date('2026-12-03T13:12:00Z');
  assert.equal(day(d, { now }), 'Dec 3');
  assert.equal(day(d, { now, weekday: true }), 'Thu, Dec 3');
  assert.equal(day(new Date('2025-12-03T20:00:00Z'), { now }), 'Dec 3, 2025');
  assert.equal(time(d), '5:12 AM');
  assert.equal(time(d, { zone: true }), '5:12 AM PT');
  assert.equal(time(d, { tz: 'America/New_York', zone: true }), '8:12 AM ET');
  assert.equal(ago(new Date('2026-12-03T21:48:00Z'), { now }), '12 min ago');
  assert.equal(ago(new Date('2026-12-02T20:00:00Z'), { now }), 'yesterday');
  assert.equal(range(new Date('2026-12-01T20:00:00Z'), new Date('2026-12-15T20:00:00Z'), { now }), 'Dec 1–15');
});
test('the tab title: app first, a dot, the page, a count when something waits', () => {
  assert.equal(tabTitle('core', 'your stores'), 'core. · your stores');
  assert.equal(tabTitle('core', 'your stores', 3), '(3) core. · your stores');
});
