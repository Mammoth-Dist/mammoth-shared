# Motion: the approved list

Jared, Dec 15: eight moments move, and nothing else. Three durations, one curve, one reduced-motion rule. See it all in `docs/motion-demo.html` (`node scripts/serve.mjs`, then http://localhost:5177/docs/motion-demo.html).

## The tokens (kit.css `:root`)

| Token | Value | For |
|---|---|---|
| `--m-dur-fast` | 120ms | state change, menus and tooltips, view or tab swap, toast out |
| `--m-dur` | 200ms | card grow, dialog, drawer, a row's own page, toast in, page content arriving |
| `--m-dur-glow` | 1800ms | just added, only |
| `--m-ease` | `cubic-bezier(.2, 0, 0, 1)` | the one curve (tokens.css `--ease`, `--speed-fast`, `--speed` now point at these) |
| `--m-dur-spin`, `--m-dur-busy` | 800ms, 1200ms | the busy loops, only while something loads |

Kept extras: `--m-dur-count` 700ms, `--m-dur-morph` 500ms, `--m-dur-glide` 450ms, `--m-dur-intro` 2500ms, `--m-dur-brand` 3000ms.

No overshoot, no stagger, no delay (a tooltip's hover delay is a delay, not motion), no infinite loop except busy. Never `transition: all`: list the properties. Hover and press change colour, border, background or opacity in `--m-dur-fast`; nothing lifts, grows or casts a shadow.

## Reduced motion

One rule. For a device that asks (`prefers-reduced-motion: reduce`) the kit sets every duration above to 0ms, so each moment is instant, and in JS `mReduced()` says so. The old blanket `* { animation: none }` stays for apps that have not moved onto the tokens, with one exception: `m-just-added` keeps a still highlight for 3 s (the blanket rule used to beat its own fallback, so the "just saved" cue vanished). `<html data-motion="reduce">` does the same by hand, to try it or test it.

## The eight moments

| # | Moment | Use | Does | Time |
|---|---|---|---|---|
| 1 | Just added or saved | `m-just-added` on the row, card or item; `mJustAdded(el)` adds it and scrolls it into view | navy tint and left bar, fades once | 1800 |
| 2 | Card open or close | `.m-grow` wrapping ONE child, `.m-grow--open` (or `mGrow(el, open)`); `.m-caret` for the chevron; the side rail's fold is the same moment sideways (`.m-rail--folded`, docs/rail.md) | grows to its height, content fades; chevron turns 90 degrees | 200 both ways (caret 120) |
| 3 | Menu, column menu, info tip, right-click menu | `.m-pop` on the menu (`.m-tip`, `.m-colmenu` and `.m-ctx` have it already; the header's menus too); a tooltip upgraded from a `title` is the same `.m-tip` | fades in and settles 4 px; closing is instant | 120 |
| 4 | Dialog or drawer | `.m-dialog` (already), `<dialog class="m-drawer">` | dialog fades and rises 8 px; drawer slides 24 px from the right; the dim fades; closing instant | 200 |
| 5 | A row's own page | `.m-detail--in` when the page opens; `.m-detail--back` on the list when it returns | slides in 24 px from the right / the list from the left | 200 |
| 6 | View or tab swap | `.m-swap` on the container you redraw into, or `mSwap(el)` | new content fades in, all at once, opacity only | 120 |
| 7 | Toast | the kit's `note()` (`.m-note`) | rises 8 px and fades in; fades out | 200 in, 120 out |
| 8 | Busy | `.m-spin`, `.m-bar` + `.m-bar--busy` | ring turns, lit part of the bar slides; still under reduced motion | 800 / 1200 loops |

Row pages and `.m-detail`: `.m-detail` itself does not animate. A page that is drawn again on every save (Settings > People) would slide again each time, so the entry class goes on only at the moment of opening.

## Helpers (`public/motion.js`, served at `/kit/v1/motion.js`, `@mammoth/shared/motion`)

`mReduced()`, `mDur(name)`, `mScrollTo(el)` (smooth, or at once for reduced motion: use it instead of `scrollIntoView({behavior: 'smooth'})`), `mJustAdded(el)`, `mGrow(el, open)`, `mSwap(el)`, `mCountUp(el, to)`, `mTween(fn, {ms})` (frame by frame on the kit's curve, for a chart or a tour glide), `mCurve(x)`, `mRetime(root, ms)` (brings an app's SVG animation to a token duration).

## The kept extras (Jared, Dec 15)

On the same tokens and the same reduced-motion rule:

- **Header brand animation and the app switch**: one cycle, `--m-dur-brand` (3 s, was 7.5 s). The page's content shows from about 30% in (about 0.9 s) and fades in over `--m-dur`, instead of waiting 5.5 s. Off with reduced motion.
- **Each app's sign-in intro**: `--m-dur-intro`. No overshoot: build's animation drew with `cubic-bezier(.5,0,.75,1.25)` until 1.0.37, now the one curve. An app's own intro scales to it (`mRetime(root, mDur('intro'))` for the kit's SVG stills); its exit uses `--m-dur`.
- **Tour glide**: `mTween(..., { ms: mDur('glide') })`.
- **Figures that count up**: `mCountUp`, `--m-dur-count`; a change after the first draw uses `--m-dur`.
- **Build's forecast chart morph**: `mTween(..., { ms: mDur('morph') })`.
- **Figures that fly (Jared, Dec 17; for the next kit version)**: when a card opens or shuts and its headline figures end up in new places, each figure moves from where it was to where it is now, a FLIP: note each figure's position before the change, draw the new layout, put each figure back where it was with a transform, and let it go with `el.animate([{ transform: 'translate(dx, dy)' }, { transform: 'none' }], { duration: mDur(), easing: 'cubic-bezier(.2, 0, 0, 1)' })`. `--m-dur` (200 ms) on `--m-ease`, no delay, no stagger, no overshoot; the lists that appear fade in on the same time (the `m-swap` moment). Instant under reduced motion (`mDur()` is 0, `mReduced()` is true: skip the snapshot too). core's orders card ("today's priorities") is the first user (`flySnap` / `flyRun` in core's `ui.js`); a kit helper (`mFly`) can take it over when a second app wants it.

## What changed in the kit (v1.0.35 candidate)

The kit's chevrons, card border and page fade use the tokens (150 ms and 450 ms became 120 and 200). The header: toast fade-out, menu pop, tooltip, switch timing, and its reduced-motion check now share `mReduced()`. `tokens.css` `--speed` is now 200ms (was 180).
