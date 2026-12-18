# Scale: one root size and one page width for every app

Jared, Dec 18: on a wide screen the pages were held to a narrow column and the type was too small at 100% (core had to be read at 110 to 125% zoom). The kit now steps both up from 1280 px wide, for every app at once.

## What the kit sets (kit.css, "scale")

| Token | Under 1280 px | From 1280 px | Does |
|---|---|---|---|
| `--m-type` | 1 | 1.15 | `html` font-size is `calc(100% * var(--m-type))`: 16px becomes 18.4px |
| `--m-max` | 1880px | 1880px | the page's widest: `--container` is this, so `.container` fills a 1440 to 1920 px window |
| `--m-gutter` | `clamp(1rem, 2.2vw, 2.25rem)` | same | the page's side space: `--gutter` is this (16px on a phone) |

`html:root` sets `--container` and `--gutter`, so they win over an app's own `:root` (core, build, spiff, survey each had their own): no app edit moves the width. Phones and iPads (under 1280 px) are exactly as they were.

## What an app does to follow the type

Size in rem, not px: 16px is 1rem, so 11px is `.6875rem`, 12px `.75rem`, 13px `.8125rem`, 14px `.875rem`, 15px `.9375rem`. At 1.15 they read 12.7, 13.8, 15, 16.1 and 17.3 px. The same goes for padding, gaps, widths and heights, so the page grows as one, as browser zoom does: `audits/scale/scale-codemod.mjs [--space] <css files>` does it for a stylesheet (type; `--space` adds spacing and widths). tokens.css's `--text-*`, `--space-*` and `--header-h` are already rem, so what uses them follows without an edit.

Stays px: borders and lines of 1 to 2 px, tap targets (24 and 44 px: a finger is not a type size), media queries (they read the window, not the type), custom properties an app set itself, SVG width and height attributes, and email (it has no kit).

A width that decides whether columns show is a rem too: `@container m-fit (width < 52.5rem)` is 840 px at 1, 966 px at 1.15, because the same table needs 15% more room. JS that compares a width with 560, 840 or 1100 (`FIT_AT` in src/fit.js) must multiply by `parseFloat(getComputedStyle(document.documentElement).fontSize) / 16`.

## Writing a new screen

1. **Page width:** wrap the page in `.container` (or the app's equivalent: `max-width: var(--container); padding-inline: var(--gutter)`). Never write a pixel max-width for the page; a deliberately narrow reading column is `calc(var(--narrow) + 2 * var(--gutter))` with `--narrow: 47.5rem`, and a card or dialog that must stay a fixed size writes it in rem (`max-width: 30rem`), not px.
2. **Type and space in rem:** `font-size: .875rem`, `padding: .75rem 1rem`, `gap: .5rem`, `width: 12rem`. Divide the old px by 16 (`audits/scale/scale-codemod.mjs --space file.css` does a whole stylesheet). Never `font-size: 14px`. Use the kit's tokens where they exist (`var(--text-sm)`, `var(--space-3)` from tokens.css, `--m-*` from kit.css): they are rem already.
3. **Stays px:** borders and lines of 1 to 2 px, shadows, tap targets (24 and 44 px), media queries (`@media (min-width: 720px)` reads the window; the phone line stays 720 px), icon `width`/`height` attributes.
4. **Container queries are rem** (`@container (width < 52.5rem)`): a table or card needs more room for bigger type, so its breakpoints grow with it.
5. **Never set the root size yourself.** `--m-type` is the one knob (1 under 1280 px, 1.15 from 1280 px, in kit.css). Do not add `html { font-size }` in an app; do not use `zoom`.
6. **In JS and TSX:** an inline size is rem too (`fontSize: '.875rem'`, not `14` or `'14px'`). A width read from the page for a decision is read at the root size: `px / parseFloat(getComputedStyle(document.documentElement).fontSize)` gives rem.

## Check

`fitCheck()` at 390, 768, 1024, 1440 and 1920 (docs/small-screens.md), light and dark. Nothing scrolls sideways; a table that is now too narrow drops its columns with `m-fit`, never `overflow-x`.
