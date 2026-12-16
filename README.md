# @mammoth/shared

What every Mammoth app shares. It has two halves:

- **Server half.** Apps install the package to use these:
  - `@mammoth/shared/session` reads umbrella's cookie: `readSession`, `roleIn`, `appKey`, and `ROLES`.
  - `@mammoth/shared/google` checks Google ID tokens.
  - `@mammoth/shared/email` builds the morning-email cards.
  - `@mammoth/shared/format` and `@mammoth/shared/colors` hold the number, date and colour rules.
- **Browser half.** umbrella serves this at `https://umbrella.woolyai.org/kit/v1/`, so pages load it from there instead of installing it:
  - `header.js` is the `<mammoth-header>` element.
  - `kit.css` holds the styles.
  - `img/` holds the logos, and `marks/` holds the app marks as PNGs for emails.
  - `src/` holds marks, icons, the header animations, and the format and colour rules.

## Installing it in an app

```json
"dependencies": { "@mammoth/shared": "git+https://github.com/Mammoth-Dist/mammoth-shared.git#v1.0.0" }
```

To release a change, push it, tag a new version (`git tag v1.0.1 && git push --tags`), and bump the tag in each app and in umbrella. umbrella redeploys and serves the new browser half to every app at once.

## Reading the session in an app's server

```js
import { readSession, roleIn } from '@mammoth/shared/session';
const me = readSession(req.headers.get('cookie'), process.env.UMBRELLA_SECRET);
if (!me) return new Response('Sign in', { status: 401 });
const role = roleIn(me, 'core'); // 'rep', 'director', … or null
```

## The header in an app's page

```html
<link rel="stylesheet" href="https://umbrella.woolyai.org/kit/v1/kit.css">
<script type="module" src="https://umbrella.woolyai.org/kit/v1/header.js"></script>
<mammoth-header app="core" page="your stores" tabs='[{"label":"Dashboard","href":"/"}]'></mammoth-header>
```

Put this line in the page's `<head>`, before its styles. It puts the person's light or dark choice on `<html>` before the first paint, so a dark choice never flashes light:

```html
<script>try{var m=document.cookie.match(/(?:^|;\s*)mammoth-theme=(\w+)/),t=m?m[1]:localStorage.getItem('mammoth-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
```

The choice (System, Light or Dark, from the account menu) is kept in the `mammoth-theme` cookie on `.woolyai.org`, so one choice reaches every app. Each app is its own site, and localStorage is kept per site, so it can't hold the choice for all of them. umbrella also keeps it for the person (`theme` in `/api/me`), so it follows them to another computer. System is the default and leaves `data-theme` off, so the page follows the computer's setting. `@mammoth/shared/theme` has the cookie rules, and `THEME_BOOT` is the line above.

One header row and one account menu, the same in every app. An app puts its own pieces in as children of `<mammoth-header>`; the account menu takes nothing of an app's own (Settings, Email settings, View as, Language, theme, tour, sign out).

- `slot="tabs"`: the app's own screens, in the middle of the bar (instead of the `tabs` attribute). On a phone they become the bar along the bottom.
- `slot="presence"`: what sits beside the icons, such as who else has the page open.
- Settings is in every app's account menu and opens umbrella's Settings at the app's part (`/settings/core`). No app keeps a Settings screen of its own. `settings="rules"` opens that page of it (`/settings/core/rules`); `settings-count` puts a count beside Settings.
- `view-as`: the app does View as itself; the menu's View as sends `mammoth:viewas`.
- Language shows for people in a translated app (ecomm). A pick is kept by umbrella for every app and sends `mammoth:lang` `{ lang }`; the person's language is `me.lang` in `mammoth:me`.
- `data-loaded` (an ISO time) and `data-state` (`fresh`, `late` or `failed`) draw the data chip. Hover, focus or a tap shows the kit's info tooltip (current, late or failed, and when it loaded, in the person's time zone). A click opens umbrella's Data health with the app picked (`/settings/health?app=core`). The menu's Take the tour sends `mammoth:tour`.

Search (the magnifier, or Ctrl K) finds anything in every app the person can open. It asks umbrella's `/api/search` as they type (two characters or more, once typing pauses for 200 ms), and umbrella asks each app's `GET /api/umbrella/search?q=` with the app's key and the person's address, as Your apps' cards do. Each app answers `{ results: [{ kind, title, sub?, figure?, href, score? }] }` for what that person may see there, at most 8 of a kind; `kind` is one of order, customer, product, line, setting, page, person, license, address (`src/search.js`). The results come back grouped by kind, each row with its app's mark; the arrow keys move, Enter opens, Esc closes. A number in a row (an order's total, a customer number) is in the figure font. An app that didn't answer in time is named under the results.

Set attributes whenever suits the app: changes made together are drawn once, and the switch between apps (the dark header with the app's animation) is drawn once and plays through, however often the header is redrawn under it. A link in a menu closes the menu once it's followed, so an app that changes screen without loading a page doesn't leave it open.

## The tour

`/kit/v1/tour.js` is the tour every app uses: the page dimmed except for what a step shows, and a black card beside it with Back, Next and Skip tour. One tour per role per app, walking across that role's screens. An app keeps its steps as data and opens it from the menu's Take the tour (`mammoth:tour`), and once on its own:

```js
const { startTour, autoTour, headerSteps } = await import(`${umbrella}/kit/v1/tour.js`);
const tour = { app: 'spiff', id: 'rep-2', steps: [{ title: 'welcome to spiff', body: 'Your spiff this month.' }, { at: '.hero', title: 'your orders', body: 'Orders this month.' }, ...headerSteps()] };
header.addEventListener('mammoth:tour', () => startTour({ ...tour, from: 'menu' }));
autoTour(tour);   // once per person, app and tour; call it on every screen's boot
```

A step: `at` (a selector, a list, or a function; `'mammoth-header >>> [data-act="account"]'` reaches into the header), `title`, `body` (one or two short sentences), and optionally `route` (where it lives; the kit calls `go(route)`, or loads the page), `screen` (a label for the count), `group`, `role` (`'admin'` for admin-only steps), `before`, `leave`, `optional` and `when(ctx)`. `words` translates the buttons; `replaces` names older tour ids; `startAt` opens partway. A run survives a page load (it resumes on the next page's `autoTour`), and seen is kept per person in umbrella (`/api/me` `tours`, `PUT /api/me/tours`), with the browser's own mark as the fallback. On a phone (720 px and under) the card docks full width to the bottom of the window, or the top when the step points low down. Nothing in it animates. Everything is in `docs/tours.md`.

## Tests

```
npm test
```

## Settings

Every app's Settings page is built the same way (`/kit/v1/settings.js`, styled by kit.css): the seven groups (People, Products, Customers, Rules, Email, Data, Activity) as tabs across the top, each group's pages as a second row, and a shared page marked with the small umbrella mark.

- `<mammoth-settings-nav current="people">` with `nav.pages = [{ group, key, label, shared, count }]` draws the tabs and the row and sends `mammoth:settings-page` `{ key, group }`. A group with no pages shows greyed.
- `<mammoth-people app="build">` is People: one list, a role per app. Sales Ops changes it from any app; anyone else sees it greyed with one line saying so.
- `<mammoth-changes app="build">` is Activity > Changes: the one log. Sales Ops sees every app's changes; anyone else, this app's. Apps send changes to umbrella's `POST /api/activity` with their app key.
