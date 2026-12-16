# mail: the sender core, ecomm and leads each carry (kit, for 1.0.38)

`@mammoth/shared/mailer` (`src/mailer.js`). Server side, Web Crypto only. It is the code that was copied three times: the Gmail relay provider, the other providers, which provider a deploy gets, the mode a deploy runs in, the per-person switch checks, and the send loop inside each app's `deliverOutbox`. Same behaviour as the apps' copies (their relay tests pass unchanged against it).

What stays in each app: the outbox table and its queries (columns differ), templates, and who each email is for. The mode, redirect list and the three modes themselves were already the kit's (`@mammoth/shared/mail`: `normalMode`, `resolveDelivery`, `getsEmail`, `emailSaid`).

## API

| Export | What |
|---|---|
| `relayProvider({ url, secret, fetch?, now?, fromName?, replyTo?, timeoutMs? })` | The Gmail relay. Throws at once on a bad address or a secret under 32 characters. Messages are `{ from, to[], cc[], subject, html, text }`; answers `{ id }`. Errors are in the relay's words and never show the secret |
| `displayName(from)` | `"Mammoth core <core@mammoth.org>"` gives `Mammoth core` |
| `logProvider(log?)`, `inboxProvider()`, `refusingProvider(reason)` | Local log, demo/test inbox (`.messages`), and one that fails each send saying why (`name: 'none'`, `detail`) |
| `emailProviderFromEnv(env, appEnv)` | Relay when `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET` are set (optional `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`); a refusing provider in production without them or with bad ones; the log elsewhere |
| `appEnvFor(deployContext)` | `production`, `preview` (deploy-preview, branch-deploy) or `development` |
| `effectiveMode(appEnv, configured)` | Production and `demo` follow the setting (pilot reads as redirect, unknown as dry run); every other deploy redirects |
| `hears(sw, person, key?, keys?)`, `hearsSaid(sw, person, key)`, `switchId(id, key)` | Per-person switches. `sw` is `{ person: Map<id, boolean>, email: Map<'id\|key', boolean> }`. An email's own switch, else the person's for the app, else the invite. No `key`: any of `keys` |
| `deliverMessage({ provider, from, to, toName?, cc?, subject, html, text, mode, redirect?, switchedOff?, sampleFor?, decision?, sleep?, tries? })` | One outbox row: switched off, sample (to its one address, whatever the mode), dry run (suppressed), redirect (to the list, subject `[For Name <addr>] ...`, failed with no address), or live; sent with 3 tries 500 ms and 1 s apart, a provider named `none` not retried. Returns `{ status: 'sent'\|'suppressed'\|'failed', mode, subject, deliveredTo, providerId, error, attempts }` for the app to write to its row. `decision` is for an app with its own rules (leads) |
| `hmacKey`, `hmacHex`, `ascii`, `RELAY_URL`, `SECRET_MIN`, `RELAY_TIMEOUT_MS` | The relay's pieces, for leads' inbound mail and sheet feed |

## Types each app adds (`server/mammoth-kit.d.ts`)

Each app declares the kit's modules by hand. Add:

```ts
declare module '@mammoth/shared/mailer' {
  import type { EmailMode, DeliveryDecision } from '@mammoth/shared/mail';
  export interface EmailMessage { from: string; to: string[]; cc: string[]; subject: string; html: string; text: string }
  export interface EmailProvider { name: string; detail?: string; send(message: EmailMessage): Promise<{ id: string }> }
  export interface Inbox extends EmailProvider { messages: (EmailMessage & { id: string })[] }
  export type AppEnv = 'production' | 'preview' | 'development' | 'demo';
  export interface Switches { person: Map<string, boolean>; email: Map<string, boolean> }
  export interface Delivered { status: 'sent' | 'suppressed' | 'failed'; mode: string; subject: string; deliveredTo: string | null; providerId: string | null; error: string | null; attempts: number }
  export const RELAY_URL: RegExp;
  export const SECRET_MIN: number;
  export const RELAY_TIMEOUT_MS: number;
  export function relayProvider(o: { url: string; secret: string; fetch?: typeof fetch; now?: () => Date; fromName?: string; replyTo?: string; timeoutMs?: number }): EmailProvider;
  export function displayName(from: string): string;
  export function logProvider(log?: (line: string) => void): EmailProvider;
  export function inboxProvider(): Inbox;
  export function refusingProvider(reason: string): EmailProvider;
  export function emailProviderFromEnv(env: Record<string, string | undefined>, appEnv: string): EmailProvider;
  export function appEnvFor(deployContext: string | null | undefined): 'production' | 'preview' | 'development';
  export function effectiveMode(appEnv: string, configured: unknown): EmailMode;
  export const switchId: (id: string, key: string) => string;
  export function hears(sw: Partial<Switches> | undefined, p: { id: string; invited_at?: unknown; invitedAt?: unknown }, key?: string, keys?: readonly string[]): boolean;
  export function hearsSaid(sw: Partial<Switches> | undefined, p: { id: string; invited_at?: unknown; invitedAt?: unknown }, key: string): string;
  export function deliverMessage(o: { provider: EmailProvider; from: string; to: string; toName?: string; cc?: string[]; subject: string; html: string; text: string;
    mode: string; redirect?: string[] | string; switchedOff?: boolean; sampleFor?: string | null;
    decision?: DeliveryDecision | { action: 'send'; to: string[]; cc?: string[]; subject: string };
    sleep?: (ms: number) => Promise<void>; tries?: number }): Promise<Delivered>;
  export function hmacKey(secret: string): Promise<CryptoKey>;
  export function hmacHex(key: CryptoKey, text: string): Promise<string>;
  export const ascii: (json: string) => string;
}
```

