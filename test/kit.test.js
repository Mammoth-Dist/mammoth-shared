import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark, favicon, APPS } from '../src/marks.js';
import { icon, ICONS, detailSwitch, DETAIL_LEVELS } from '../src/icons.js';
import { animation, allCss } from '../src/anim.js';
import * as E from '../src/email.js';
import { APPS as SIGNED, ROLES } from '../src/session.js';
import { EMAIL_ADMINS } from '../src/mail.js';
import { CARD_ORDER } from '../src/morning.js';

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
  assert.match(h, /^<span class="m-seg m-seg--icon" role="group" aria-label="Detail">/);
  assert.deepEqual([...h.matchAll(/aria-pressed="(\w+)" data-act="detail" data-v="(\w+)" title="([^"]+)" aria-label="\3"/g)].map((m) => [m[2], m[1], m[3]]),
    [['top', 'false', 'Top line'], ['std', 'true', 'Standard'], ['all', 'false', 'Everything']]);
  assert.equal((h.match(/<svg/g) || []).length, 3);
  assert.match(detailSwitch('all', { act: 'lead-detail', label: 'Team detail' }), /aria-label="Team detail".*data-act="lead-detail"/);
  assert.match(readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8'), /\.m-seg > button\[aria-pressed="true"\]/);
});
test('m-seg: the one toggle look (Dec 16): no box, no fill, ink with a line when on, muted otherwise, 24 px taps and 44 on touch, colour-only motion', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const rule = (sel) => (css.match(new RegExp('^' + sel.replace(/[.[\]>()"=]/g, '\\$&') + ' \\{([^}]*)\\}', 'm')) || [])[1] || '';
  const btn = css.slice(css.indexOf('.m-seg > button { all: unset;'), css.indexOf('.m-seg > button:hover'));
  assert.match(btn, /border-bottom: 2px solid transparent/);
  assert.match(btn, /font: 500 11px\/1\.2 var\(--m-mono\)[^;]*;\s*letter-spacing: \.1em; text-transform: uppercase/);
  assert.match(btn, /color: var\(--m-muted\)/);
  assert.match(btn, /min-width: 24px; min-height: 24px/);
  assert.match(btn, /transition: color var\(--m-dur-fast\) var\(--m-ease\), border-color var\(--m-dur-fast\) var\(--m-ease\)/);
  assert.doesNotMatch(btn, /background|box-shadow|border: |border-left|border-right/, 'no box and no fill');
  assert.match(css, /\.m-seg > button\[aria-pressed="true"\], \.m-seg > button\[aria-selected="true"\] \{ border-bottom-color: var\(--m-ink\); \}/);
  assert.match(css, /\.m-seg > button:hover, \.m-seg > button\[aria-pressed="true"\], \.m-seg > button\[aria-selected="true"\] \{ color: var\(--m-ink\); \}/);
  assert.match(css, /@media \(pointer: coarse\) \{ \.m-seg > button \{ min-width: 44px; min-height: 44px; \} \}/);
  assert.doesNotMatch(css, /\.m-levels/, 'the old boxed switch is gone');
  assert.ok(rule('.m-seg--icon > button'), 'icon segments');
  const head = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
  assert.match(head, /\.menu \.seg button\[aria-pressed="true"\] \{ border-bottom-color: var\(--m-ink\); \}/, 'the account menu theme toggle is the same look');
  assert.doesNotMatch(head, /\.menu \.seg \{[^}]*border: 1px/, 'and has no box');
});
test('every app has every piece: roles, mark files, animations, email strip, switcher line, Settings and email roles, a card place', () => {
  const pub = new URL('../public/', import.meta.url);
  const line = (file, name) => readFileSync(new URL(file, pub), 'utf8').split('\n').find((l) => l.includes(`export const ${name} =`)) || '';
  const about = line('header.js', 'ABOUT'), settings = line('settings.js', 'SETTINGS_ROLES');
  const strips = readdirSync(new URL('email/', pub));
  assert.deepEqual([...SIGNED].sort(), [...APPS].sort(), 'session.js and marks.js name the same apps');
  for (const a of SIGNED) {
    assert.ok(ROLES[a]?.length, `${a}: roles`);
    for (const kind of ['header', 'still']) assert.ok(animation(a, kind).svg.includes('<svg'), `${a}: its ${kind} animation`);
    assert.match(mark(a), /<svg/, `${a}: its mark`);
    for (const f of [`marks/${a}.png`, `marks/${a}-dark.png`, `favicons/${a}.png`, `favicons/${a}.svg`]) assert.ok(existsSync(new URL(f, pub)), `${a}: ${f}`);
    // build's strip came in 1.0.35 (scripts/strip-build.mjs)
    if (a !== 'build') assert.ok(strips.some((f) => f === `strip-${a}.gif` || f.startsWith(`strip-${a}-`)), `${a}: an email strip`);
    assert.match(about, new RegExp(`\\b${a}: '`), `${a}: its line in the switcher`);
    assert.match(settings, new RegExp(`\\b${a}: \\[`), `${a}: whose role gives its Settings`);
    assert.ok(EMAIL_ADMINS[a]?.every((r) => ROLES[a].includes(r)), `${a}: whose role changes its email`);
    assert.ok(CARD_ORDER.includes(a), `${a}: its place in the morning email`);
  }
});

test('Viewer stats: a day card on a phone wraps and hangs inward at the ends, so it cannot widen the page (390 px)', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const phone = css.match(/@media \(max-width: 720px\) \{\n  \.m-vday:hover::after \{[^}]*\}[\s\S]*?\n\}/);
  assert.ok(phone, 'the phone block for .m-vday:hover::after is missing');
  assert.match(phone[0], /white-space: normal/);
  assert.match(phone[0], /nth-child\(-n\+8\):hover::after \{ left: 0/);
  assert.match(phone[0], /nth-child\(n\+22\):hover::after \{ left: auto; right: 0/);
  assert.ok(!/[^\x00-\x7f]/.test(css), 'kit.css must stay ASCII');
});
