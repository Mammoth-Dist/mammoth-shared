# Context: shared

shared is the kit (repo `mammoth-shared`, package `@mammoth/shared`). Shared rules are in `../CONTEXT.md`; follow them.

- Stack: plain JS and CSS. `public/kit.css` holds the tokens and `m-` components; `public/` is what umbrella serves at `/kit/v1/*`.
- Test: `npm test` (node --test).
- Releasing: bump `version` in package.json, commit, tag `vX.Y.Z`. Then umbrella's dependency must be bumped to the new tag for apps to see it.
- Every app uses this. Change it carefully, keep changes backwards compatible, and list which apps a change affects.

## Notes learned along the way
(Add one line here whenever something would save the next session time.)
- No `.gitattributes` with `eol=lf` here (core, ecomm, leads have one), so `core.autocrlf=true` can leave files that differ only in line endings. Check `git diff --ignore-cr-at-eol` before treating them as changes.
