import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark, favicon, APPS } from '../src/marks.js';
import { icon, ICONS, detailSwitch, DETAIL_LEVELS } from '../src/icons.js';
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
test("umbrella's animations draw the umbrella mark whole, in its own colours (not var(--m-ink): they sit on black)", () => {
  const shapes = mark('umbrella', { dark: true }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  for (const k of ['header', 'still']) {
    const svg = animation('umbrella', k).svg;
    assert.ok(svg.includes(shapes), `${k}: the mark's shapes, as drawn in the logo`);
    assert.doesNotMatch(svg, /var\(--m-ink/);
  }
  // still: the frame is tall enough for the umbrella (the handle ends at y 110.4 at scale 3.1); header: the strip holds the whole scene
  assert.match(animation('umbrella', 'still').svg, /^<svg [^>]*viewBox="0 0 300 112"/);
  assert.match(animation('umbrella', 'header').svg, /^<svg [^>]*viewBox="0 0 300 70"[^>]*><svg data-scene [^>]*viewBox="0 0 300 112"/);
});
test('icons: the set of 29, square ends', () => {
  assert.equal(Object.keys(ICONS).length, 29);
  assert.match(icon('search'), /stroke-linecap="square"/);
  assert.throws(() => icon('nope'));
});
test('an email: cards, centred figures, a list, one footer line', () => {
  const html = E.page({ parts: [E.section({ app: 'core', label: 'Your stores', href: 'https://core.woolyai.org', body: E.figures([{ value: '69%', label: 'Core Retail goal', tone: 'ok' }]) + E.list({ title: 'where to start', rows: [{ name: 'Green Leaf, Ventura', value: '4 open', href: 'https://core.woolyai.org/s/1' }] }) })], settingsUrl: 'https://umbrella.woolyai.org/email-settings' });
  assert.match(html, /<a href="https:\/\/umbrella\.woolyai\.org\/email-settings"/);
  assert.doesNotMatch(html, /From Sales Ops/);
  assert.match(html, /align="center"/);
  assert.match(E.tag('Missing'), /#5d3b00/);
});
test('one email from any app: the umbrella banner, then the app\'s banner and card, then the footer line', () => {
  const html = E.appEmail({ app: 'core', kind: 'Invitation', label: 'You\'re invited', href: 'https://core.woolyai.org', html: E.heading('welcome to core.') + E.para('Hi') + E.linkLine('https://core.woolyai.org', 'Open core'),
    base: 'https://umbrella.woolyai.org', settingsUrl: 'https://umbrella.woolyai.org/settings/email' });
  const banner = html.indexOf('umbrella-lockup.png'), strip = html.indexOf('strip-core.gif');
  assert.ok(banner > 0 && strip > banner, 'the umbrella banner comes first, the app\'s banner under it');
  assert.match(html, />INVITATION<|Invitation/);
  assert.match(html, /<a href="https:\/\/umbrella\.woolyai\.org\/settings\/email"/);
  assert.doesNotMatch(html, /<button/);
  assert.match(E.buttons([{ href: 'https://a', label: 'Approve', primary: true }, { href: 'https://b', label: 'Not approved' }]), /bgcolor="#000000"[\s\S]*Approve[\s\S]*Not approved/);
  assert.match(E.appEmail({ app: 'core', bannerSrc: 'https://core.woolyai.org/email/core-invite.gif', html: '', base: 'https://u', settingsUrl: 'https://u/s' }), /core-invite\.gif/);
});
test('detailSwitch: core\'s three levels as icon buttons, the one on pressed, each named (Dec 15)', () => {
  assert.deepEqual(DETAIL_LEVELS.map(([v]) => v), ['top', 'std', 'all']);
  const h = detailSwitch('std');
  assert.match(h, /^<span class="m-levels" role="group" aria-label="Detail">/);
  assert.deepEqual([...h.matchAll(/aria-pressed="(\w+)" data-act="detail" data-v="(\w+)" title="([^"]+)" aria-label="\3"/g)].map((m) => [m[2], m[1], m[3]]),
    [['top', 'false', 'Top line'], ['std', 'true', 'Standard'], ['all', 'false', 'Everything']]);
  assert.equal((h.match(/<svg/g) || []).length, 3);
  assert.match(detailSwitch('all', { act: 'lead-detail', label: 'Team detail' }), /aria-label="Team detail".*data-act="lead-detail"/);
  assert.match(readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8'), /\.m-levels button\[aria-pressed="true"\]/);
});
