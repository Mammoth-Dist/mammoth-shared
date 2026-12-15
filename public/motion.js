// The kit's motion helpers (Jared, Dec 15; docs/motion.md). CSS does what it can (kit.css: .m-grow, .m-pop, .m-swap,
// .m-note...); these are for the few things CSS can't do: scrolling, counting, restarting a fade, a tween of your own.
// Every one reads the durations from the kit's tokens (--m-dur and friends on <html>) and does nothing slowly for
// anyone who asks for reduced motion: the tokens are 0ms then, and mReduced() says so, so a call is instant.
//   import { mReduced, mScrollTo, mJustAdded, mGrow, mSwap, mCountUp, mTween, mRetime, mDur } from '/kit/v1/motion.js';

const html = () => (typeof document !== 'undefined' ? document.documentElement : null);

let query = null;
/** True when the device asks for reduced motion (or <html data-motion="reduce">, which the demo and tests use). Live. */
export function mReduced() {
  const root = html();
  if (root?.dataset.motion === 'reduce') return true;
  if (typeof matchMedia !== 'function') return false;
  if (!query) query = matchMedia('(prefers-reduced-motion: reduce)');
  return query.matches;
}

/** A duration from the tokens, in ms: mDur() is --m-dur, mDur('fast'), mDur('count'), mDur('glide'), mDur('morph'), mDur('brand')... 0 for reduced motion. */
export function mDur(name = '') {
  const root = html();
  if (mReduced()) return 0;
  const v = root ? getComputedStyle(root).getPropertyValue(`--m-dur${name ? `-${name}` : ''}`).trim() : '';
  const n = parseFloat(v);
  if (Number.isNaN(n)) return { '': 200, fast: 120, glow: 1800, count: 700, morph: 500, glide: 450, intro: 2500, brand: 3000 }[name] ?? 200;
  return /ms$/.test(v) ? n : /s$/.test(v) ? n * 1000 : n;
}

// cubic-bezier(.2, 0, 0, 1): the kit's one curve, for what moves in script
const X1 = 0.2, Y1 = 0, X2 = 0, Y2 = 1;
const at = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
/** The kit's curve (--m-ease) as a function: 0..1 in, 0..1 out. */
export function mCurve(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 24; i += 1) { t = (lo + hi) / 2; if (at(t, X1, X2) < x) lo = t; else hi = t; }
  return at(t, Y1, Y2);
}

/**
 * Runs fn(p) each frame with p easing from 0 to 1 over ms (default the --m-dur token), on the kit's curve. Instant
 * (fn(1) once) when ms is 0 or motion is reduced. Returns a function that stops it where it is. For anything the
 * kit has no class for: a chart's lines moving, a tour's spotlight gliding (ms: mDur('morph'), mDur('glide')).
 */
export function mTween(fn, { ms = mDur(), ease = mCurve, done } = {}) {
  if (!ms || ms <= 0 || mReduced() || typeof requestAnimationFrame !== 'function') { fn(1); done?.(); return () => {}; }
  let id = 0, stopped = false;
  const t0 = performance.now();
  const frame = (now) => {
    if (stopped) return;
    const x = Math.min(1, (now - t0) / ms);
    fn(ease(x));
    if (x < 1) id = requestAnimationFrame(frame); else done?.();
  };
  fn(0);
  id = requestAnimationFrame(frame);
  return () => { stopped = true; cancelAnimationFrame(id); };
}

/**
 * Scrolls an element into view, smoothly, or at once for reduced motion. The one place a smooth scroll should be
 * asked for (the CSS rule can't stop scrollIntoView({ behavior: 'smooth' })). opts as scrollIntoView: block 'nearest' by default.
 */
export function mScrollTo(el, opts = {}) {
  if (!el?.scrollIntoView) return;
  el.scrollIntoView({ block: 'nearest', ...opts, behavior: mReduced() ? 'auto' : (opts.behavior || 'smooth') });
}

/**
 * Marks a row, card or item as just added or saved: lights it (m-just-added, 1.8 s, then the class goes) and scrolls
 * it into view. Calling it again on the same element lights it again. { scroll: false } to leave the page where it is.
 */
export function mJustAdded(el, { scroll = true } = {}) {
  if (!el) return el;
  el.classList.remove('m-just-added');
  void el.offsetWidth;   // so the animation starts over
  el.classList.add('m-just-added');
  if (scroll) mScrollTo(el);
  const glow = mReduced() ? 3000 : mDur('glow');
  clearTimeout(el._mJust);
  el._mJust = setTimeout(() => el.classList.remove('m-just-added'), glow + 100);
  return el;
}

/**
 * Opens or closes a .m-grow block (open: true, false, or leave out to toggle). The block's content stays in its one
 * child; while closed it is hidden from the keyboard and screen readers. Sets aria-expanded on trigger if given.
 * Returns whether it is open now.
 */
export function mGrow(el, open, { trigger } = {}) {
  if (!el) return false;
  const now = open === undefined ? !el.classList.contains('m-grow--open') : !!open;
  el.classList.toggle('m-grow--open', now);
  if (now) el.removeAttribute('inert'); else el.setAttribute('inert', '');
  trigger?.setAttribute('aria-expanded', String(now));
  return now;
}

/**
 * Fades a container's new content in (the view or tab swap: opacity only, all at once). Call it after you draw into
 * el, or pass the drawing as fn: mSwap(el, () => { el.innerHTML = html; }).
 */
export function mSwap(el, fn) {
  if (!el) return;
  fn?.();
  const ms = mDur('fast');
  if (ms > 0 && el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'cubic-bezier(.2, 0, 0, 1)' });
}

/**
 * Counts a figure up (or down) in el: from (default 0) to a number, over --m-dur-count, on the kit's curve. Writes
 * the figure the way format(n) says (default: whole numbers with thousands commas); reduced motion shows the end at
 * once. Returns a stop function.
 */
export function mCountUp(el, to, { from = 0, ms = mDur('count'), format = (n) => Math.round(n).toLocaleString('en-US') } = {}) {
  const write = (p) => { el.textContent = format(from + (to - from) * p); };
  return mTween(write, { ms });
}

/**
 * Brings the SVG animations inside root (the header's brand animation, an app's sign-in intro) to a duration from the
 * tokens: ms = mDur('brand') for the header, mDur('intro') for a sign-in. They are drawn on one cycle (8 s, or what
 * their longest is), so this speeds every one of them by the same factor and they stay in step. Returns the factor.
 */
export function mRetime(root, ms) {
  if (!root?.querySelectorAll || !ms) return 1;
  const all = [];
  for (const el of root.querySelectorAll('*')) for (const a of el.getAnimations?.() || []) all.push(a);
  const cycle = Math.max(0, ...all.map((a) => a.effect?.getComputedTiming?.().duration || 0).filter((d) => Number.isFinite(d)));
  if (!cycle) return 1;
  const rate = cycle / ms;
  for (const a of all) a.playbackRate = rate;   // called as they start, so no jump
  return rate;
}
