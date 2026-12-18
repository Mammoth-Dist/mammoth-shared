# Brand art: a brand's mark and logo in every app (for kit 1.0.42)

Set once in umbrella Settings > Brands, a general page of Settings (Sales Ops, the apps' admins and build's planners): each brand's
logo and square mark, light and dark, with the image field (a logo 72 px high, a mark 96 px square). umbrella keeps them in its own
table (`umbrella.brands`, one row a brand, keyed by the products table's brand name) and serves them; `public/brand-art.js` draws them.
No app reads Snowflake or build for them. (Until Dec 17 they were build's, at Settings > build > Brand logos, and umbrella asked build;
for the move, the first time umbrella reads them it copies build's `GET /api/umbrella/brand-art` into its own table, once, for each brand
whose pictures were never set or cleared on Settings > Brands: no button, and a logo someone takes away stays away.)

```
umbrella  Settings > Brands                (Sales Ops, admins)       the brand list, names, Acumatica code, logos and marks; umbrella.brands
umbrella  GET /api/brands                  (session cookie)          the manifest: code, name, spells, hash, which pieces (+ display, short, acumatica, ratio where set)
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
kit?.brandEyebrow('Heavy Hitters', { qualifier: '3 codes' });
```

| Function | Gives |
|---|---|
| `brandArtLoad({ base?, fetch?, force? })` | asks `GET /api/brands` once a page (the cookie goes with it); `true` when known, `false` signed out or umbrella down or older; a failure is not asked again for 30 s |
| `brandArtSet(manifest)` | the same, for an app that has the manifest (and tests) |
| `brandOf(x)` | `{ code, name, spells, hash, logo: { light, dark }, mark: { light, dark } }` or `null` |
| `brandName(x, fallback)` | the full name: the manifest's, else `fallback`, else `x` |
| `brandHas(x, 'mark' \| 'logo')` | is there a picture of that kind |
| `brandArt(x, { kind, size, theme, name })` | the picture as markup, alone (its `title` and `aria-label` are the name), `''` where there is none |
| `brandEyebrow(x, { qualifier, name, size, block, className })` | the eyebrow, as markup: the mark alone, or the name where there is no mark |
| `brandKey(text)` | lower case, letters and digits: how brands are matched |

`x` is the brand's name as the products table has it (`GLD_PRODUCTS.BRAND`: "Heavy Hitters", "Papa & Barkley", "Papa's Select"), or its
`code`, that name's letters and digits in lower case (`heavyhitters`, `papasselect`): found by either, case and punctuation ignored. Each
name is a brand of its own, Papa's Select too. There is no "also known as" list and no hand-kept code table; a brand is added on
Settings > Brands. The manifest also carries, where set, the brand's `display` name, `short` name and `acumatica` code (its BrandID in
Acumatica: HHH, FRM, PAB) and, for a PNG, `ratio` (width over height, per kind and theme); `name` stays the products name, which is what
brands are matched on. No app reads the others yet.

- **`brandArt`**: `kind` is `'mark'` (square, `size` px, default 14) or `'logo'` (`size` px high, default 16; 22 in a header). `theme: 'auto'`
  (default) draws the light and the dark picture and the kit's CSS shows the page's; `'light'` or `'dark'` picks one for a surface that is
  always that. A brand with only one picture shows it on a chip (`m-art--chip-d`, `-l`) where it would not read. **Art stands alone,
  never beside its written name** (Jared, Dec 18: the eyebrows are there to take items off the screen): the span carries
  `role="img"`, `aria-label` and `title` with the full name, the `<img>` has `alt=""`. `name: true` only matters where the brand has no
  picture of that kind: then the name alone in the label style (`m-art__name m-label`); without it, `''`. (Before 1.0.46 `name: true` put the
  name beside a logo.)
- **`brandEyebrow`**: the label's look (mono, capitals, `.14em`, in the accent navy as build's and core's eyebrows are): the 14 px mark alone
  (its title and aria-label are the full name), then the qualifier after a dot. A brand with no mark: the full name in that look, then the qualifier. `block: true` for its own line over a title. Pass `name` so a brand the manifest does not know yet (or
  umbrella is down) still says its full name.
- **No mark, no cut-down one** (Jared, Dec 16): a brand without a mark shows its name alone in the same look. A mark build cut out of a
  logo is not sent at all; the real one is uploaded in Settings > Brands.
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
