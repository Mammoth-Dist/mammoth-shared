// Brand art (public/brand-art.js, Dec 16): a brand found by its code or its name, a mark or a logo as markup, build's eyebrow,
// the name alone where there is no mark, and the manifest asked for once a page.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brandKey, brandArtSet, brandArtForget, brandArtLoad, brandOf, brandName, brandHas, brandArt, brandEyebrow } from '../public/brand-art.js';

const BASE = 'https://umbrella.test';
const both = { light: true, dark: true }, none = { light: false, dark: false };
const MANIFEST = { brands: [
  { code: 'HH', name: 'Heavy Hitters', spells: true, hash: 'h1', logo: both, mark: none },
  { code: 'AF', name: 'Almora Farm', spells: false, hash: 'a1', logo: { light: true, dark: false }, mark: both },
  { code: 'PB', name: 'Papa & Barkley', spells: false, hash: 'p1', logo: none, mark: { light: false, dark: true } },
  { code: 'papasselect', name: 'Papa\'s Select', spells: false, hash: 's1', logo: none, mark: none },
] };
beforeEach(() => brandArtSet(MANIFEST, { base: BASE }));

test('a brand is found by its Acumatica code or its name, whatever the case or punctuation', () => {
  assert.equal(brandKey(' Papa & Barkley '), 'papabarkley');
  for (const x of ['AF', 'af', 'Almora Farm', 'almora-farm', 'ALMORA FARM']) assert.equal(brandOf(x).code, 'AF', x);
  assert.equal(brandOf("papa's select").code, 'papasselect');
  assert.equal(brandOf('Papa & Barkley').code, 'PB');
  assert.equal(brandOf('Lift Tickets'), null);
  assert.equal(brandOf(''), null);
  assert.equal(brandOf(null), null);
});

test('a code wins over another brand\'s name that spells the same', () => {
  brandArtSet({ brands: [{ code: 'X', name: 'HH', hash: '1', logo: none, mark: none }, { code: 'HH', name: 'Heavy Hitters', hash: '2', logo: none, mark: none }] });
  assert.equal(brandOf('HH').name, 'Heavy Hitters');
});

test('the full name: the manifest\'s, else the one the app gives, else what was asked', () => {
  assert.equal(brandName('HH'), 'Heavy Hitters');
  assert.equal(brandName('XX', 'Some Brand'), 'Some Brand');
  assert.equal(brandName('XX'), 'XX');
  assert.ok(brandHas('AF', 'mark') && brandHas('AF', 'logo') && !brandHas('HH', 'mark') && !brandHas('papasselect', 'logo') && !brandHas('nope'));
});

test('a mark in both themes is both pictures, the page\'s CSS shows one; the address carries the hash', () => {
  const m = brandArt('AF', { kind: 'mark' });
  assert.match(m, /^<span class="m-art m-art--mark"[^>]*><img class="m-art__i m-art__l" src="https:\/\/umbrella\.test\/api\/brands\/AF\/mark-light\.png\?v=a1" alt="" width="14" height="14" decoding="async"><img class="m-art__i m-art__d" src="https:\/\/umbrella\.test\/api\/brands\/AF\/mark-dark\.png\?v=a1" alt="" width="14" height="14" decoding="async"><\/span>$/);
  assert.match(brandArt('AF', { size: 20 }), /width="20" height="20"/);
});

test('a brand with one picture has it on a chip where it would not read: a light one in the dark theme, a dark one in the light', () => {
  const lightOnly = brandArt('AF', { kind: 'logo' });
  assert.match(lightOnly, /m-art--chip-d/);
  assert.equal((lightOnly.match(/<img/g) || []).length, 1);
  const darkOnly = brandArt('PB', { kind: 'mark' });
  assert.match(darkOnly, /m-art--chip-l/);
  assert.match(darkOnly, /mark-dark\.png/);
});

test('a logo is as high as the size says; art stands alone, never beside its name, which is its title and aria-label (Dec 18)', () => {
  assert.match(brandArt('HH', { kind: 'logo' }), /title="Heavy Hitters"/);
  assert.match(brandArt('HH', { kind: 'logo' }), /height="16"/);
  assert.match(brandArt('AF', { kind: 'logo', size: 22 }), /height="22"/);
  for (const o of [{}, { name: true }]) {
    const a = brandArt('AF', { kind: 'logo', ...o });
    assert.doesNotMatch(a, /m-art__name/, 'no name beside the picture');
    assert.match(a, /^<span class="m-art m-art--logo[^"]*" role="img" aria-label="Almora Farm" title="Almora Farm">/);
    assert.match(a, /alt=""/);
  }
  assert.doesNotMatch(brandArt('HH', { kind: 'logo', name: true }), /m-art__name/);
  assert.match(brandArt('AF', { kind: 'mark' }), /aria-label="Almora Farm" title="Almora Farm"/);
});

test('nothing to draw is nothing, or the name when asked for it; never a broken box', () => {
  assert.equal(brandArt('HH', { kind: 'mark' }), '');
  assert.equal(brandArt('nope'), '');
  assert.equal(brandArt('HH', { kind: 'mark', name: true }), '<span class="m-art__name m-label">Heavy Hitters</span>');
  assert.equal(brandArt('AF', { kind: 'banner' }).includes('m-art--mark'), true, 'an unknown kind is a mark');
});

