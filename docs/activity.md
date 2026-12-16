# activity: changes made in an app, for umbrella's one log (kit, for 1.0.38)

`activity` and `activityQuietly` in `@mammoth/shared/umbrella` (`src/umbrella.js`), next to `notify`. Settings > Activity in umbrella is the one place that shows what changed, in which app, by whom. Today only build posts to it (its own copy in `server/umbrella-kit.mjs:57` and `server/umbrella-log.mjs`); umbrella logs Settings saves itself (`server/handler.mjs:510-630`).

## What umbrella expects

`POST <umbrella>/api/activity` (`server/handler.mjs:308-322`), signed like `notify` (`x-umbrella-app`, `x-umbrella-key` from `UMBRELLA_SECRET`; anything else is 401). Body `{ items: [...] }` (up to 500; a bare object also reads). Each item: `what` (required, 300 characters), `by` (required, 120), `target` (300), `href` (500), `at` (ISO time, else now), `ref` (200). An item with no `what` or no `by` is skipped. **`ref` is the dedupe key**: the same `(app, ref)` is kept once (`store.addActivity`), so a retried nightly or a resent request never doubles a line. Answers `{ ok: true, added }`.

## API

```js
import { activity, activityQuietly } from '@mammoth/shared/umbrella';
const o = umbrellaFromEnv(process.env);          // { url, secret, app }: every app already has this (core server/umbrella.ts:24)

await activityQuietly(o, { what: 'Approved SO 12345', who: ctx.me.email, target: 'SO 12345', link: `${site}/?so=12345`, ref: `approve:12345:${stage}` });
```

| | |
|---|---|
| `activity(o, entry \| entry[])` | Posts. Entry: `{ what, who, target?, link?, at?, ref? }` (`who` also reads as `by`, `link` as `href`; `at` may be a Date). Throws `umbrella /api/activity: <reason>` on a refusal. An empty list sends nothing |
| `activityQuietly(o, entry \| entry[], { waitMs = 1500, log })` | For after a change: never throws, waits at most `waitMs`, logs a failure and answers `null`. Answers `null` without trying when `o.url` or `o.secret` is missing (umbrella off). Use this one in apps: the change stands whatever umbrella says |

`who` is a name or an address (build sends the address; umbrella shows what it is given, so send the same thing everywhere: the person's email). Give `ref` for anything a retry, a nightly or a double-click can send twice; leave it off only for one-off edits where a repeat is a repeat. `link` should open the thing (an https address on the app's site).

Tests: `test/activity.test.js` (fields mapped, same key as `notify`, list and empty list, refusal, slow and failing umbrella).

## What each app should post

2 to 4 events each: things a person *decided or changed* that others would ask "who did that, and when?" about, from `audits/notifications.md`. Not digests, emails, your-own-action toasts or failures (those are the bell's).

Wire each next to the write that makes the change, after it commits, with `activityQuietly`.

| App | Event | `what` / `target` | `ref` | Where (starting point) |
|---|---|---|---|---|
| core | Over-budget order decided | `Approved SO 12345` or `Did not approve SO 12345` / the rep's name | `budget:<so>:<stage>:<decision>` | `decide` in `server/budget-approvals.ts` (the approve/decline write) |
| core | Month's goals published or reopened | `Published Dec goals` / `Dec 2026` | `goals:<month>:<published-at>` | the publish write that calls `goalsSteps` (`server/email.ts:252`) |
| core | Rep mapping or a rep's store view changed | `Added a store to a rep's view` / rep and store | `extra:<id>:<at>` | the add and remove writes for a rep's extras |
| core | Points table changed (Settings > Rules) | `Changed points` / the cell | `points:<key>:<at>` | the setting write for `points_*` |
| ecomm | To-do closed or sent back | `Published 12 listings` / the brand and platform | `todo:<id>:<state>` | the to-do state write |
| ecomm | Send makes tasks in a lane | `Sent 5 new listings to Weedmaps` / the lane | `send:<batch id>` | Send in the catalog |
| ecomm | Audit finding resolved or archive suggestion accepted | `Resolved an audit finding` / the product | `audit:<finding id>` | the audit write |
| leads | Lead routed to a rep (by hand, or a director's pick) | `Routed <shop> to <rep>` / the shop | `route:<lead>:<rep>` | `rules/route.ts`, where the packet is queued |
| leads | Lead's status changed (closed, ready for review) | `Moved <shop> to <status>` / the shop | `status:<lead>:<status>:<at>` | the status write |
| leads | Who routes leads, or a license class, changed | `Changed who routes <market>` / the rep | `rules:<key>:<at>` | umbrella already logs the Settings page (`handler.mjs:590`); post only the ones made inside leads |
| spiff | Rep invited or a rep's row added | `Invited <rep> to spiff` / the rep | `invite:<email>:<at>` | the invite write (people live in umbrella; this is spiff's own send) |
| spiff | Payout figure or goal changed on the sheet feed by an admin (Jared's call: only if spiff edits anything) | `Changed <rep>'s goal` / the rep | `goal:<rep>:<at>` | any spiff write path; otherwise skip spiff |
| survey | A rep finishes their stores | `<rep> finished their store questions` / the rep | `done:<rep>:<month>` | where progress reaches 100% |
| survey | Sales Ops reopens or changes the question set | `Changed the store questions` | `questions:<at>` | the questions save |
| build | Already posts (settings, commitments); bring its copy onto the kit helper when its `umbrella-kit.mjs` is next touched | | | `server/umbrella-log.mjs` |

spiff and survey have the fewest real changes: if an app edits nothing people would ask about, it posts nothing.

## Swap for build (later)

`server/umbrella-kit.mjs:57-63` `sendActivity(o, items)` is the same call with `by` instead of `who`: after the kit is in, `umbrella-log.mjs:45` and `:63` call `activityQuietly(o, entries)` and its own `quietly()` (`:32-37`) goes. build bundles with nothing installed, so it keeps copying the function (as `umbrella-kit.mjs` says) until that changes.

## Types each app adds (`server/mammoth-kit.d.ts`, next to `notify`)

```ts
export type ActivityEntry = { what: string; who?: string; by?: string; target?: string | null; link?: string | null; href?: string | null; at?: string | Date; ref?: string };
export function activity(o: UmbrellaOptions, entries: ActivityEntry | ActivityEntry[]): Promise<{ ok: boolean; added: number }>;
export function activityQuietly(o: UmbrellaOptions | null, entries: ActivityEntry | ActivityEntry[], opts?: { waitMs?: number; log?: Pick<Console, 'error'> }): Promise<{ ok: boolean; added: number } | null>;
```
