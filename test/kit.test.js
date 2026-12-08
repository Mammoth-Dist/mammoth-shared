import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark, favicon, APPS } from '../src/marks.js';
import { icon, ICONS } from '../src/icons.js';
import { animation, allCss } from '../src/anim.js';
import * as E from '../src/email.js';

test('every app has a mark, a favicon and both animations', () => {
  for (const a of [...APPS, 'umbrella']) {
    assert.match(mark(a), /^<svg/);
    assert.match(favicon(a), /^data:image\/svg\+xml/);
    assert.doesNotMatch(decodeURIComponent(favicon(a)), /width="48" height="48"/, `${a}: no square behind the favicon`);
    for (const k of ['header', 'still']) { const x = animation(a, k); assert.match(x.svg, /^<svg/); assert.ok(x.css.length > 50); }
  }
  assert.ok(allCss().includes('hdrDark'));
});
test('icons: the set of 26, square ends', () => {
  assert.equal(Object.keys(ICONS).length, 26);
  assert.match(icon('search'), /stroke-linecap="square"/);
  assert.throws(() => icon('nope'));
});
test('an email: cards, centred figures, a list, one footer line, no buttons', () => {
  const html = E.page({ parts: [E.section({ app: 'core', label: 'Your stores', href: 'https://core.woolyai.org', body: E.figures([{ value: '69%', label: 'Core Retail goal', tone: 'ok' }]) + E.list({ title: 'where to start', rows: [{ name: 'Green Leaf, Ventura', value: '4 open', href: 'https://core.woolyai.org/s/1' }] }) })], settingsUrl: 'https://umbrella.woolyai.org/email-settings' });
  assert.match(html, /<a href="https:\/\/umbrella\.woolyai\.org\/email-settings"/);
  assert.doesNotMatch(html, /From Sales Ops/);
  assert.match(html, /align="center"/);
  assert.doesNotMatch(html, /OPEN CORE/i);
  assert.match(E.tag('Missing'), /#5d3b00/);
});
