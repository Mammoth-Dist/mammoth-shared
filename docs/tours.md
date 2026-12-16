# Tours

`/kit/v1/tour.js` (`@mammoth/shared/tour`). One tour per role per app, umbrella included, walking across that role's screens (Jared, Dec 16). Not one tour per page. At most 16 steps (about two minutes), two to four steps a screen. The plan by app is `audits/tours-by-role.md`.

The card, its placement and its words are as they were: a black card beside what it shows, Back, Next, Skip tour, arrows and Escape, "4 of 12" and a progress bar. Nothing in it animates (docs/motion.md): there is no glide, fade or smooth scroll, so reduced motion changes nothing. A page that loads between two screens is an ordinary page load.

## A tour

```js
import { startTour, autoTour, headerSteps } from 'https://umbrella.woolyai.org/kit/v1/tour.js';

const lead = {
  app: 'core', id: 'lead-2', replaces: ['lead-1'],
  go: (route) => goto(route),            // the app's way to show a screen
  isAt: (route) => state.screen === route, // optional: how it knows it is there
  steps: [
    { title: 'welcome to core', next: 'Show me around', body: '...' },
    { route: 'leadership', screen: 'Leadership', at: '.mxwide', title: 'the matrix', body: '...' },
    { route: 'goals', screen: 'Goals', at: '.page-head__actions', title: 'set goals', body: '...' },
    { role: 'admin', at: 'mammoth-header >>> [data-act="account"]', title: 'settings', body: '...' },
    ...headerSteps(),
    { title: 'you’re all set', body: '...' },
  ],
};
header.addEventListener('mammoth:tour', () => startTour({ ...lead, from: 'menu' }));
autoTour(lead);   // on EVERY screen's boot, not only the first
```

## Step fields

| Field | Does |
|---|---|
| `at` | what it points at: a selector, a list (the first on the screen), or a function; `'host >>> inner'` reaches into a shadow root. None: a card alone |
| `title`, `body`, `next` | the words (lowercase title, one or two short sentences, the Next button's word) |
| `route` | where the step lives (any value). Calls `opts.go(route)` when the page is not there (below). A step without one stays where the nearest earlier route put it, so Back and a resume go to the right screen with no code per step |
| `screen` | a short label in the count line: "GOALS · 4 OF 12" (not inherited: each step says its own) |
| `group` | a block of steps with its own seen mark (below). Its name is lowercase letters, digits and dashes |
| `role` | shown only to this role: `'admin'` (an admin of the app, or a Sales Ops owner), another role's name, or a list. `when` is the other way, for anything else |
| `when(ctx)` | shown only when true. `ctx` is `opts.ctx` on top of `{ app, me, role, owner, admin }`: the app, the header's `me`, their role in this app, whether they own umbrella, and so whether admin. Pass `ctx.admin` to say otherwise |
| `before`, `leave` | for what is not navigation (open a dialog, pick an item); `leave` closes it again |
| `optional` | skipped when its target is not on the screen. Keep it rare: "N of M" counts authored steps, so a skipped one leaves a gap |

## Routes

`route` is yours to define: a string, an object, anything. The kit keeps the last route it went to, and before a step it asks whether the page is at the step's route:

1. `opts.isAt(route)` if you gave one;
2. else, with no `go`, a string beginning `/` or `#` is read off the address;
3. else it is the last route the kit went to (deep-equal).

If not, it takes the page there, and waits for the step's `at`:

- `opts.go(route)`, if you gave one (await it if the screen draws late);
- else a string beginning `#` sets the hash;
- else a string beginning `/` is a **page load**: the kit saves the run, calls `location.assign(route)`, and the next page picks it up.

A page that loads for step `k` is taken to be at its route whatever its address says, so a redirect cannot loop.

## Resume

Each step shown writes `sessionStorage['mammoth-tour-run']`: `{ app, id, i, n, route, from, who, t }`. `end()` clears it. A run is ignored after 30 minutes, for another app, another person, another tour, or when the tour's number of steps has changed. `autoTour` looks at it first: a run for this app and tour resumes at `i` (even when seen says seen, and with the `from` it started with, so a menu tour stays a menu tour). Otherwise it behaves as before. So **every screen of an app calls `autoTour` on boot**, and a reload in the middle of a tour is covered the same way.

A page that loads many tours (umbrella) calls `resumeTour(tourFor)` instead: a list of tours, an object keyed by id, or `(run) => tour`. It returns `'none'` when there was nothing to resume.

State is per origin: a tour cannot cross apps. End it with a pointer ("Settings opens in umbrella; its tour is in your menu there").

## Seen

One mark per tour id per person, kept in umbrella (`umbrella.people.tours`), the same on every computer and phone.

- Read: `GET /api/me` returns `tours` (`{ "core:rep-2": { o: "finished", n: 12, of: 12, at } }`). The header already holds `me`, so there is no extra request. An older umbrella, or one whose database has not been set up for tours, sends no `tours`; the browser's own mark (`mammoth-tour:<app>:<id>:<email>` in localStorage) is read instead.
- Written: when a tour ends, `PUT /api/me/tours { tours: { "core:rep-2": { o, n, of, at } } }`, in the background (`keepalive`, so a page load does not lose it). The browser's mark and the header's `me.tours` are updated at once.
- Moved up: the first time a browser meets umbrella's tours, the marks it already holds for that person go up in one request, and until it says yes the page counts them as seen. Once per person per browser (`mammoth-tours-synced:<email>`).
- `replaces: ['rep-1']`: a person who has seen an old id does not get the new one on their own. The menu always opens it.
- `viewing: true` (or a function), while someone is viewed as: `autoTour` does not start, a tour from the menu runs, and nothing is saved, neither the mark, the run nor the header block.

An app that keeps seen on its own server (build and ecomm today) still passes `seen: true | false` to `autoTour` and saves in `onEnd`; each moves to umbrella's when it moves to the new tours.

## The header block

`headerSteps()` returns the five steps every app's header gives, in one place: switch apps, search (Ctrl K), copy a link, notifications and your menu. Each is `at: 'mammoth-header >>> [data-act="..."]'`, `group: 'header'`, `screen: 'Header'`. The link grabber's words are edited there and nowhere else. The switcher is left out (and counted out of "of N") for someone with one app, the link button on a phone (640 px and under), where the header has neither.

A group has its own seen mark, bare-named (`tours.header`). A tour that starts on its own leaves out a group already seen and counts it out of "of N"; the group is marked seen when a tour ends having shown a step of it (skip before it, and it waits for the next tour). From the menu it is always shown. So the header is explained once per person, in whichever tour they take first.

## Rules

- The first step is a welcome with `next: 'Show me around'`; the last says where to go next and is only words.
- Admins take their role's tour with the admin-only steps added in place (`role: 'admin'`).
- No tour for a page someone cannot see: use `role` or `when`, or `optional`.
- A step that needs a screen the person does not have (a rep with no goals) is a `when`, not an `optional`.
- Test a tour at 390, 768, 1024 and 1440 px, light and dark, with a reload in the middle and Back across a screen. The card docks full width on a phone.
