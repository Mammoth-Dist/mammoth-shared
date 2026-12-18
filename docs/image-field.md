# The image field: crop a picture in Settings

Kit 1.0.39. A field of `type: 'image'` in an app's Settings (the page spec umbrella draws, `public/app-settings.js`) takes a picture, lets the person frame it and answers the cropped PNG. the brand logos were the first use (now umbrella's Settings > Brands); it is the cropper build's old screens had (`art.ts`), moved here so any app can have it. It all happens in the browser: nothing is uploaded until the row is saved, and no package is added.

## Declare it

```js
{ key: 'logoL', label: 'Logo, light theme', type: 'image',
  accept: 'image/png,image/jpeg,image/webp,image/svg+xml',   // the file picker's filter (default: those and gif)
  kind: 'logo',                                              // 'logo' (a wide piece) or 'mark' (a square one); default 'logo'
  out: { height: 72, maxWidth: 600 },                        // what is stored; a mark: { square: 96 }
  tools: ['trim', 'whole', 'removeBackground'],              // what the crop offers (below)
  theme: 'light',                                            // the ground it is shown on: 'light' white, 'dark' black
  from: 'logoL',                                             // optional: the key of a field to start from (below)
  hint: 'Square: the brand’s initial or symbol.' }
```

| Part | Meaning | Default |
|---|---|---|
| `kind` | `logo`: any shape, frame by corners and edges. `mark`: always square, corners only, previewed with the circle a round favicon keeps | `logo` (`mark` when `out.square` is set and `kind` is not) |
| `out` | `{ height, maxWidth }` for a logo: stored that high, as wide as its shape gives, no wider than `maxWidth` (a very wide logo gives up height instead). `{ square }` for a mark | logo 72 high and 600 wide at most; mark 96 |
| `tools` | any of `trim`, `whole`, `removeBackground`, `whiteVersion`, in the kit's order | `trim`, `whole`, `removeBackground` |
| `theme` | `light` or `dark`: the ground the stage and previews are drawn on, fixed white or black in either app theme, because a piece for the dark theme is white ink | `light` |
| `from` | the key of another image field in the same dialog (the light logo, for a dark one): once that has a piece, a "Start from the light logo" button loads it with its white version made | none |
| `required`, `readonly`, `hint`, `label` | as every field | |

The row may carry the piece already in place under the field's key, as a data URL or an address on the same site (`row.logoL`). It then shows as the thumbnail and "Crop again" opens it whole. Leave it out and the field starts empty; a list that carries many pictures in every row is heavy, so build does not send them.

## What the person sees

In the row's dialog: a thumbnail (on white or black by `theme`), **Choose image**, and once a piece is made **Crop again** and **Undo** (back to nothing chosen). Choosing a file opens the crop in its own dialog, `m-dialog--wide`, so it is the whole screen on a phone:

- **The stage**: the picture with a frame. Drag the frame to move it, its corners (and for a logo its edges) to size it, empty space to draw a new one. Arrow keys move it, Shift moves further, Alt resizes. A finger works the same (the handles are bigger on a touch screen). A file can also be dropped on the stage.
- **As the app draws it**: the result at three real sizes (a logo 16, 22 and 40 px high; a mark 16, 32 and 48), then what is kept (`640 × 160 px · 4.0 : 1`), what it is stored at (`288 × 72`), and a warning when the frame is smaller than what is stored ("it will look soft").
- **Tools**: *Trim to the logo* frames the drawing (a logo with a 2% margin; a mark as a square with 6% room), *Whole image* frames all of it, *Take out the background* appears when the picture has a flat background (it starts on, so a white box never ships by accident) and removes the colour joined to the edge, so a white face inside a badge stays white, *Make it white* is the white version for a dark theme, with *keep colour accents* when a little of the ink is colour.
- **Choose another file** swaps the picture in the same dialog; **Use this** keeps the crop; **Cancel** or Escape throws it away.

A file must be an image and no more than 8 MB. It is read at 2,400 px on its long side at most (a drawing such as an SVG at 1,600), cut, then reduced by halves so a large reduction does not alias.

## What the app gets

The field answers `{ name, data }`: `data` is the PNG in base64 (no `data:` prefix) and `name` is the file's name ending `.png`. That is what a `file` field sends, so a save that takes a file takes this (build: `dataUrl` in `server/umbrella-settings.mjs`). When nothing was chosen the field answers `null`, like an empty `file` field. A required image field is met by a piece in place or one chosen.

## Where it is drawn

`fieldHtml` in app-settings.js draws it wherever a row's dialog or an action's dialog has fields, and `values` reads it. No other part of a page changes. The parts are `public/image-field.js` (the dialog, the stage, the pointer and keys), `src/image.js` (trim, background detection and removal, the white version, the frame and drag arithmetic, sizes; no canvas, tested in `test/image.test.js`, also `@mammoth/shared/image`) and kit.css "Image field". It uses the kit's dialog, buttons, `.m-label`, `.m-figure` and its tokens, nothing animates beyond the dialog coming in, and it shows in light and dark. At 390 px nothing scrolls sideways.

## Apps it touches

Only a spec that declares `type: 'image'` changes. umbrella needs the new kit (`npm run build` copies `image-field.js` and `src/image.js` into `/kit/v1/`); no other app has to do anything. umbrella's Settings > Brands is the first user (it was build's Brand logos until Dec 17).
