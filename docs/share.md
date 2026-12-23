# share: the link icon asks the page what it is looking at (kit, for 1.0.43)

The header's link icon used to copy `location.href`, so a link held only what an app happened to keep in its address (core: the screen and nothing else; build: nothing, its own button was hidden). Now the icon sends `mammoth:share`, the page answers with its view, the kit writes it as readable words after the `#`, cleans the address in one place, and says honestly whether it was copied. On the other side a page answers `bindShare({ read, apply })`: `apply` restores the view, held to what this person can see, and one toast says what was left out. The review is `audits/links-and-comments.md` in mammoth-apps.

Files: `src/share.js` (everything; pure or taking `doc` / `win`, tested in `test/share.test.js`; `@mammoth/shared/share`, also served at `/kit/v1/src/share.js` for the plain pages that cannot bundle), `public/header.js` (the icon, the toast's link box, the pin's glow), `public/tables.js` (`window.mammoth.tables.read/apply`), `src/header-helper.js` (re-exports `bindShare`, `pinTo`, `parseView`; `bindLinks` now passes the link's `#`; `signInUrl` cleans and carries `next` when denied).

## The address

`path?query#words`. The route stays where the app keeps it (the path for umbrella, ecomm, leads; the hash for core, spiff, survey, as `#at=<route>&...`). The words are the same in every app:

| Word | Meaning | Shape |
|---|---|---|
| `at` | the page (the app's own key) | letters, digits, `_` `-`, 40 |
| `b` | brand | text, 80 |
| `rep` | whose page (a rep's key or name) | text, 120 |
| `rec` | the record, `kind:key` (`store:C010447`, `so:SO123`, `lead:12`, `line:hh-slow`) | `kind:key`, 160 |
| `tab` | the tab or step on the record | text, 40 |
| `q` | the screen's search | text, 200 |
| `f` | a filter, repeat, `column:value` | 24 of them |
| `sort` | the screen's own sort | text, 60 |
| `m` | the month | `2026-11`, `Nov 2026` or `Nov 26` |
| `win` | the window | text, 60 |
| `view` | chart or table, a card's size | word, 24 |
| `open` | what is open: a dialog or card, `kind:key` (`so:SO123`, `card:kpi-3`) | `kind:key` |
| `pin` | the spot to light: an element's `data-pin` | text, 120 |
| `c` | a comment thread | letters, digits, `_` `-`, 64 |
| `x.<name>` | anything only that app needs | 16 of them, value 200 |
| `ts`, `tf` | a table's sort and filters (the kit writes these) | below |

An app that had its own words before the kit's (build's `card=`, `sel=`, `promo=`) keeps them: it puts them in `x` and names them in `bindShare({ plain: ['card', 'sel', 'promo'] })`, and they are written bare, so every address it ever sent is still the one it writes. A hash with none of the kit's words is not a link (build's `#tour=builder` is left alone).

`parseView` caps every part and leaves out anything of the wrong shape; the app's `apply` is the only thing that opens a record. A word that is not the kit's (build's older `card=`, `sel=`) is read as `x.<name>`, so every link already sent still opens. Never in a link: `from`, `next`, `denied`, `as`, `view-as`, `viewas`, `token`, `id_token`, `access_token`, `code`, `state` (in the query or in the words). View as never goes into a link.

Tables: `ts=<id>/<column>:asc|desc` and `tf=<id>/<column>:keep,Open,Late` (a list), `:range,5,90` (a range, either end blank) or `:has,text`. The table's id is its `data-share` (give one to a table that matters) or `t1`, `t2`... among the page's `.tbl`; the column is its header's words, so a link still fits a table whose columns moved. A table is only picked up if the kit's `tables.js` tends it (a table with its own header controls, ecomm's and spiff's team, hands its own state to `read()` as `f` and `sort`).

## What an app does

```js
import { bindShare } from '@mammoth/shared/header-helper';       // or: await import(`${umbrella}/kit/v1/src/share.js`) on a plain page

const undo = bindShare({
  // the view as of this click: a plain object (see the table above); may be async. Never View as, never a saved personal view.
  read: () => ({ at: state.route, rec: state.store && `store:${state.store}`, m: state.month, f: state.filters.map((f) => [f.col, f.value]), open: state.so && `so:${state.so}` }),
  // restore a view opened from a link (on bind if the address has one, and whenever one arrives in the address). Check each
  // part against what this person can see; say what you leave out; return. The kit shows one toast.
  apply(view, can) {
    if (view.rec && !mayOpen(view.rec)) can.lost('a store that is not in your book');
    ...
    // can.pin(key) lights a spot yourself; otherwise the view's pin is lit after apply
  },
  said: (view) => `It opens ${nameOf(view.rec)}.`,                // optional: the copy toast says "Link copied. It opens Green Leaf."
});
```

Call it after the first screen is drawn. `apply` may return a list of what it left out instead of calling `can.lost`. The words are taken out of the address once applied, unless the app has written its own there (a hash route is: its `go()` rewrites the hash). An app's router must leave a `#` that `isShareHash(location.hash)` says is words alone (core's `hashchange` handler, spiff's `readHash`, survey's).

### The rules

0. A comment's thread (`c=<id>`) is not the page's: `bindShare` hands it to the comments before it clears the address (1.0.52, `docs/comments.md`). `apply` may ignore `view.c`.
1. The link names the thing, not the sender's way to it: `rec=store:C010447`, not `#c/...` or `#rep/.../c/...`. The recipient's app picks its own route (survey turns it into `#c/...` for the rep who owns it and `#rep/<owner>/c/...` for Sales Ops).
2. No identity in a link. While viewing as Drew, `read()` returns Drew's store or rep page as `rep` and `rec`, never "as Drew", and `said` says "Opens as you, not as Drew."
3. Checked on open, said out loud. Each part is held to what the recipient can see; what is not allowed is left out and said once. No silent landing somewhere else.
4. Computed at the click, not kept in the address.
5. Untrusted input. The page keeps no state from a link it did not check.

## One spot, for the right-click menu (1.0.44)

`docs/context-menu.md`'s Copy link and Open in new tab ask for the address of **one element**, not of the page. `shareLink(bar, { target })` and `shareAddress(bar, { target })` (`src/share.js`) take `target = { rec?, open?, pin? }`: the same `mammoth:share` event goes to the page with `detail.target`, and `bindShare` composes the view with `viewForTarget(pageView, target)`: a record (`rec`, `open`) is named alone (no filters, tab or search of this screen, so the link opens that record the way a person arriving would see it); a `pin` keeps the page's own view and adds the pin. The copy, the honest "Link copied", the by-hand fallback and the one "left out" toast are the link icon's; an app's `read` is not called for a record. Nothing changes for an app that does not mark spots.

## What the kit does

- **The icon** (`shareLink`): sends `mammoth:share` on the header with `detail = { view, url, said, wait }`; waits for whatever a page pushed on `wait`; builds the address (`shareUrl`: this page's path and query, the view's words after `#`, or the page's own `#` where the view has none); cleans it (`cleanShare`: this site only, https or the dev host, nothing in `STRIP`, 4,000 characters); copies it. A page that never answers gets today's behaviour, cleaned.
- **Honest copy** (`copyText`): the clipboard, then a hidden box and the browser's copy command. "Link copied" only when it was; otherwise the toast says "Copy this link" with the address in a selected box that stays until closed (`note(text, { field, stay })`). A link that cannot be made safe says "That link is too long to copy."
- **The pin** (`pinTo`): the element with `data-pin="<key>"` is lit with `mJustAdded` (the approved glow) and scrolled to, once the page has drawn it (waits up to 4 s). The comments' `pinTo` and this one are the same attribute.
- **Left out**: "Part of that link is gone: it pointed at a filter you cannot use, and a store that is not in your book. The page opened without them." One toast (`lostSaid`).
- **Denied**: the header sends `?denied=<app>&next=<where they were going, cleaned>` (and `?next=` for sign-in, cleaned). **Umbrella must not follow `next` while `denied` is there** (the signed-in page sends them on to `next`, which would loop back to the app): umbrella `share` branch, `public/signin.js`. Keeping `next` on the access request, and opening it when access is given, is umbrella's to do.
- **Tables**: `window.mammoth.tables.read()` / `.apply(map)` (`public/tables.js`), picked up by `bindShare` unless `tables: false`. A table not drawn yet is tried again for 4 s; a column that is not there is left out and said.
- **bindLinks** passes the link's `#` as `go(path, hash)` and then sets it, so a bell link to a record with words opens the view. An app's `go` that takes one argument is unchanged.

## Swap list

| App | read | apply |
|---|---|---|
| build | `linkOf()` as words | `linkCheck()` + `linkState()`; build's own button and the stripped address go |
| survey | `rec=store:<id>`, `rep` | per role: `#c/<id>` for the rep who owns it, `#rep/<key>/c/<id>` for Sales Ops, a toast where the store is not theirs |
| core | `at`, `rep`, `rec=store:`, `open=so:`, `m`, `b`, matrix `x.*` | `go()` and the existing store / SO openers; `?so=` and `?store=` stay as readers |
| ecomm, leads | the path is the route and record; filters, tab and dialog as words | the screen's own state |
| spiff | `at`, `rep`, the team's sort and Where filter | `go()` |

Add the module to each app's hand-declared kit types (`server/mammoth-kit.d.ts`), next to header-helper's block:

```ts
declare module '@mammoth/shared/share' {
  export type ShareView = { at?: string; b?: string; rep?: string; rec?: string; tab?: string; q?: string; f?: [string, string][]; sort?: string; m?: string; win?: string; view?: string; open?: string; pin?: string; c?: string; x?: Record<string, string> };
  export function bindShare(o: { read?: () => ShareView | null | Promise<ShareView | null>; apply?: (view: ShareView, can: { lost: (what: string) => void; pin: (key: string) => Promise<Element | null> }) => unknown; said?: (view: ShareView) => string; tables?: boolean; tidy?: boolean }, doc?: Document, win?: Window): () => void;
  export function parseView(hash: string): ShareView | null;
  export function encodeView(view: ShareView): string;
  export function isShareHash(hash: string): boolean;
  export function pinTo(pin: string, o?: { doc?: Document; win?: Window; wait?: number }): Promise<Element | null>;
}
```

`header-helper` re-exports `bindShare`, `pinTo`, `parseView`, `encodeView`, `isShareHash` and `shareLink`.

## Checking it

`npm test` (test/share.test.js). By eye: link `node_modules/@mammoth/shared` in the app to this worktree with a junction (not committed), open a deep view, press the link icon, open the pasted address in a new tab: the same spot, the pin glowing. Refusing the clipboard (an `http` page, or deny it in the browser) shows the address in a box.
