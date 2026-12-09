import { test } from 'node:test';
import assert from 'node:assert/strict';
import { morningEmail, groupCards, cleanCard, daySaid } from '../src/morning.js';

const c = (app, to, extra = {}) => cleanCard({ id: `${app}-${to}`, to, key: `${app}.x`, html: `<p>${app}</p>`, subject: `${app} subject`, preheader: `${app} pre`, label: 'L', ...extra }, app);

test('the morning email: cards in the apps’ order under the top line; one card keeps its own subject', () => {
  const m = morningEmail({ day: '2026-12-07', cards: [c('core', 'a@m.org', { weekly: true }), c('spiff', 'a@m.org')], base: 'https://u', settingsUrl: 'https://u/settings/email' });
  assert.equal(m.subject, 'Your morning · spiff, core');
  assert.ok(m.html.indexOf('strip-spiff.gif') < m.html.indexOf('strip-core.gif'));
  assert.match(m.html, /Monday, Dec 7/);
  assert.match(m.html, /https:\/\/u\/kit\/v1\/email\/umbrella-lockup\.png/);
  assert.match(m.html, /WEEKLY|Weekly/);
  assert.equal(morningEmail({ day: '2026-12-07', cards: [c('spiff', 'a@m.org')], base: 'https://u', settingsUrl: 'x' }).subject, 'spiff subject');
  const red = morningEmail({ day: '2026-12-07', cards: [c('spiff', 'j@m.org')], base: 'https://u', settingsUrl: 'x', forWhom: { name: 'Alyssa Hall', email: 'alyssa@m.org' } });
  assert.equal(red.subject, '[For Alyssa Hall <alyssa@m.org>] spiff subject');
  assert.equal(daySaid('2026-12-09'), 'Wednesday, Dec 9');
});

test('cards group by where they go and whom they’re for; a broken card is dropped', () => {
  const g = groupCards([c('spiff', 'a@m.org'), c('core', 'A@m.org'), c('spiff', 'j@m.org', { for: { name: 'B', email: 'b@m.org' } }), c('spiff', 'j@m.org', { for: { name: 'C', email: 'c@m.org' } })]);
  assert.deepEqual(g.map((x) => [x.to, x.for?.email ?? null, x.cards.length]), [['a@m.org', null, 2], ['j@m.org', 'b@m.org', 1], ['j@m.org', 'c@m.org', 1]]);
  assert.equal(cleanCard({ id: 1, to: 'a@m.org' }, 'spiff'), null, 'no body');
  assert.equal(c('spiff', 'j@m.org', { for: { name: 'B', email: 'B@m.org' } }).person, 'b@m.org');
  assert.equal(c('core', 'x@m.org', { strip: 'core"><script>' }).strip, 'corescript');
});
