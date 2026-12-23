# Comments: the kit's half

Jared, Dec 16 (`audits/links-and-comments.md`, "Jared's decisions"): a thread is on a **record** (a store, a lead, a SKU, an order, a rep) with an optional **pin** (a spot on it); umbrella stores every app's comments in one place; whoever can see the record sees its comments; the kit shows them as a **count button with a badge**, the kit's **drawer**, and a **"my threads" page**. Build's thread rules are the template (replies, resolve and open again, edit and delete your own, 4,000 characters, plain text, `@Name`).

umbrella's half (the routes, the rules, the can-see ask) is in umbrella's `docs/comments.md`. This file is what an app does to show them. **For a later kit version** (after 1.0.41 tours and the 1.0.42 branches); `package.json` stays at 1.0.40 until then.

Files: `public/comments.js` (the page half: calls umbrella, draws, wires events), `src/comments.js` (plain data in, text out: tested in `test/comments.test.js`), `kit.css` "Comments", the account menu's "My threads" row in `public/header.js`.

## A comment button on a record

```js
import { commentButton, commentButtons, buttonHtml } from 'https://umbrella.woolyai.org/kit/v1/comments.js';

commentButton(cell, { app: 'core', kind: 'store', id: 'C010447', label: 'Green Leaf' });   // draws the button inside `cell`
commentButton(existingButton, { app: 'core', kind: 'so', id: 'SO123', label: 'SO 123', pin: 'line-4' });   // or turns your own <button> into one

// or put the markup in the HTML you draw, then wire a whole region at once (a redraw does it again):
row.innerHTML = `... ${buttonHtml({ app: 'core', kind: 'store', id, label: name })}`;
commentButtons(tableBody);
```

- `kind` is lower case (`store`, `so`, `rep-month`, `lead`, `product`, `task`, `item`...), `id` is as the app names it (`C010447`), `label` is what the record is called (kept with the thread for when it is renamed or gone). `pin` is optional: the spot on the record (below).
- Every button on the page asks umbrella **together**: one `POST /api/comments/counts` for each app and kind, however many buttons, in the same turn. A page that redraws its buttons gets the last counts at once and asks again.
- A button stays **hidden until umbrella says this person may see the record** (zeros too: the answer lists every record they may see). So an app that has not answered the can-see ask yet shows no buttons to anyone but Sales Ops, and a rep never sees a button on another rep's store.
- The badge counts **open threads**; it is quiet (a navy outline) for open threads and **filled and marked "@"** when one of them names the person. Nothing is drawn at zero. The tooltip card says "2 open threads, 1 naming you"; the button's name for a screen reader says it too. Resolved threads are in the drawer ("show 1 resolved").
- Pressing any `[data-m-comment]` button opens the drawer, whoever drew it. `refreshCounts()` asks again (it also runs after every write, anywhere on the page, and on `mammoth:comments`, which the drawer sends on `document` with `{ app, kind, id, thread }`).
- Size: 28 px (44 on a touch screen), `all: unset`, so put it where an icon button goes: a card's head, a row's last cell. Colours are `--m-` only.

## A count, not a button (1.0.45, Jared Dec 17)

Where the right-click menu is the way in ("Add a comment", `docs/context-menu.md`), an app draws the button **quiet**: `buttonHtml({ app, kind, id, label, quiet: true })` or `commentButton(el, { ..., quiet: true })`. It is the same button: asked for with the page's other counts, hidden until umbrella says this person may see the record, and Pressing it opens the drawer. But with no open thread it is **not drawn** (`display: none`, not `hidden`, so the menu still sees the record and offers Add a comment), and with one it is a small muted comment icon and the number (filled, with "@", when one names the person), 20 px tall. Nothing shows where there are no comments. `.m-cmt-btn--quiet`, `data-m-quiet`.

## The drawer

`openThreads({ app, kind, id, label, pin?, href?, focus?, from?, compose? })` (`href`: the address a new thread keeps, the record's own; the page's when left out) opens the kit's `<dialog class="m-drawer m-cmt">` (the kit's slide, 200 ms; instant for reduced motion) on the record's threads: each with its comments, **reply**, **resolve** or **open again**, **edit** and **delete** on your own (an admin deletes anyone's: umbrella says which, in `can`), a new-thread box under the list, resolved threads folded behind "show N resolved", and older ones (untouched six months) behind "Show them". Writing:

