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
| Day bars in Settings (`.m-vday`, `data-tip`) | the card's colours and border |
| `title="..."` on buttons, tiles, chips, column menus | the browser's own tooltip; it can't be styled. Where the words matter, use `data-m-info` (or `info()`) instead |
| Tour card (`tour.js`) | its own black card, not a tooltip; left alone |

For 1.0.38, or merged into 1.0.37 (another branch is preparing it).
