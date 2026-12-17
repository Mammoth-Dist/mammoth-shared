# Brand art: a brand's mark and logo in every app (for kit 1.0.42)

Set once in umbrella Settings > build > Brand logos (the image field, a logo 72 px high, a mark 96 px square, light and dark).
build answers it, umbrella keeps and serves it, `public/brand-art.js` draws it. No app reads Snowflake or build for it.

```
build   GET /api/umbrella/brand-art        (build's key, ETag)       every brand: Acumatica code, name, spells, hash, pieces
umbrella  GET /api/brands                  (session cookie)          the manifest: code, name, spells, hash, which pieces
umbrella  GET /api/brands/<code>/<kind>-<theme>.png?v=<hash>         one picture, kept a year by the browser at that hash
kit     brandArtLoad() -> brandArt() / brandEyebrow()               one manifest a page, markup out
```

## Using it

An app loads the file from umbrella at run time, so it works as soon as umbrella serves a kit that has it and an older kit leaves
the names as they are (the `/kit/v1/tour.js` pattern):

```js
const kit = await import(/* @vite-ignore */ `${umbrellaUrl}/kit/v1/brand-art.js`).catch(() => null);
await kit?.brandArtLoad();                       // once a page; true when the brands are known
addEventListener('mammoth:brand-art', redraw);   // fired when the manifest arrives, to draw again
kit?.brandEyebrow('HH', { qualifier: '3 codes', name: 'Heavy Hitters' });
```

| Function | Gives |
|---|---|
| `brandArtLoad({ base?, fetch?, force? })` | asks `GET /api/brands` once a page (the cookie goes with it); `true` when known, `false` signed out or umbrella down or older; a failure is not asked again for 30 s |
| `brandArtSet(manifest)` | the same, for an app that has the manifest (and tests) |
| `brandOf(x)` | `{ code, name, spells, hash, logo: { light, dark }, mark: { light, dark } }` or `null` |
| `brandName(x, fallback)` | the full name: the manifest's, else `fallback`, else `x` |
| `brandHas(x, 'mark' \| 'logo')` | is there a picture of that kind |
| `brandArt(x, { kind, size, theme, name })` | the picture as markup, `''` where there is none |
| `brandEyebrow(x, { qualifier, name, size, block, className })` | build's eyebrow, as markup |
| `brandKey(text)` | lower case, letters and digits: how brands are matched |

`x` is the **Acumatica brand code** (`HH`, `AF`, `PB`) or the brand's name as ecomm and leads have it ("Heavy Hitters"): found by
code or by name, case and punctuation ignored. A brand build has no code for is keyed by its name (`papasselect`); give its code in
build's `BRAND_CODES` (server/umbrella-brand-art.mjs). There is no "also known as" list.

- **`brandArt`**: `kind` is `'mark'` (square, `size` px, default 14) or `'logo'` (`size` px high, default 16; 22 in a header). `theme: 'auto'`
  (default) draws the light and the dark picture and the kit's CSS shows the page's; `'light'` or `'dark'` picks one for a surface that is
  always that. A brand with only one picture shows it on a chip (`m-art--chip-d`, `-l`) where it would not read. `name: true` puts the
  name beside a logo, unless the logo spells it (`spells`: the logo alone); with no logo it is the name alone. A mark is decorative
  (`alt=""`); a logo on its own says the name.
- **`brandEyebrow`**: the label's look (mono, capitals, `.14em`, in the accent navy as build's and core's eyebrows are) with the 14 px mark in front, then the full name, then the
  qualifier after a dot. `block: true` for its own line over a title. Pass `name` so a brand the manifest does not know yet (or
  umbrella is down) still says its full name.
- **No mark, no cut-down one** (Jared, Dec 16): a brand without a mark shows its name alone in the same look. A mark build cut out of a
  logo is not sent at all; the real one is uploaded in Settings > build > Brand logos.
- A picture that does not load (signed out, umbrella down) is hidden, never a broken-image box.
- Everything is escaped. The pictures are `<img>` requests to umbrella on `.woolyai.org`, so the session cookie goes with them:
  nothing in a URL but the code, the kind, the theme and the hash.

## CSS (kit.css "Brand art")

`.m-art` (the picture's span: `--mark`, `--logo`, `--chip-d`, `--chip-l`, `--broken`; `__i` the image, `__l` and `__d` the light and the
dark one, `__name`), `.m-eyebrow` (`--block`, `__name`, `__q`). Nothing else: the apps keep none of their own eyebrow-mark rules.

## Where an app uses it

core: the goal card's brand rows (rep and leadership), store pages, the matrix's brand columns and Movement, the order worksheet's
line eyebrows (core's own `eyebrow()` goes). ecomm: Catalog > Brands (the mark where there is no photo), the brand page's eyebrow.
leads: the marks on our brands in "brands on menu". See `audits/brand-art.md` for the list and the mockups.

## Looking at it

Serve this folder's `public/` as `/kit/v1/` beside a stand-in for `GET /api/brands` and the pictures, and import the file from a page
on the same site; `brandArtSet({ brands }, { base })` needs no server at all.
