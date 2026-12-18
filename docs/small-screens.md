# Small screens: the review every app gets

Jared, Dec 15: nothing scrolls sideways, on any device. On a phone or iPad, a heavy table keeps a few columns and each row opens its own page for the rest; on a computer it stays whole. This is the checklist for every app's pages, landing pages and Settings screens, and the kit parts that do it (kit.css, "Small screens").

## Check

1. Open the page at **390** (iPhone), **768** and **1024** (iPad), **1440** and **1920** px wide, in **light and dark**. Open every popup, menu and row page in turn.
2. In the console at each width:
   ```js
   const { fitCheck } = await import('https://umbrella.woolyai.org/kit/v1/fit-check.js'); fitCheck();
   ```
   It lists every box that scrolls sideways (worst first), whether the page itself is too wide, and tap targets under 24 px. In a local demo, import `/kit/v1/fit-check.js` from wherever the demo serves the kit.
3. By eye: nothing cut off mid-word, nothing squeezed, every number readable, the first thing on a phone is the thing the page is for.

Done when `fitCheck()` says "fits" at all five widths and the eye check passes. From 1280 px up the kit steps the page's type up by 15% (docs/scale.md), so a table that fitted at 1280 may now drop a column there: let it (`m-fit`), never scroll it.

## Fix, in this order

1. **A dense table of figures drops columns as it narrows.** Wrap it in `.m-fit`. Mark each cell, header and rows alike:
   - `data-fit="wide"`: shown only when the table is 840 px wide or more, at the root size (52.5rem: it needs 15% more room from 1280 px up) (codes, budgets, history columns);
   - `data-fit="mid"`: shown only at 560 px or more, 35rem (price, goal, a second figure);
   - unmarked: always shown (what the row is, and the one or two figures the page is for).

   A grid table (`.tbl > .tr > .c`) gives its columns in `--cols`, and for narrower widths `--cols-md` and `--cols-sm`, with as many tracks as cells left showing. A `<table>` needs nothing more. The table's own width decides, not the window's, so a table in a popup or half a page narrows the same way.
2. **What a narrow table leaves out goes on the row's own page.** The row's name becomes an `.m-rowlink` (a button or link; the arrow after it says it opens). The page is an `.m-detail`: `.m-detail__back` (returns to the row), a `.m-label` eyebrow, `.m-detail__title`, `.m-detail__sub`, the row's figures in `.m-stats`, then its fields in `.m-detail__fields` (`.m-field`s, one under another). Editing on the page changes the row. Escape goes back too.
   Where the full table shows controls the narrow one hides (a SKU menu, say), give the link `m-only-narrow` and the controls `m-only-wide`.
   In Settings, an app gives a column `fit: 'wide'` or `fit: 'mid'` in its column spec (app-settings.js) and the kit does the rest: the cells are marked, the row's name (its first strong or person column) becomes the link, and the row's page shows every column with the row's Edit and buttons. Unmarked, a table of five or more columns keeps its name, App and last column, makes the narrowest other one mid and the rest wide.
3. **Stacking is only for short lists** (three or four fields a row). `.m-grid` turns each row into label and value under 720 px; give each cell `data-label`. A heavier row (Settings > People: a role and a switch for every app) would stack into a long card per row, so on a phone or iPad it gets its own page instead, as in 1 and 2. On a computer, heavy tables stay whole.
4. **A popup with a table in it** is `.m-dialog--wide`: the whole screen on a phone, scrolling as one.
5. **Names wrap** (`.m-wrap` inside a narrowed `.m-fit`); never cut off with an ellipsis where the name is the point.
6. **Side by side becomes one under another** under 720 px: the page's main thing first, then its list or side menu (`.m-setting` already does this). A side list that opens pages (`.m-rail`, docs/rail.md) is the exception: on a phone it is the list page, and a row opens its page (`.m-detail`) in its place, with `[data-rail-back]` to return.
   Settings is the exception: its side menu becomes one row at the top up to **1200 px**, so on a laptop (1024, 1180) the table gets the full width, stays at 840 px or more and keeps its wide columns. Don't change the 840/560 column points to fix a Settings table.

The kit takes care of touch on its own: buttons, inputs, side menu rows and ticks grow on touch screens, and inputs use 16 px text so iPhones don't zoom in.

## Rules that don't change

Kit classes and `--m-` colours only; labels `.m-label`; mono only for figures and codes; points as `m-tag`; `m-just-added` for something just added or saved. Filters and sorts stay in the column headers: a hidden column's filter goes with it.
