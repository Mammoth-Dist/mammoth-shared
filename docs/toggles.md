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

## Where it is used (Dec 16)

core: the page's view switch, the leaders' period, Core / Total, the matrix measure and view, the slot filter, the rep and leadership settings. build: the chart / table switch and the window presets. The account menu's Theme. A new one: copy `m-seg`, don't build a new look; check it in dark and light at 390 px with `fitCheck()`.
