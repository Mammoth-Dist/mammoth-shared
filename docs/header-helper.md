# header-helper: the page's half of umbrella's header (kit, for 1.0.38)

`@mammoth/shared/header-helper` (`src/header-helper.js`). Browser side, no framework, nothing runs at import. It is what ecomm and leads each carried in `app/src/lib/umbrella.ts` (198 lines, 24 of them differing), and what core's `ui.js` and spiff's `app.js` do by hand.

## What the kit's header.js already covered, and what is new here

`public/header.js` already draws the bar and does everything inside it: logo, app switcher, search, bell, account menu, the data chip and its tooltip card, the Settings row, View as, language, Take the tour. It reads these attributes and sends these events:

- attributes: `app`, `umbrella`, `page`, `settings`, `settings-count`, `view-as`, `data-loaded`, `data-state`, `data-next`, `data-source`, `data-sources`, `data-problems`; slots `tabs` and `presence`
- events: `mammoth:me`, `mammoth:lang`, `mammoth:viewas`, `mammoth:tour`, `mammoth:search`, `mammoth:save`

What it never had, and every app wrote itself, is the page's half: put the element on the page and load the kit's CSS and scripts, set those attributes, listen to those events, and put the app's own pieces in the slots. That half is all of this module. The data chip feed (`data-loaded`, `data-state`) is `setData`.

## API

Each function that binds something returns the function that undoes it, so a React effect is `useLayoutEffect(() => bindLang(set), [set])`. Each takes an optional `doc` (and `win`) last, for tests.

| Export | What |
|---|---|
| `mountHeader({ url, app, tables = true, before = null })` | Loads `kit.css`, `header.js` and `tables.js` from umbrella, puts `<mammoth-header app umbrella>` first on the page (or before `before`), adds `has-umbrella` to `<html>`. Safe twice. Returns `{ url, bar }` |
| `headerEl()` | The header element or null |
| `settingsUrl(url, app, section?, sharedAt = {})` | `url/settings/<app>`, `.../<app>/<section>`, or where an old section moved (`sharedAt`: `{ people: '', email: 'outbox', health: 'health?app=ecomm' }`) |
| `signInUrl(url, app, { denied, here })`, `toUmbrella(url, app, denied?)` | Sign in and come back, or "this app isn't yours yet" |
| `headerPart(key, tag, slot, props?)` | One of the app's pieces as a light child (slot `tabs` or `presence`). Returns `{ el, remove }` or null |
| `setPage(page)` | The browser tab's page name |
| `setSettings(on, count?, page?)` | The account menu's Settings and its count. Returns undo |
| `bindViewAs(open)` | View as, with the app's own picker. Returns undo |
| `bindLang(set)` | The language each person picks: now, on `mammoth:me`, on `mammoth:lang`. Returns undo |
| `bindLinks(go)` | A notification's link to one of the app's pages opens in place via `go(path)`. Returns undo |
| `setData({ loaded, state, next?, source?, sources?, problems? })` | The data chip. With no `loaded` or `state` it is cleared. Returns undo |
| `bindShare({ read, apply, said? })` | The link icon: `read()` is the view for the click, `apply(view, can)` opens a link (docs/share.md). Returns undo |
| `bindTour(onTour)` | Take the tour. Returns undo |
| `bindSettingsNav(el, { pages, current, shared?, onPick })` | The kit's `<mammoth-settings-nav>`: pages in, picked page out. Returns undo |

React stays the app's: a hook is a `useLayoutEffect` around one of the above, and a part's portal is `createPortal(children, headerPart(...).el)`. The app's exported names (`HeaderTabs`, `useHeaderLang`, `umbrellaSettings` ...) do not change, so no screen's imports change.

## The swap, ecomm and leads (`app/src/lib/umbrella.ts`, `origin/main`, Dec 16)

