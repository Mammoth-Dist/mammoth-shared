# Rail: a side list with search and groups that folds away

Jared, Dec 16: core's store list, as a kit piece. survey uses it first for a rep's stores; core moves onto it later. See it in `docs/rail-demo.html` (`node scripts/serve.mjs`, then http://localhost:5177/docs/rail-demo.html).

## Use it

The app draws the shell, the kit fills the aside:

```html
<div class="m-railed">
  <div class="m-railed__main"> the open row's page; on a phone it holds a [data-rail-back] button </div>
  <aside class="m-rail"></aside>
</div>
```
```js
import { railMount } from 'https://umbrella.woolyai.org/kit/v1/rail.js';   // or '@mammoth/shared/rail-ui' in a build
const rail = railMount(document.querySelector('.m-rail'), {
  app: 'survey', title: 'stores', noun: ['store', 'stores'],
  items: [{ id: '1001', name: 'Green Leaf', detail: 'Ventura, 3 of 8 answered', tag: 'C4', done: false, rec: 'store:C1001' }],   // rec (optional) is the row's data-rec: the right-click menu's Copy link (docs/context-menu.md); href (optional) is an address of its own instead
  current: '1001', onOpen: (item) => go(item.id),
});
rail.set({ items, current });   // after the data changed: the search, the scroll and the focus stay
```
The page draws the same way every time: call `railMount` again after a full redraw (`innerHTML`) and the search and scroll are put back.

**Items** (`src/rail.js`): `id`, `name` (wraps, never cut off), `detail` (small line; `detailHtml` for your own escaped markup), `tag` (`'C4'` or `{ text, tone }`, tone `ok`, `late`, `bad`, `navy`, `state`), `done` (true draws the check; **false keeps its place** so tags line up, leave it out where no row has the idea), `group` (rows with the same group sit together under a head with a count; a row with no group stands alone), `keys` (more words the search finds, not drawn).

**Options**: `app` (required), `id` (a second rail in one app), `title`, `noun`, `words` (every word it says), `groupOrder: ['C4', 'C3']`, `groupMeta: (group, items) => '3 done'` (a small line on a head), `onOpen(item, { via })`, `onBack()`, `onFold(folded)`, `folded` (the first visit's choice), `remember: false` (start as `folded` every visit, as core does), `page` (on a phone, whether the row's page shows), `query`, `search: false`.

**Returns** `set({ items, current, q })`, `fold(on)`, `focus()` (the search; opens a folded rail), `justAdded(id)` (lights a row you just saved, `m-just-added`), `page(open)`, `back()`, `destroy()`, `folded`, `query`.

Order is the app's: the rail never sorts. A group sits where its first row is, as core's does. Search: every word typed must be in a row's name, detail, group, tag or keys (case and accents ignored).

## The keyboard

Up and Down move between the search and the rows (Down from the search lands on the open row), Home, End, PageUp, PageDown on a row, Enter opens (from the search: the first match), `/` goes to the search from anywhere on the page (and opens a folded rail), Escape clears the search, and with nothing to clear leaves the search for the open row. The rows are one tab stop: Tab goes through the rail in three stops, the fold, the search, the rows.

## Folded

The head's arrow folds it to a 40 px strip with the list's name down it; the strip opens it. It is remembered per app in localStorage (`mammoth-rail:<app>[:<id>]`); a first visit takes `folded`. The fold is the kit's card grow, sideways: `--m-dur` (200 ms) on the one curve, content fading in `--m-dur-fast`; instant for reduced motion (motion.md, moment 2). A folded panel is `visibility: hidden`, so the keyboard skips it.

## Phone and iPad (small-screens.md)

- 1024 px and under (an iPad): the rail is 260 px, not 300, and the page keeps its room; fold it for more.
- 720 px and under (a phone): **the rail is the list page.** It fills the width, the search sticks to the top, the fold is gone, and the open row's page is hidden. Picking a row opens its page (`.m-railed[data-page]`, an `.m-detail`: `.m-detail__back` first, then the row) in place of the list, sliding in `m-detail--in` for 200 ms; `[data-rail-back]`, or Escape, returns to the list with the row focused, the list sliding back. `[data-rail-back]` shows only on a phone. Say `page: true` when you draw the row's page on a phone (from the address, say), or leave it out to start at the list. Nothing scrolls sideways; check at 390, 768, 1024 and 1440 with `fitCheck()`.
- A rail beside a page that has no row page to open (a dashboard) is not what this is: on a phone the page is hidden until a row is picked.

## Classes (kit.css, "Rail")

`.m-railed` (`--left` puts the rail on the left; default right, as core has it), `.m-railed__main`, `.m-rail` (`--folded`), `.m-rail__panel`, `__head`, `__title`, `__count`, `__fold`, `__tools`, `__search`, `__kbd`, `__list` (the thin kit scrollbar), `__ghead` with `__gname`, `__gcount`, `__gmeta`, `__row` (`aria-current="true"` is the open one), `__text`, `__name`, `__detail`, `__done`, `__none`, `__strip`, `__arrow`, `__stripname`. `--m-rail-w` (300 px) and `--m-rail-top` (16 px, where it sticks; an app with a frozen bar sets more) are the two knobs. Kit colours only: the open row is the Settings menu's navy bar and tint, a tag is `m-tag`, the check is `--m-ok`.

## Moving core onto it later

core's `storeRail` groups by parent chain (`group: chain` only where a chain has more than one store, `groupMeta` for "3 open"), ranks by `startHere`, filters by tier with its own control (keep it above the rail, or give the tier as a `group`), and puts flags in the detail line (`detailHtml`). Its "starts folded, every visit" is `folded: true, remember: false`. Do that in core's own branch.
