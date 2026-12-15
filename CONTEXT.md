# Context: shared

shared is the kit (repo `mammoth-shared`, package `@mammoth/shared`). Shared rules are in `../CONTEXT.md`; follow them.

- Stack: plain JS and CSS. `public/kit.css` holds the tokens and `m-` components; `public/` is what umbrella serves at `/kit/v1/*`.
- Test: `npm test` (node --test).
- Releasing: bump `version` in package.json, commit, tag `vX.Y.Z`. Then umbrella's dependency must be bumped to the new tag for apps to see it.
- Every app uses this. Change it carefully, keep changes backwards compatible, and list which apps a change affects.

## Notes learned along the way
(Add one line here whenever something would save the next session time.)
- No `.gitattributes` with `eol=lf` here (core, ecomm, leads have one), so `core.autocrlf=true` can leave files that differ only in line endings. Check `git diff --ignore-cr-at-eol` before treating them as changes.
- Small screens (v1.0.30): `.m-fit` and friends at the end of kit.css, `fit-check.js` (judging in src/fit.js), checklist in docs/small-screens.md. Container queries use range syntax (`width < 840px`) so a fractional width can't show both sides. Changing an existing class (`.m-stats`, `.m-btn`) changes every app: scope a phone rule to an opt-in parent instead.
- v1.0.32: Settings tables fit by `columnFit` (src/fit.js): a column spec's `fit: 'wide'|'mid'` wins, else 5+ columns pick their own; src/parts.js marks the shared blocks. Row pages: app-settings `rowPageHtml` (Edit reopens the row's dialog), Email `pageHtml`. The menu is one row at 1200 px and under (was 900 until 1.0.34, so a laptop's table keeps its columns). A hidden built-in browser pane throttles timers and stalls reloads: check widths by swapping elements in one loaded page.
- Tours (v1.0.33): `public/tour.js`, ported from the Dec 9 `tours` handback. Card placement is pure (`placeCard`, tested); on a phone (<= 720 px) it docks full width. The glide and fade were dropped for the motion rule.
- v1.0.34 (Dec 15): the header draws Settings at once, then `loadSettingsFlags` asks umbrella's `GET /api/me/settings` (`{ apps: { core: false } }`) once a page load in the background and hides it where this app says false (`settingsShown`; /api/me's `apps[].settings` is used too where umbrella had it kept). A 404 (older umbrella), error, timeout or odd answer does nothing; no flag shows it. The ask is never awaited: /api/me cannot wait on the apps (a rep paid up to 1.5 s a page). No sessionStorage cache: /api/me carries the flag once umbrella has it kept five minutes. Activity's line reads umbrella's `scope`/`apps` (`changesLede`). `detailSwitch` + `.m-levels` in src/icons.js/kit.css are core's three dashboard detail icons. Email rows marked `perEmail` switch a person for that one email (`emails[key].people`). Browser-only files (header.js, settings.js) are tested by pulling a function out of the source text (test/header-settings.test.js).
- Email strips (`public/email/strip-<app>.gif`, 1200x224, the app's header animation on black with its line) have no generator in this repo; the closest pattern is core's `scripts/email-header/render.mjs` (Playwright, @fontsource fonts, ffmpeg). There is no strip-build.gif yet.
- umbrella's animations (src/anim.js) have no generator in the repo (the rest came from the design canvas). `node scripts/umbrella-anim.mjs` redraws them from the mark in src/marks.js (fixed near-white and blue, since every place they show is black; still frame 300x112, header strip holds the whole scene at 0.625) and is safe to run again.