test('a theme given picks that picture, else the other, with no chip', () => {
  assert.match(brandArt('AF', { kind: 'mark', theme: 'dark' }), /^<span class="m-art m-art--mark"[^>]*><img class="m-art__i" src="[^"]*mark-dark\.png/);
  assert.match(brandArt('AF', { kind: 'logo', theme: 'dark' }), /logo-light\.png/);
  assert.doesNotMatch(brandArt('AF', { kind: 'mark', theme: 'light' }), /m-art__l|m-art__d/);
});

test('the eyebrow: the mark alone (the name is its title), a qualifier; the label\'s capitals come from the CSS', () => {
  const e = brandEyebrow('AF', { qualifier: 'tier 1' });
  assert.match(e, /^<span class="m-eyebrow"><span class="m-art m-art--mark"[^>]*title="Almora Farm">.*<\/span><span class="m-eyebrow__q">tier 1<\/span><\/span>$/);
  assert.doesNotMatch(e, /m-eyebrow__name/);
  assert.match(brandEyebrow('AF', { block: true }), /^<span class="m-eyebrow m-eyebrow--block">/);
  assert.doesNotMatch(brandEyebrow('AF'), /m-eyebrow__q/);
  assert.match(brandEyebrow('AF', { className: 'eyebrow "x' }), /^<span class="m-eyebrow eyebrow &quot;x">/);
});

test('no mark, no cut-down one: only then the name, in the label style, as with a brand that has only a logo', () => {
  assert.equal(brandEyebrow('HH'), '<span class="m-eyebrow"><span class="m-eyebrow__name">Heavy Hitters</span></span>');
  assert.equal(brandEyebrow('papasselect', { qualifier: '3 codes' }), '<span class="m-eyebrow"><span class="m-eyebrow__name">Papa&#39;s Select</span><span class="m-eyebrow__q">3 codes</span></span>');
});

test('a brand the manifest does not know (or before it has come): the full name the app gives, else its code', () => {
  assert.equal(brandEyebrow('XX', { name: 'Some Brand' }), '<span class="m-eyebrow"><span class="m-eyebrow__name">Some Brand</span></span>');
  assert.match(brandEyebrow('XX'), />XX</);
});

test('every word is escaped', () => {
  brandArtSet({ brands: [{ code: 'E', name: '<b>"Evil" & Co', hash: '"><script>', logo: both, mark: both }] });
  const html = brandEyebrow('E', { qualifier: '<i>' });
  assert.doesNotMatch(html, /<b>|<i>|<script>|"Evil"/);
  assert.match(html, /&lt;b&gt;&quot;Evil&quot; &amp; Co/);
  assert.match(html, /v=%22%3E%3Cscript%3E/);
});

test('the manifest is asked for once a page, with the session cookie, and the page is told', async () => {
  brandArtSet({ brands: [] });
  const seen = [];
  const f = async (url, init) => { seen.push([url, init.credentials]); await new Promise((r) => setTimeout(r, 5)); return { ok: true, json: async () => MANIFEST }; };
  const [a, b] = await Promise.all([brandArtLoad({ base: BASE, fetch: f, force: true }), brandArtLoad({ base: BASE, fetch: f })]);
  assert.deepEqual([a, b], [true, true]);
  assert.equal(await brandArtLoad({ fetch: f }), true);
  assert.deepEqual(seen, [[`${BASE}/api/brands`, 'include']]);
  assert.equal(brandOf('AF').hash, 'a1');
});

test('signed out or umbrella down: false, the names stay, and it is not asked again at once (only after half a minute, or forced)', async () => {
  brandArtForget();
  let asks = 0;
  const down = async () => { asks++; return { ok: false, status: 401, json: async () => ({}) }; };
  assert.equal(await brandArtLoad({ base: BASE, fetch: down }), false);
  assert.equal(await brandArtLoad({ fetch: down }), false);
  assert.equal(asks, 1);
  assert.equal(brandOf('AF'), null);
  assert.equal(brandEyebrow('AF', { name: 'Almora Farm' }), '<span class="m-eyebrow"><span class="m-eyebrow__name">Almora Farm</span></span>');
  assert.equal(await brandArtLoad({ fetch: async () => ({ ok: true, json: async () => MANIFEST }), force: true }), true);
  assert.equal(brandOf('AF').hash, 'a1');
  const thrown = async () => { throw new Error('offline'); };
  brandArtForget();
  assert.equal(await brandArtLoad({ fetch: thrown }), false);
});

test('kit.css: the art swaps with the theme, an eyebrow is the label\'s look, only the kit\'s variables, ASCII, CRLF', () => {
  const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
  const part = css.slice(css.indexOf('/* Brand art (Dec 16'));
  assert.ok(part.length > 500);
  assert.match(part, /:root\[data-theme="dark"\] \.m-art__l \{ display: none; \}/);
  assert.match(part, /prefers-color-scheme: dark\) \{\r\n  :root:not\(\[data-theme="light"\]\) \.m-art__l/);
  assert.match(part, /\.m-eyebrow \{[^}]*font-family: var\(--m-mono\)[^}]*letter-spacing: \.14em[^}]*text-transform: uppercase/);
  assert.doesNotMatch(part, /#[0-9a-fA-F]{3,6}\b/, 'no new colour');
  assert.doesNotMatch(css, /[^\x00-\x7f]/, 'kit.css stays ASCII');
  assert.ok(css.split('\n').every((l) => l === '' || l.endsWith('\r')), 'kit.css keeps CRLF');
});

test('the file is self-contained: it imports nothing, so an app can load it by itself from umbrella', () => {
  const src = readFileSync(new URL('../public/brand-art.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /^\s*import\s/m);
});
