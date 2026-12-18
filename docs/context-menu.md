# Right-click menu: Copy link, Add a comment, Open in new tab (kit, for 1.0.44)

Jared, Dec 17: "a custom right click for copying a link or adding a comment". A right-click (or the context-menu key, or Shift+F10, or a long press on a phone) on a record or a card opens a small menu of the kit's own. See it in `docs/tips-ctx-demo.html` (`node scripts/serve.mjs`, then http://localhost:5177/docs/tips-ctx-demo.html).

| Item | Is | Where it shows |
|---|---|---|
| Copy link | the address the page's `bindShare` gives that one spot, copied the way the link icon copies (the same honest toast: "Link copied. It opens Green Leaf." only when it was copied, else the link to copy by hand) | the spot has `data-rec`, `data-open` or `data-pin` |
| Add a comment | the comment drawer for that record, with the new-thread box focused | the spot holds a comment button (`public/comments.js`), the button is shown, the page loaded comments, and it is not View as (read only) |
| Open in new tab | the same address, opened in a new tab (`noopener`) | the same spots as Copy link |

A menu with nothing to offer is not opened: the browser's menu stays.

Where right-click is the only way in, the app draws the comment button **quiet** (`docs/comments.md` "A count, not a button"): nothing shows with no open thread, a small muted count with one, and Add a comment still finds the record.

## The API: none to call

The header already loads `public/context-menu.js` (it is imported from `header.js`), and **nothing happens until the app marks a spot**. The marks are the words `bindShare` already reads and the comment button already draws, so an app that has done the link grabber needs one attribute per row or card:

```html
<tr data-rec="store:C010447" tabindex="0"> ... </tr>        <!-- the record this row is: Copy link names it alone -->
<div class="m-card" data-pin="goal-card"> ... </div>         <!-- a spot to light on this page (the same data-pin the comment pins use) -->
<li data-open="so:SO123"> ... </li>                          <!-- what opening it shows -->
```

Why automatic, and not `bindContextMenu({ share, comments })`: a call per app would repeat what the page already says (which records it has, which it can comment on) and could drift from it. The attributes are the same ones the address and the comment pin use, so one mark does all three, and an app that never marks anything is untouched. `bindContextMenu(doc, win)` is exported from `public/context-menu.js` for a page without the header; it returns its undo.

- The spot is the first thing up from the click that carries `data-rec`, `data-open` or `data-pin`, or holds its own comment button (the first one whose nearest row or card is the spot, so a card of rows does not take its rows' buttons).
- Copy link on a **record** (`data-rec`, `data-open`) names it alone (`#rec=store:C010447`): not the page's filters or tab. On a **pin** it is the page's own view plus `pin=` (so the page reads the same way, and the spot lights). `src/share.js`: `viewForTarget`, `shareAddress`; `shareLink(bar, { target })` is the link icon's copy for a spot. The page's `said` line is added to the toast, as for the icon.
- Add a comment uses what the comment button says (`data-app`, `data-kind`, `data-id`, `data-label`, `data-m-pin`), through `window.mammoth.comments.open` (registered by `comments.js`, with `readOnly()` for View as). The menu's head is that label. Rows with no button (the rail's, which are themselves buttons) get Copy link and Open in new tab only; their comment button belongs on the row's own page.

## Where the browser's menu stays

On a text field, `select`, `video`, `audio` or an editable area; on a link inside the record (the browser's Open link in new tab, Copy link address are what the person wants there; a link that is itself the record, with `data-rec`, gets our menu); on selected text; on anything inside `data-native-menu`; where the app has already called `preventDefault` on `contextmenu`; and **always with Shift held**.

## Keyboard

The context-menu key or Shift+F10 on a focused record (a row needs `tabindex="0"`, or be a button or link) opens it at the record; focus goes to the first item. Down, Up (they wrap), Home, End; a letter jumps to the next item that starts with it; Enter or Space picks; Escape closes and **focus returns to the record**; Tab closes. The items are `button role="menuitem"` inside `role="menu"`, named by the record.

## Phones

A long press (500 ms, a finger that moves more than 10 px is a scroll) opens it at the finger; the click that follows is swallowed, and the browser's own long-press menu is held back for these spots (`-webkit-touch-callout: none`; not tried on an iPhone). Items are 44 px tall. A tap outside, a scroll, a resize or Escape closes it.

## Looks and motion

`.m-ctx` in kit.css "Context menu": the card's colours, border and shadow, a mono label for the head, items with a line between and an inset navy ring for focus and hover. It uses `.m-pop` (the menu pop, 120 ms, instant closing and under reduced motion): no new animation. It is a `popover="manual"` so it sits above a modal dialog, and it is placed inside the open `dialog` when the spot is in one (a modal makes the rest of the page inert). It opens down and right of the point, flips up or left where that does not fit, and is held inside the screen with a 6 px margin; it never adds a scrollbar.

## What an app does

1. Mark each row or card that has an address: `data-rec`, `data-open` or `data-pin` (the same words as `bindShare`'s `read`).
2. Make sure comment buttons (`commentButton`, `commentButtons`) are on the rows that have threads.
3. Opt out anywhere with `data-native-menu`.

The rail marks a row for you: give an item `rec: 'store:C1001'` and its row gets `data-rec` (`docs/rail.md`).

## Swap list

| App | Marks |
|---|---|
| core | store rows and store pages (`data-rec="store:<id>"`), SO rows (`data-open="so:<so>"`), dashboard cards (`data-pin`), the rail's `rec` |
| survey | the rail's store rows (`rec: 'store:<id>'`) |
| build, ecomm, leads, spiff | rows and cards as their `bindShare` reads them (`rec` / `open` / `pin`) |

No app changes in this version of the kit.

## Checking it

`npm test` (`test/context-menu.test.js`: what is a spot, the items, the keys, the placement, the long press; `test/share.test.js`: the address of a spot and its toast). In a browser: right-click a marked row, a field and plain text; Shift+right-click; the context-menu key and Shift+F10, then Down, Enter and Escape; a long press on a phone width with touch; in light and dark at 390 and 1440; open one inside a dialog; the corner of the screen.
