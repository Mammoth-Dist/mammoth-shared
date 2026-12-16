# Toggles: one look

Jared, Dec 16 (for kit 1.0.42): every control that picks one of a few views, periods or modes looks the same in every app. It is core's page view switch (three small icons, the one on in ink with a line under it) as a kit class, `m-seg`. It replaces the boxed switches with a filled segment (core `.seg`, build `.viewsw`, the account menu's theme, the kit's old `.m-levels`).

## The look

- No box and no fill. Words or icons side by side, 12 px apart (icons 2 px).
- Labels in mono capitals, small (11 px, 500, .1em), the `.m-label` voice. A count goes after the word in `.m-seg__n` (mono figures).
- The one that is on: `--m-ink` with a 2 px line under it. The others: `--m-muted`; `--m-ink` when pointed at or focused.
- 24 px to tap (an icon 28 px square), 44 px on a touch screen. Focus is the kit's ring.
- Motion: only the colour and the line changing, `--m-dur-fast` (120 ms). Nothing slides. Instant under reduced motion.

## Markup

```html
<span class="m-seg" role="group" aria-label="Leaders over">
  <button type="button" aria-pressed="true" data-act="board-days" data-v="30">This month</button>
  <button type="button" aria-pressed="false" data-act="board-days" data-v="7">7 days</button>
</span>
```

- Any `<span>` or `<div>` with `class="m-seg"` and `role="group"` and a name; each choice a `<button type="button">` with `aria-pressed` (or `role="tab"` with `aria-selected` inside `role="tablist"`). Radios (`role="radio"`, `aria-checked`) are not styled: use `aria-pressed`.
- Icons: add `m-seg--icon`, an `aria-label` and a `title` on each button (the kit's `detailSwitch()` in `@mammoth/shared/icons` draws core's three levels this way).
- A phone's full-width row: add `m-seg--fill` (every segment an equal share, each with its own line).
- Counts: `<button ...>Lost <span class="m-seg__n">-12</span></button>`.
- It wraps when it has to (`flex-wrap`), and never scrolls sideways. A group of more than about five or six choices, or long ones, is a select (`.m-input`) or a column header's menu, not a toggle.

## What it is not

- **An on / off switch** is `.m-switch` (or the app's own switch), a thing that is on or off. It stays as it is.
- **A tab bar** (the header's tabs, an app's screens, Settings' groups) is navigation: links or tabs along a rule, 13 px sans, the open one ink with a line under it. Left as it is. The toggle is the small, mono one that changes how the thing under it is shown.
- **A filter chip** (several can be on, or one of a long list), a **card you press** to filter (`m-tile`), a **day chip** (`m-day`), a **sort** in a column menu. They keep their own looks.

## The audit (Dec 16): what was a toggle, and what is now `m-seg`

Origin/main of each repo at v1.0.40 (core: the `unapproved-icon` branch). "Was" is the old class and look.

| App | Count | What (was) | Now |
|---|---|---|---|
| kit | 2 | the detail switch `detailSwitch()` (`.m-levels`: boxed, filled); the account menu's Theme (`.menu .seg`: boxed, filled) | `m-seg m-seg--icon`; `.seg` copied into header.js (a shadow root) |
| umbrella | 0 | its pages are the kit's; the switches on them are `.m-switch` (on / off) | nothing to change |
| core | 17 | `.seg` (2 px frame, filled when on) in 15 places: the leaders' period (delta Dec / 7 days), matrix measure, slots (all / lost / filled), under the matrix, customer tier, counts for (2), measure and show (the worksheet), which goal (2), the add dialog's kind, and four on core's own Settings (priority, email mode, fills action, tier rule: unreachable with umbrella on); `.qtoggle` (Core / Total); `.vswitch` (the page's view switch) | `m-seg` (tier: `m-seg--fill`; the view switch: `m-seg--icon`); `.seg`, `.qtoggle`, `.vswitch` gone |
| build | 6 | `.viewsw` (1 px frame, filled): chart / table, the days and the grain (stock coverage), build for, the forecast's months, the KPI dates | `m-seg`; the prototype keeps a copy of the rules (it has no kit.css) |
| ecomm | 12 | `SubTabs` pills (`.subtab`, filled; 3 screens), the to-do platform tabs, to-do show (2), lines show (3), catalog branch and state, catalog work kinds, brand state, whose paragraph, strain brand, preview platform (`.chan`), photo state: chips and pills, filled | `m-seg`; the demo keeps a copy (no kit.css) |
| leads | 1 | `FilterSeg` (`.uf__seg`, `.ufb`: boxed, blue-tinted; nothing draws it today) | `m-seg` |
| spiff | 0 | a `.seg` rule nothing used | the rule is deleted |
| survey | 0 | `.choice` buttons are answers to a question, not a toggle | nothing to change |

Kept as they are, and why:

- **Tab bars**: the header's tabs (every app), core's admin groups, build's item, promo and event tabs (`.tab`) and brand tabs (`.ufb` in find), ecomm's `Tabs`, leads' kind tabs (`.ktab`) and phone column strip, Settings' groups. Navigation along a rule, already ink with a line.
- **On / off switches**: `.m-switch`, core's `.switch`, build's theme switch, leads' `FilterToggle`, ecomm's `uact`. Role switches stay.
- **Chips that can be several at once, or a long list**: build's facets, sort, brand and talk filters, ecomm's name pattern, brand and lane sets, leads' loss reasons (press again to clear). A group of five or more exclusive chips could be a select instead; a call for Jared.
- **Cards you press** (`m-tile`, ecomm and build `.stat`, `.bopt`, `.pickrow`), **`.m-day`**, a column menu's sorts, build's chart legend (`.fc-key`, a series on or off).