Line numbers below are each repo's `origin/main` as of Dec 16. Do each app after umbrella pins the kit that has this (core also imports the kit at build time).

## core

| File:lines | Change |
|---|---|
| `server/mail.ts:1-56` | Whole file becomes `export { emailProviderFromEnv, refusingProvider } from '@mammoth/shared/mailer';`. Importers (`jobs/nightly.ts:11`, `netlify/functions/api.ts:24`) are unchanged; `api.ts:53` and `nightly.ts:28` call it as before |
| `shared/email/relay.ts` (129 lines) | Delete. Nothing else imports it |
| `shared/email/provider.ts:19-46` | Delete `logProvider` and `inboxProvider` (keep the three interfaces, lines 1-17, or take them from the kit's types). `scripts/demo.ts:24` and `server/tests/world.ts:9`: `import { inboxProvider } from '@mammoth/shared/mailer'` |
| `shared/email/mode.ts:16-18` | `effectiveMode` becomes `export { effectiveMode } from '@mammoth/shared/mailer'` (same rule); `AppEnv` stays core's |
| `server/email.ts:101-113` | `hears` and `hearsSaid` become `import { hears as kitHears, hearsSaid } from '@mammoth/shared/mailer'`; keep `export const hears = (sw, r, key) => kitHears(sw, r, key, SWITCH_KEYS)` so the no-key call at `:103`'s meaning is kept. The `Switches` shape and the `<id>|<key>` map key (`:96`) already match |
| `server/email.ts:144-181` | The decision and the three-try loop become one call: |

```ts
const key = switchKeyOf(row.type, payload), who = row.recipient_id ? personOf.get(row.recipient_id) : undefined;
const d = await deliverMessage({
  provider: ctx.mail, from: EMAIL_FROM, to: row.to_email, toName: row.to_name, subject: r.subject, html: r.html, text: r.text,
  mode, redirect: delivery.redirect, sampleFor,
  switchedOff: !sampleFor && !!sw && !!key && !!who && !hears(sw, who, key),
  sleep,
});
// then the existing UPDATE outbox (:182-186) with d.status, d.subject, d.deliveredTo, d.providerId, d.error, d.attempts
```

`DeliveryResult` at `:30-39` and the `out.push` at `:187` use the same fields. `server/email.ts:17` then no longer needs `resolveDelivery` from `shared/email/mode`.

## ecomm

| File:lines | Change |
|---|---|
| `server/mail.ts:1-56` | Same one-line re-export as core |
| `shared/email/relay.ts` | Delete. `server/tests/relay.test.ts:9`: `import { displayName, RELAY_URL, relayProvider } from '@mammoth/shared/mailer'` (the test runs the signing against the real Apps Script, so it proves parity) |
| `shared/email/provider.ts:19-46` | As core. `demo/server-backend.ts:25` and `server/tests/world.ts:18`: import `inboxProvider` from the kit |
| `shared/email/mode.ts:17-19` | `effectiveMode` re-export, as core |
| `server/rules/email.ts:142-171` | `deliverMessage({ provider: ctx.mail, from: EMAIL_FROM, to: row.to_email, subject: r.subject, html: r.html, text: r.text, mode, redirect: delivery.redirect, sleep })` replaces the `resolveDelivery` at `:142` and the loop at `:159-171`. ecomm has no per-person switch per email (the app-wide `getsEmail` at `:126` stays), so no `switchedOff` |

## leads

| File:lines | Change |
|---|---|
| `server/mail.ts:1-53` | Same one-line re-export. (Leads' `refusingProvider` had no `detail`; the kit's has one, harmless) |
| `shared/email/relay.ts` | Delete the provider (lines 1-129) but the file is imported for `hmacHex`, `hmacKey`, `SECRET_MIN`, `ascii`, `RELAY_URL`: `server/rules/inbound.ts:24`, `shared/sheet-relay.ts:11`, `server/tests/inbound.test.ts:13` change their import to `@mammoth/shared/mailer` (same names). `server/tests/relay.test.ts:9`: `displayName, RELAY_URL, relayProvider` from the kit |
| `shared/email/provider.ts:19-` | Delete `logProvider`; take it from the kit |
| `shared/email/mode.ts:12-17` | `appEnvFor` can come from the kit (`@mammoth/shared/mailer`); leads' `resolveDelivery` (cc, pilot scope by market, `[To: ...]` subject) stays, its own |
| `shared/server/deliver.ts:54-57, 87-113` | Keep the held-type check and leads' `resolveDelivery` (they make `decision`); replace the loop at `:87-103` with `const d = await deliverMessage({ provider: ctx.provider, from: ctx.emailFrom, to: row.to_email, subject: decision.subject, html: rendered.html, text: rendered.text, mode, decision, sleep, tries: maxAttempts })`, then `outbox_mark` with `d.providerId`, `d.error`, `d.attempts`. One difference: a provider named `none` is no longer retried (it never worked on retry) |

## Tests

The kit has `test/mailer.test.js` (relay signing, every error wording, the providers, env choice, modes, switches, every delivery path and the retry timing). After the swap, each app's own `relay.test.ts` and outbox tests run against the kit's code and should pass untouched.