- `@` opens the **picker** (umbrella's people: on the list, active, Sales Ops or in this app and not switched off; never yourself). Up and Down, Enter or Tab picks, Escape closes it; the name goes in as `@Name ` and is sent as an address. Naming someone who cannot see the record is refused by umbrella (409), and the drawer says so and keeps what was typed.
- Ctrl or Cmd + Enter sends; Escape cancels a reply or an edit (and closes the drawer from the new-thread box). What was typed and not sent is kept while the page lives, per record.
- A thread says who it names ("names you"), who resolved it and when. A new comment lights with the kit's `m-just-added` where it sits. The drawer asks again every 30 seconds while it is open; the bell is the quick way to hear.
- Errors are said inside the drawer (the toast would sit under the dimmed page). A person named gets a bell line, and an email only if their switch and umbrella's mode allow: "Emailed Maya." or "Saved. The email to Maya did not go: why." says what became of it.

Also registered as `window.mammoth.comments = { open: openThreads, readOnly(), may(record, beside), linked(thread) }` (1.0.44; `may` and `linked` 1.0.52) so other kit code can open the drawer without importing this file: the right-click menu's "Add a comment" (`docs/context-menu.md`) does, with `compose: true` (the new-thread box is focused) and `readOnly()` true while View as is on.

## Pins: the spot on a record

A pin is the link grabber's view-state key: text (up to 200 characters), or a small object with a `pin` (or `id`, `key`) text. Give the card, row or cell it points at `data-pin="<key>"`:

```html
<div class="m-card" data-pin="goal-card"> ... </div>
```

- A thread started from a button that has a `pin` carries it; its drawer row shows **Show the spot**.
- **Show the spot** closes the drawer, goes to the thread's link (`spotPlan()`: the same page glows at once; the same page with another view sets the hash first; another page loads it), then `pinTo(key)` lights the element with `mJustAdded` (the kit's approved glow) and scrolls it into view, waiting up to a few seconds for a page that is still drawing. Another site gets `?mpin=<key>` (its storage can't be read from here); the page that arrives takes it out of the address again. The thread's own `c=` is left out so arriving does not open the thread over the spot.
- `pinTo(pin, { wait })` is exported: the link grabber's `apply` can call it for a `pin` word.

## Links, the bell and the address

A thread's link ends `c=<id>` in its hash (`#team&rep=drew&c=12`). A page that loads `comments.js`:

- opens the thread in the drawer when its address has `c=` (on load and on `hashchange`), by asking `GET /api/comments/thread?id=` (umbrella 404s a thread whose record the person cannot see: "That comment isn't here..."),
- opens a **bell line** that points at a thread of this site in place (the capture listener on the header's bell menu; the header closes its menu itself). A line that points at another app loads that app's page, which opens it the same way. So **every app that has comment buttons loads `comments.js`**, and an app's router must leave an unknown `c=` word in the hash alone.
- `openThread(id)` opens it from code (once, however many ask).
- opens it **whichever loads first** (1.0.52). `bindShare` clears the link's words once it has read them, so it hands the thread over first: to `window.mammoth.comments.linked`, or to `window.mammoth.thread` for comments.js to pick up as it loads (within 30 seconds). The header does the same as the page begins, for apps that built an older `bindShare` in. build's old links (`#at=...&c=7`) carry build's own numbers and are left to build (`arrivingThread`).

## View as

`commentsViewAs('Drew Cavanagh')` while the page shows someone else's screen, `commentsViewAs(null)` to leave. Every call to umbrella then carries the header `x-view-as` (umbrella refuses every write while it is sent and answers `viewing: true`), the drawer says "Viewing as Drew Cavanagh: comments are read only." and draws no box, reply, resolve, edit or delete (the spot button stays), and an open drawer redraws. Reads are always as the person **signed in**, never as the person viewed: counts and "naming you" are theirs. A page can also pass `viewAs` to `openThreads`. If umbrella says `viewing: true` for another reason, the drawer is read only too.

## My threads

```js
import { threadsPage } from 'https://umbrella.woolyai.org/kit/v1/comments.js';
const page = threadsPage(document.getElementById('threads'), { app: 'umbrella' });   // { reload(), show(id), destroy() }
```

Every thread the person wrote in or was named in (`GET /api/comments/mine`), on the kit's rail (`docs/rail.md`): search over the words, groups by app with "N naming you", a check on resolved ones, a "names you" tag, the open thread beside it with its own reply and resolve. **Open, resolved and named-you filters are in the column heads** (State, Naming you, App: the kit's column menu, `colmenu.js`, ticked values and Apply), opening on the open threads; "N of M" and "clear filters" sit with them. On a phone (720 px and under) the rail is the list and the thread is the row's own page (`m-detail`, a back button). `#c=<id>` in the address opens a thread (and shows it past the filters); selecting one keeps it there. umbrella serves it at `/threads` (the account menu's "My threads" row and Ctrl K both go there).

