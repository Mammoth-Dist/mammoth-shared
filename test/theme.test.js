import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEME_BOOT, THEMES, readTheme, cookieDomain, themeCookie, currentTheme, saveTheme, startTheme } from '../src/theme.js';

// a page, as much of it as the theme touches: document.cookie keeps what's set like a browser (one value per name),
// <html>'s attributes, localStorage, and the address
function page({ cookie = '', stored = {}, href = 'https://core.woolyai.org/' } = {}) {
  const jar = new Map(cookie.split(/;\s*/).filter(Boolean).map((c) => c.split('=')));
  const set = [], attrs = new Map(), store = new Map(Object.entries(stored));
  globalThis.document = {
    get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; '); },
    set cookie(line) { const [k, v] = line.split(';')[0].split('='); if (/Max-Age=0/.test(line)) { jar.delete(k); return; } set.push(line); jar.set(k, v); },
    documentElement: { setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), getAttribute: (k) => attrs.get(k) ?? null },
  };
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.location = new URL(href);
  return { set, attrs, store };
}

test('the cookie: read back as written, nothing else taken for it', () => {
  assert.equal(readTheme('mammoth_session=abc; mammoth-theme=dark'), 'dark');
  assert.equal(readTheme('mammoth-theme=system'), 'system');
  assert.equal(readTheme('mammoth-theme=purple'), null);
  assert.equal(readTheme('xmammoth-theme=dark'), null);
  assert.equal(readTheme(''), null);
  for (const t of THEMES) assert.equal(readTheme(themeCookie(t, { domain: '.woolyai.org' })), t);
});

test('the cookie is for every app under umbrella\'s domain, a year, Lax and Secure; this site only elsewhere', () => {
  const c = themeCookie('dark', { domain: '.woolyai.org' });
  assert.match(c, /^mammoth-theme=dark; Path=\/; Domain=\.woolyai\.org; Max-Age=34560000; SameSite=Lax; Secure$/);
  assert.doesNotMatch(c, /HttpOnly/);   // the page reads it before anything loads
  assert.throws(() => themeCookie('purple'));
  assert.equal(cookieDomain('spiff.woolyai.org', 'umbrella.woolyai.org'), '.woolyai.org');
  assert.equal(cookieDomain('umbrella.woolyai.org', 'umbrella.woolyai.org'), '.woolyai.org');
  assert.equal(cookieDomain('mammoth-spiff.netlify.app', 'umbrella.woolyai.org'), '');
  assert.equal(cookieDomain('umbrella-x.netlify.app', 'umbrella-x.netlify.app'), '');   // a browser won't set one on netlify.app
  assert.equal(cookieDomain('localhost', 'localhost'), '');
  assert.equal(cookieDomain('evilwoolyai.org', 'umbrella.woolyai.org'), '');
});

test('a pick on one app is what the next app reads', () => {
  const core = page({ href: 'https://core.woolyai.org/' });
  saveTheme('dark', 'https://umbrella.woolyai.org');
  assert.match(core.set[0], /Domain=\.woolyai\.org/);
  assert.equal(core.attrs.get('data-theme'), 'dark');
  assert.equal(core.store.get('mammoth-theme'), 'dark');
  // spiff gets the same cookie (the browser sends .woolyai.org's to every subdomain), and nothing of core's storage
  page({ cookie: core.set[0].split(';')[0], href: 'https://spiff.woolyai.org/' });
  assert.equal(currentTheme(), 'dark');
  // System takes data-theme off again, and is kept as a choice
  const back = page({ cookie: 'mammoth-theme=dark' });
  saveTheme('system', 'https://umbrella.woolyai.org');
  assert.equal(back.attrs.has('data-theme'), false);
  assert.equal(currentTheme(), 'system');
});

test('as the header starts: an older pick on this site becomes everyone\'s, and the apps\' own old keys go', () => {
  const p = page({ stored: { 'mammoth-theme': 'light', 'core:theme': 'dark', 'lead-intake:theme': 'dark' } });
  assert.equal(startTheme('https://umbrella.woolyai.org'), 'light');
  assert.match(p.set[0], /^mammoth-theme=light;.*Domain=\.woolyai\.org/);
  assert.equal(p.attrs.get('data-theme'), 'light');
  assert.equal(p.store.has('core:theme'), false);
  assert.equal(p.store.has('lead-intake:theme'), false);
  // the cookie wins over this site's storage
  const q = page({ cookie: 'mammoth-theme=dark', stored: { 'mammoth-theme': 'light' } });
  assert.equal(startTheme('https://umbrella.woolyai.org'), 'dark');
  assert.equal(q.set.length, 0);
  // nothing picked anywhere: system, nothing written
  const r = page();
  assert.equal(startTheme('https://umbrella.woolyai.org'), 'system');
  assert.equal(r.set.length, 0);
  assert.equal(r.attrs.has('data-theme'), false);
});

test('the line in each page\'s <head>: the cookie first, then this site\'s older pick, system left to the styles', () => {
  const run = (o) => { const p = page(o); new Function(THEME_BOOT)(); return p.attrs.get('data-theme') ?? null; };
  assert.equal(run({ cookie: 'mammoth_session=x; mammoth-theme=dark' }), 'dark');
  assert.equal(run({ cookie: 'mammoth-theme=light', stored: { 'mammoth-theme': 'dark' } }), 'light');
  assert.equal(run({ cookie: 'mammoth-theme=system', stored: { 'mammoth-theme': 'dark' } }), null);
  assert.equal(run({ stored: { 'mammoth-theme': 'dark' } }), 'dark');
  assert.equal(run({}), null);
  // storage that throws (a locked-down browser) doesn't stop the page
  page(); globalThis.localStorage = { getItem() { throw new Error('denied'); } };
  assert.doesNotThrow(() => new Function(THEME_BOOT)());
});

test('the README gives the same line apps paste', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes(`<script>${THEME_BOOT}</script>`), 'README.md: the theme line is not THEME_BOOT');
});

test('the header keeps the theme through src/theme.js, not this site\'s storage alone', () => {
  const h = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
  assert.match(h, /from '\.\/src\/theme\.js'/);
  assert.doesNotMatch(h, /localStorage\.setItem\(THEME_KEY/);
  assert.match(h, /saveTheme\(el\.dataset\.theme/);
});
