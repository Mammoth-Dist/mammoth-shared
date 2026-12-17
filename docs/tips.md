# Tooltips: one card (Dec 16)

Jared: "slightly more detailed and attractive", and "more attractive, rather than just a text box". Every kit tooltip is now one small card, `.m-tip`: the card's colours and border, a little shadow, a pointer toward what it explains, 120 ms `.m-pop` (instant under reduced motion). No new colours; light and dark both come from the `--m-` variables. See it in `docs/tips-demo.html` (`node scripts/serve.mjs`, then http://localhost:5177/docs/tips-demo.html; `?theme=dark`).

## What the card holds (all optional)

| Part | Class | Is |
|---|---|---|
| head | `.m-tip__head.m-label` | a small label: what this is |
| main line | `.m-tip__body` | the words |
| rows | `.m-tip__rows` > `.m-tip__row` (`dt`, `dd.m-tip__v`) | label left, value right in mono (numbers, times); tone `pos`, `late`, `neg`, `muted` colours the value |
| status | `.m-tip__status` + `.m-tip__dot--pos/late/neg/muted` | a dot and a word: where it stands |
| link | `.m-tip__link` | a footer strip, with an arrow |

Placement (`place()` in `public/info.js`): above the thing if it fits, else below, else the side with more room; centred and held inside the screen sideways with the pointer still over the thing; a tip taller than the screen starts at the top. Width: up to 300 px (never wider than the screen).

Keyboard and touch: hover, keyboard focus or a tap opens it; a second tap, Escape, a scroll that moves it or a tap elsewhere closes it. A tip with a link is `role="dialog"` (others `role="tooltip"`), and the pointer can move into it (it waits 140 ms before it goes); Tab from the i goes to the link, Escape returns to the i.

## One system (Dec 17, for 1.0.44)

Jared: "review tooltips throughout to ensure they are nicely styled like the data chip tooltip". Every tooltip an app can write now draws as the same card, from the one engine in `public/info.js` (the header loads it everywhere):

| You write | The card | Wait |
|---|---|---|
| `info(...)` / `data-m-info` (the italic i) | rich or plain, opened by click, tap, hover or focus | hover and focus at once (as before) |
| `data-tip="words"` on anything | one plain card, `role="tooltip"`; the same attribute the day bars and the comment button used to draw with CSS `::after` (those CSS cards are gone) | 400 ms on hover, at once on keyboard focus (`:focus-visible`) |
| `title="words"` on anything in the page | the browser's box is replaced: the first time a person hovers or focuses it the engine moves `title` to `data-tip` and shows the card (`upgradeTitle`) | as `data-tip` |
| `data-tip-cut` with `data-tip` | the card only when the text is cut short (an ellipsis); the way a name or SKU in a narrow cell says the rest | as `data-tip` |

What the upgrade does and leaves alone:
- **Screen readers.** A `title` on a button or icon that has no name becomes its `aria-label`; one that already has a name or text becomes its description (`aria-describedby`, a hidden copy in `#m-tip-descs`, or `aria-description`). Nothing a person could hear before is lost; a tip that is open points `aria-describedby` at its card for the i.
- **Left to the browser.** Form fields (`input`, `textarea`, `select`, `option`), `iframe`, `object`, `embed`, SVG (its `<title>` is not a `title` attribute), the browser's own elements, an empty `title` (it stops a parent's tip, as ever), and anything in `data-native-title`.
- **Touch.** A phone has no hover, so `title` gets no card there (the browser has none either). A tap shows a `data-tip` on something that does nothing else (a bar, a label); on anything that opens or presses, the tap does its job. Words that matter on a phone belong in `info()` or in the page.
- **Reduced motion, themes, edges.** The card is `.m-tip` with `.m-pop` (instant under reduced motion), the card's variables in light and dark, `place()` above, below or beside and held inside the screen, so it cannot widen a page. It is a `popover="manual"`, so it shows above a modal dialog (and sits inside the open `dialog` so the dialog's focus rules hold).
- **The old engine in core.** A page that bundled the 1.0.37 `info.js` installs first; the new copy sees `window.__mammothInfo` and only adds the `data-tip` and `title` half.
- **An app's own tooltip engine** (build's and ecomm's `tipInit`, `#appTip`): the kit leaves `data-tip` to it (`ownEngine()`: a `#appTip` on the page, or `<html data-own-tips>`). A `title` there still moves, to `data-m-title`, so the kit's card shows it. Retire the app's engine page by page (`audits/tooltips.md`).
- **Playwright and CSS selectors on `[title]`** see the words as `data-tip` after the first hover.

`docs/tips-ctx-demo.html` shows a native title before and after.

## info() (`src/info.js`)

```js
info('words')                                   // as ever: a plain string, now drawn as the card
info({ head: 'Points', body: 'What a store earns.',
       rows: [{ label: 'Rate', value: '2 pts / $100' }, { label: 'This order', value: '+50 pts', tone: 'pos' }],
       status: { tone: 'pos', text: 'Counts toward December' },
       link: { label: 'How points work', href: '/help' } })
```
The words also sit in `data-m-info` (and the aria-label), the card as JSON in `data-m-tip`. Any element can carry `data-m-info` (and `data-m-tip`). Links go only to this site, a page, a `#` or an `http(s)` address.

## The data chip

`dataTip()` (`src/info.js`) builds its card: head (`data-source`, else "<app> data"), "Updated 2 h ago", rows (Loaded or Last loaded, in the person's zone, Pacific by default; Next run; Sources; With problems), the status (Current, Late, Failed), and a "Data health" link for anyone who can open it. Apps send the header `data-loaded` and `data-state` today, so that is what it shows. `data-next` (ISO time of the next run), `data-source`, `data-sources` and `data-problems` (counts) are optional: an app that sets them gets those lines; without them they are left out. The card is rebuilt as the pointer or focus reaches the chip, so "2 h ago" is true when read.

## Every tooltip in the kit

| Where | Now |
|---|---|
| Header data chip (`header.js`) | the card above |
| `info()` / `data-m-info` (`info.js`) | the card |
| Header icon names (`.tip`, in the header's shadow root) | the same card, one line, with the pointer |
| `.m-tip` with `kbd` (key hints) | the same card |
| Day bars in Settings (`.m-vday`, `data-tip`), the comment button (`.m-cmt-btn`, `data-tip`) | the card (until 1.0.43 each drew its own CSS card) |
| `data-tip="..."` anywhere | the card (see One system) |
| `title="..."` on buttons, tiles, chips, column menus | the card, after the first hover or focus (Dec 17); form fields, iframes, SVG and `data-native-title` keep the browser's own |
| Right-click menu (`.m-ctx`, `docs/context-menu.md`) | not a tooltip: a small menu in the same card colours |
| Tour card (`tour.js`) | its own black card, not a tooltip; left alone |

The card went into 1.0.37; one system for `data-tip` and `title` is for 1.0.44.
