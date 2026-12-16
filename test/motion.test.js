import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mCurve, mDur, mTween, mCountUp, mReduced } from '../public/motion.js';

const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');

test('the kit curve runs 0 to 1 and is the --m-ease curve (fast start, long settle)', () => {
  assert.equal(mCurve(0), 0); assert.equal(mCurve(1), 1);
  assert.ok(mCurve(0.5) > 0.8 && mCurve(0.5) < 0.95);
});
test('durations default to the tokens without a page; a tween with no time (or none to wait) lands at once', () => {
  assert.equal(mReduced(), false);
  assert.equal(mDur(), 200); assert.equal(mDur('fast'), 120); assert.equal(mDur('brand'), 3000);
  const seen = []; mTween((p) => seen.push(p), { ms: 0 });
  assert.deepEqual(seen, [1]);
  const el = {}; mCountUp(el, 12480, { ms: 0 });
  assert.equal(el.textContent, '12,480');
});
test('kit.css: the tokens, the reduced-motion block and the moments are there, and just-added keeps its still fallback', () => {
  for (const t of ['--m-dur-fast: 120ms', '--m-dur: 200ms', '--m-dur-glow: 1800ms', '--m-ease: cubic-bezier(.2, 0, 0, 1)', '--m-dur-brand: 3000ms']) assert.ok(css.includes(t), t);
  for (const s of ['.m-grow {', '.m-caret {', '.m-pop,', '.m-drawer {', '.m-detail--in', '.m-detail--back', '.m-swap > *', '.m-note--out', '.m-spin {', '.m-bar--busy::after']) assert.ok(css.includes(s), s);
  const rm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce) {\r\n  :root'));
  assert.match(rm, /--m-dur: 0ms/);
  assert.match(rm, /\.m-just-added, \.m-just-added > td \{ animation: mJustAdded 3s steps\(1, end\) 1 !important; \}/, 'the blanket rule no longer beats the still highlight');
  assert.doesNotMatch(css, /[^\x00-\x7f]/, 'kit.css stays ASCII');
  assert.ok(css.split('\n').every((l) => l === '' || l.endsWith('\r')), 'kit.css keeps CRLF');
});
test('1.0.37: no overshoot in the animations; the button is the apps\' look; the label is mono', () => {
  const anim = readFileSync(new URL('../src/anim.js', import.meta.url), 'utf8');
  for (const [, , , y2] of anim.matchAll(/cubic-bezier\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/g)) assert.ok(Number(y2) <= 1, 'a curve that goes past 1 overshoots');
  const rule = (sel) => css.match(new RegExp('^' + sel.replace(/[.\[\]]/g, '\\$&') + ' \\{[^\\n]*', 'm'))[0];
  assert.match(rule('.m-btn'), /text-transform: uppercase;.*border: 2px solid transparent/);
  assert.match(rule('.m-label'), /font-family: var\(--m-mono\).*letter-spacing: \.14em/);
});