The two files are the same except comments, the `SHARED_AT` map (ecomm 32-33, leads 32-36: keep each app's own), and leads' extra `group?` on `SettingsSideNav`'s pages (line 177). Leads' lines after 34 sit one later.

| Lines | Now | Becomes |
|---|---|---|
| 13-27 `mountUmbrella` | creates link, scripts, element | `if (url) return; url = mountHeader({ url: at, app }).url;` |
| 34-38 `umbrellaSettings` | builds the path | `return url ? settingsUrl(url, 'ecomm', section, SHARED_AT) : null` |
| 41-44 `toUmbrella` | sets `location.href` | `export { toUmbrella } from '@mammoth/shared/header-helper'` |
| 53-71 `header`, `useHeaderPart` | creates the part in an effect | `useLayoutEffect(() => { const p = headerPart(key, tag, slot, props); setEl(p?.el ?? null); return () => { p?.remove(); setEl(null); }; }, [key, tag, slot, deps])` |
| 74-80 `useHeaderPage` | | `useLayoutEffect(() => setPage(page), [page])` |
| 96-104 `useHeaderSettings` | | `useLayoutEffect(() => setSettings(on, count, page), [on, count, page])` |
| 107-116 `useHeaderViewAs` | | `useLayoutEffect(() => bindViewAs(open), [open])` |
| 120-131 `useHeaderLang` | | `useLayoutEffect(() => bindLang(set), [set])` |
| 134-150 `useHeaderLinks` | | `useLayoutEffect(() => bindLinks(go), [go])` |
| 154-161 `useHeaderData` | sets two attributes | `useLayoutEffect(() => setData({ loaded: loaded ?? undefined, state: state ?? undefined }), [loaded, state])`. Extra data-chip fields (`next`, `source`, `sources`, `problems`) can now be passed |
| 164-171 `useHeaderTour` | | `useLayoutEffect(() => bindTour(onTour), [onTour])` |
| 176-198 `SettingsSideNav` | two effects | `useEffect(() => ref.current ? bindSettingsNav(ref.current, { pages, current, shared, onPick: (k, s) => pick.current(k, s) }) : undefined, [pages, current, shared])` (keep the `createElement('mammoth-settings-nav', { ref, app })`) |

About 198 lines become about 90. Add the module's declaration to each app's `server/mammoth-kit.d.ts` equivalent for the browser build (ecomm and leads' tsconfig reads it too):

```ts
declare module '@mammoth/shared/header-helper' {
  export const headerEl: (doc?: Document) => HTMLElement | null;
  export function mountHeader(o: { url: string; app: string; tables?: boolean; before?: Element | null; doc?: Document }): { url: string; bar: HTMLElement };
  export function settingsUrl(url: string, app: string, section?: string, sharedAt?: Record<string, string>): string;
  export const signInUrl: (url: string, app: string, o?: { denied?: boolean; here?: string }) => string;
  export function toUmbrella(url: string, app: string, denied?: boolean): Promise<never>;
  export function headerPart(key: string, tag: string, slot: string, props?: Record<string, string>): { el: HTMLElement; remove: () => void } | null;
  export function setPage(page: string): void;
  export function setSettings(on: boolean, count?: number, page?: string): () => void;
  export function bindViewAs(open: (() => void) | null | undefined): () => void;
  export function bindLang(set: (lang: string) => void): () => void;
  export function bindLinks(go: (path: string) => void): () => void;
  export function setData(d?: { loaded?: string | null; state?: 'fresh' | 'late' | 'failed' | null; next?: string; source?: string; sources?: string; problems?: string }): () => void;
  export function bindTour(onTour?: () => void): () => void;
  export function bindSettingsNav(el: HTMLElement, o: { pages: { key: string; label: string; count?: number; group?: string }[]; current: string; shared?: string[]; onPick: (key: string, shared: boolean) => void }): () => void;
}
```

## The same, by hand, elsewhere (not part of this pass)

- core `app/src/ui.js:3084-3097` `mountUmbrella` is `mountHeader({ url, app: 'core' })` plus its `ResizeObserver` line; `:3103-3123` `intoHeader` uses `setPage`, `setSettings(config, unmapped)` and `bindViewAs` instead of its `setAttribute` and `dataset.coreWired` handling (its `bar.addEventListener('mammoth:tour', ...)` is `bindTour`). core's `import` is build-time, so it takes this once the kit is pinned.
- spiff `public/app.js:19-33` `mountUmbrella` is `mountHeader({ url, app: 'spiff', tables: false, before: app })` plus `bindTour(() => tour('menu'))`; `:39` `umbrellaSettings` is `settingsUrl(umbrella, 'spiff', tab, UMBRELLA_AT)` (an unknown tab goes to `spiff`: pass `UMBRELLA_AT`'s fallback by checking `tab in UMBRELLA_AT` first); `:61` `toUmbrella` is `toUmbrella`.

## Tests

`test/header-helper.test.js` runs every function against a stand-in page (mounting once, slots, attributes set and cleared, each listener added and removed, a link opening in place only for the app's own pages without a modifier key).
