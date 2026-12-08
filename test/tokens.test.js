import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// kit.css's own colours (--m-*) are the design system's tokens under other names. One look means they never differ.
const PAIRS = {
  '--m-page': '--surface-page', '--m-card': '--surface-card', '--m-sunken': '--surface-sunken', '--m-ink': '--text-heading',
  '--m-body': '--text-body', '--m-muted': '--text-muted', '--m-line': '--border-default', '--m-track': '--gray-100',
  '--m-grey': '--gray-400', '--m-navy': '--blue', '--m-navy-tint': '--blue-tint',
  '--m-ok': '--success', '--m-late': '--warning', '--m-bad': '--danger',
  '--m-ok-tint': '--success-tint', '--m-late-tint': '--warning-tint', '--m-bad-tint': '--danger-tint',
  '--m-ok-ink': '--success-ink', '--m-late-ink': '--warning-ink', '--m-bad-ink': '--danger-ink',
};
const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
function vars(css, dark) {
  const out = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1];
    if (!/:root/.test(sel) || /data-theme="dark"/.test(sel) !== dark) continue;
    for (const [, k, v] of m[2].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) if (!(k in out)) out[k] = v.trim().toLowerCase();
  }
  return out;
}
// a token's colour in a theme: dark falls back on light for what it leaves alone, and var(--x) is followed
function colour(name, dark, css) {
  const light = vars(css, false), all = dark ? { ...light, ...vars(css, true) } : light;
  let v = all[name];
  for (let i = 0; i < 6 && v; i += 1) { const m = /^var\((--[a-z0-9-]+)\)$/.exec(v); if (!m) break; v = all[m[1]]; }
  return v;
}
for (const dark of [false, true]) {
  test(`the kit's colours are the design system's tokens (${dark ? 'dark' : 'light'})`, () => {
    const kit = read('kit.css'), tokens = read('tokens.css');
    const off = Object.entries(PAIRS).map(([m, t]) => [m, colour(m, dark, kit), t, colour(t, dark, tokens)]).filter(([, a, , b]) => a !== b);
    assert.deepEqual(off.map(([m, a, t, b]) => `${m} is ${a}, ${t} is ${b}`), []);
  });
}
