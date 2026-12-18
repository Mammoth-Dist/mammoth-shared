# Kit 1.0.46: what is in it

Four pieces ship as one release (branches `scale`, `mark-only`, `change-email`, merged into kit `scale`). Apps take them by pinning v1.0.46; umbrella's pin is what turns the new browser half on for every app at runtime.

| Piece | What changes | Apps do | Guide |
|---|---|---|---|
| Scale | From 1280 px the root size is 18.4 px (`--m-type` 1.15) and the page is up to 1880 px wide (`--m-max`, `--m-gutter`) | Write type and space in rem; nothing else to wire. ecomm, leads and core also get it in `tokens.css` at build time (bump their own pin) | `docs/scale.md` |
| Scrollbars | No arrow buttons; the thumb shows only while the pointer is over a list (or focus is in it); room for it is always kept (`--m-scroll-gap`, `--m-scroll-bar`); fades in the card colour | Nothing for `.m-scroll` and `.m-scrollbar`. Own scrollers can adopt `m-scrollbar` | `CONTEXT.md` (Scrollbars) |
| Marks only | `brandArt` and `brandEyebrow` draw the mark or logo alone; the name is the title and aria-label. Only a brand with no art shows its name (label style) | Drop any name written beside a mark | `docs/brand-art.md` |
| Change email | Settings > People: Sales Ops get Change email on a person's page; the name opens the page at every width. `peopleSync` renames an app's row when umbrella's `/api/app-people` sends `was` | umbrella ships last: needs `POST /api/people/email` and its setup run (db 0013). Apps pass the optional `renamed({ id, from, to, when })` hook for address-keyed tables | `CONTEXT.md` (Change email) |

Also in 1.0.46: the people list drops "Last in" between 57.5 and 64 rem, and the header's bell menu title is rem.

Not tagged yet: the pin bump is the last commit on each app's release branch, added after the `v1.0.46` tag.