## What each app answers: the can-see contract

umbrella asks the record's app who may see it, signed with the app key, before it reads or writes a thing (umbrella `docs/comments.md` has the whole contract; this is what the app has to do):

```
POST <app>/api/umbrella/can-see      x-umbrella-key: <appKey(UMBRELLA_SECRET, app)>
{ "email": "maya@mammoth.org", "kind": "store", "ids": ["C010447", "C010448"] }
-> 200 { "ids": ["C010447"] }        the ids that person can see: a subset of what was asked
```

Check the key with `checkAppKey(header, secret, app)` (401 if wrong). Decide as the app's own screens decide for that person, with the same code (core's book for a rep, the team for a director, everything for admin and leadership; survey's `mine()`; ecomm's publishers only the tasks in their lanes). A person or a `kind` it doesn't know: `{ "ids": [] }`, never an error. Up to 200 ids a call, answered in a second or two. **Until an app answers (404), only Sales Ops see its records' comments**, so an app turns the buttons on for everyone by answering this route.

## An app adds comments in four steps

1. Answer `POST /api/umbrella/can-see` for the kinds it has, **for Sales Ops as well** (1.0.52): the right-click menu asks with `ask: true`, so a kind or id the app leaves out gets no Add a comment from anyone.
2. Load `comments.js` and draw a button on each record (a card's head, a row's last cell): `commentButton(...)` or `buttonHtml` + `commentButtons(root)`. Mark the spot with `data-pin` where a thread may point at a part of the record.
3. Call `commentsViewAs(name)` where it enters and leaves View as.
4. Keep an unknown `c=` word in the hash from breaking its router. (A link the app writes into an email or the bell is umbrella's thread `link`.)

## Classes (kit.css "Comments")

`.m-cmt-btn` (`--open`, `--named`, `__n` the badge, `data-tip` its card, drawn by the one tooltip engine in `info.js` since 1.0.44; the CSS card it had is gone), the drawer `.m-cmt` on `.m-drawer` with `__in`, `__head`, `__title`, `__x`, `__as` (the View as line), `__said`, `__list`, `__new`; a thread `__thread` (`--done`), `__names`, `__c` (a comment), `__h`, `__t`, `__act`, `__sure`, `__p`, `__at` (a name marked), `__done`, `__acts`, `__spot`, `__toggle`; a box `__box`, `__ta`, `__foot`, `__named`, `__hint`, `__cancel`, `__pickhost`, `__pick`, `__opt`; my threads `.m-thr` with `__heads`, `__col`, `__n`, `__old`, `__head`, `__where`. The text buttons are 24 px to tap (32 on a touch screen). `fitCheck()` says "fits" at 390, 768, 1024 and 1440, light and dark, on the drawer (open, with the picker, read only) and on my threads (the list, a thread).

## Tests and checking

`npm test` (`test/comments.test.js`: the badge and the button's words, the address and the spot plan, the pin selector, who can be named, the picker's arithmetic, a comment's words escaped, the thread and list markup (read only, resolved, deleted, edited), the my-threads columns, filters and rows, kit.css's section). The browser half is checked by hand in umbrella's local dev with a memory store and a stand-in app that answers can-see: start a thread, `@` someone, reply, resolve, View as, a bell line, `#c=`, Show the spot, my threads at 390 and 1440.
