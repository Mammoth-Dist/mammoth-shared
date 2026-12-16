// The mail sender core, ecomm and leads each carry a copy of (shared/email/relay.ts, provider.ts, server/mail.ts, and the
// send loop inside each deliverOutbox), in one place so a fix lands once. Server side; Web Crypto only, nothing needs Node.
//
// What lives here:
//   relayProvider      the Gmail relay (an Apps Script web app): each message signed, errors in the relay's own words
//   displayName, hmacKey, hmacHex, ascii    its pieces, which leads' inbound mail and sheet feed also use
//   logProvider, inboxProvider, refusingProvider    the other providers every app has: a log, an inbox for the demo and the tests, one that says why it cannot send
//   emailProviderFromEnv    which provider a deploy gets (MAIL_RELAY_URL, MAIL_RELAY_SECRET, EMAIL_FROM_NAME, EMAIL_REPLY_TO)
//   effectiveMode, appEnvFor    the mode a deploy really runs in (only production and the demo follow the setting)
//   hears, hearsSaid   per-person switches: one for all of an app's emails, one for each email, then the invite
//   deliverMessage     one outbox row: switch checked, mode applied (live, redirect, dry run), sent with up to three tries
// What stays in each app: the outbox table and its queries (columns differ), the templates, and who each email is for.
//
// The message every provider is handed: { from, to: string[], cc: string[], subject, html, text }. Providers answer { id }.
import { addressList, getsEmail, emailSaid, normalMode, resolveDelivery } from './mail.js';
import { RELAY_URL, SECRET_MIN } from './relay.js';

export { RELAY_URL, SECRET_MIN };
// The relay answers in a few seconds. Longer is a failure, and the caller tries again, so a message whose answer was only
// late can arrive twice.
export const RELAY_TIMEOUT_MS = 10_000;

const encoder = new TextEncoder();
const tidy = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 300);
// every character past ASCII written as \uXXXX: the same JSON, read the same whatever charset the relay assumes
export const ascii = (json) => json.replace(/[\u0080-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const ADDRESS = /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/;

/** The HMAC-SHA256 key for a secret (leads' inbound mail and sheet feed sign and check with the same). */
export const hmacKey = (secret) => globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);

/** The HMAC of exactly this text under that key, as hex. */
export async function hmacHex(key, text) {
  const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(text)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** "Mammoth core <core@mammoth.org>" is Mammoth core. A bare address has no name, so Gmail shows the account's. */
export function displayName(from) {
  const s = String(from ?? '').trim();
  const angled = /^(.*?)\s*<[^<>]*>$/.exec(s);
  const name = angled ? angled[1] : s.includes('@') ? '' : s;
  return name.trim().replace(/^"(.*)"$/, '$1').trim();
}

/**
 * The Gmail relay as a provider: an Apps Script web app the sending Google account runs, so the server never holds a Google
 * credential. Each message posts { payload, sig }: payload is the message as JSON text with when it was made and a random
 * nonce, sig the HMAC-SHA256 of exactly that text under the secret the two share. A refusal, a failure or no answer in time
 * throws, in the relay's own words when it gave some.
 * Throws at once when url is not an Apps Script /exec address or secret is shorter than SECRET_MIN.
 * @param {{ url: string, secret: string, fetch?: typeof fetch, now?: () => Date, fromName?: string, replyTo?: string, timeoutMs?: number }} o
 * @returns {{ name: string, detail?: string, send: (m: { from?: string, to: string[], cc?: string[], subject: string, html: string, text: string }) => Promise<{ id: string }> }}
 */
export function relayProvider(o) {
  const url = String(o.url ?? '').trim();
  const secret = String(o.secret ?? '').trim();
  if (!RELAY_URL.test(url)) throw new Error('The Gmail relay\'s address is not an Apps Script web app\'s /exec address.');
  if (secret.length < SECRET_MIN) throw new Error(`The Gmail relay's secret is shorter than ${SECRET_MIN} characters.`);
  const timeoutMs = o.timeoutMs ?? RELAY_TIMEOUT_MS;
  const now = o.now ?? (() => new Date());
  // what another party said, for an error: the secret taken out before anything is cut, so no part of it shows
  const clean = (s) => tidy(String(s).split(secret).join('[secret]'));
  let key = null;

  return {
    name: 'gmail_relay',
    async send(message) {
      const nonce = globalThis.crypto.randomUUID();
      const payload = JSON.stringify({
        to: message.to, cc: message.cc || [], subject: message.subject, html: message.html, text: message.text,
        name: (o.fromName && o.fromName.trim()) || displayName(message.from), reply_to: (o.replyTo && o.replyTo.trim()) || null,
        ts: now().getTime(), nonce,
      });
      key ??= hmacKey(secret);
      const sig = await hmacHex(await key, payload);
      const body = ascii(JSON.stringify({ payload, sig }));

      let status = 0, ok = false, text = '';
      try {
        const res = await (o.fetch ?? globalThis.fetch)(url, {
          method: 'POST',
          redirect: 'follow',   // Apps Script answers a POST with a redirect to where its answer waits
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          body,
          signal: AbortSignal.timeout(timeoutMs),
        });
        status = res.status; ok = res.ok; text = await res.text();
      } catch (e) {
        if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new Error(`The Gmail relay did not answer within ${timeoutMs / 1000} seconds, so the message may or may not have gone.`);
        throw new Error(`The Gmail relay could not be reached: ${clean(e?.message ?? e)}`);
      }

      let said = null;
      try { const v = JSON.parse(text); if (v && typeof v === 'object') said = v; } catch { /* not the relay's answer: said below */ }
      if (ok && said?.ok === true) return { id: typeof said.id === 'string' && said.id ? said.id : `relay-${nonce}` };
      if (said?.ok === false && typeof said.error === 'string') throw new Error(`The Gmail relay did not send it: ${clean(said.error)}`);
      if (/<html|<!doctype html/i.test(text)) {
        if (status === 404) throw new Error('The Gmail relay has no web app at that address (404): check MAIL_RELAY_URL against the deployment\'s /exec address (docs/mail-relay.md).');
        throw new Error('The Gmail relay answered with a web page, not its answer: deploy it as a web app that executes as the sending account, with access for Anyone (docs/mail-relay.md).');
      }
      throw new Error(`The Gmail relay answered ${status}${text ? `: ${clean(text)}` : ''}`);
    },
  };
}

/** For local development without the relay: logs the message and pretends it was sent. */
export function logProvider(log = console.log) {
  return {
    name: 'log',
    async send(message) {
      log(`[email] to=${message.to.join(',')} cc=${(message.cc || []).join(',')} subject=${message.subject}`);
      return { id: `log-${Date.now()}` };
    },
  };
}

/** For the demo and the tests: keeps what it was handed (messages), sends nothing. */
export function inboxProvider() {
  const messages = [];
  return {
    name: 'inbox',
    messages,
    async send(message) {
      const id = `inbox-${messages.length + 1}`;
      messages.push({ ...message, id });
      return { id };
    },
  };
}

/** Sends nothing and says why, so the outbox records a failure, never a pretend send. */
export function refusingProvider(reason) {
  return { name: 'none', detail: reason, async send() { throw new Error(reason); } };
}

/**
 * Which provider a deploy sends with:
 *   the Gmail relay   when MAIL_RELAY_URL and MAIL_RELAY_SECRET are set, in any deploy (a bad one is a refusing provider)
 *   none              production without them: each send fails, naming the two settings
 *   the log           anywhere else without them: what would be sent is logged, and nothing is
 * Optional: EMAIL_FROM_NAME (the name the email comes from), EMAIL_REPLY_TO (one address, on a domain the relay allows).
 * Its detail says, for Settings > Email, why nothing can be sent when that is so.
 * @param {Record<string, string | undefined>} env
 * @param {string} appEnv 'production' | 'preview' | 'development' | 'demo'
 */
export function emailProviderFromEnv(env, appEnv) {
  const setting = (name) => String(env[name] ?? '').trim();
  const url = setting('MAIL_RELAY_URL');
  const secret = setting('MAIL_RELAY_SECRET');
  if (url && secret) {
    if (!RELAY_URL.test(url)) return refusingProvider('MAIL_RELAY_URL is not an Apps Script web app\'s address (https://script.google.com/macros/s/<id>/exec). Nothing was sent.');
    if (secret.length < SECRET_MIN) return refusingProvider(`MAIL_RELAY_SECRET is shorter than ${SECRET_MIN} characters. Nothing was sent.`);
    const replyTo = setting('EMAIL_REPLY_TO');
    if (replyTo && !ADDRESS.test(replyTo)) return refusingProvider('EMAIL_REPLY_TO is not one email address. Nothing was sent.');
    try {
      return relayProvider({ url, secret, fromName: setting('EMAIL_FROM_NAME') || undefined, replyTo: replyTo || undefined });
    } catch (e) {
      return refusingProvider(`${e instanceof Error ? e.message : String(e)} Nothing was sent.`);
    }
  }
  if (appEnv === 'production') {
    const missing = url ? 'MAIL_RELAY_SECRET is missing' : secret ? 'MAIL_RELAY_URL is missing' : 'both are missing';
    return refusingProvider(`No email sender is set up: production sends through the Gmail relay, which needs MAIL_RELAY_URL and MAIL_RELAY_SECRET (docs/mail-relay.md), and ${missing}. Nothing was sent.`);
  }
  return logProvider();
}

/** An app's environment from Netlify's deploy context: production, a preview (deploy-preview, branch-deploy), or development. */
export function appEnvFor(deployContext) {
  if (deployContext === 'production') return 'production';
  if (deployContext === 'deploy-preview' || deployContext === 'branch-deploy') return 'preview';
  return 'development';
}

/** The mode a deploy really runs in: production and the demo follow the setting; every other deploy redirects. */
export function effectiveMode(appEnv, configured) {
  return appEnv === 'production' || appEnv === 'demo' ? normalMode(configured) : 'redirect';
}

// ---- per-person switches --------------------------------------------------------------------------------------------
// Two kinds, both optional and both read by the app from its own tables into maps:
//   person  an admin's switch for one person for all of the app's emails (id -> on or off)
//   email   a person's switch for one email (`<id>|<email key>` -> on or off)
// A person hears an email by its own switch where set, else by their switch for the app, else by their invite (getsEmail).
// The invite itself always goes: do not check a switch for it.

/** The key of a person's switch for one email in Switches.email. */
export const switchId = (id, key) => `${id}|${key}`;

/**
 * Whether a person gets one of the app's emails. With no key: whether they get any (all on, or any one email on for them).
 * @param {{ person?: Map<string, boolean>, email?: Map<string, boolean> }} sw
 * @param {{ id: string, invited_at?: unknown, invitedAt?: unknown }} p
 * @param {string} [key]
 * @param {readonly string[]} [keys] every email key of the app, for the no-key answer
 */
export function hears(sw, p, key, keys = []) {
  const person = sw?.person ?? new Map(), email = sw?.email ?? new Map();
  const all = getsEmail({ invitedAt: p.invited_at ?? p.invitedAt, emailOn: person.has(p.id) ? person.get(p.id) : null });
  if (!key) return all || keys.some((k) => email.get(switchId(p.id, k)) === true);
  const own = email.get(switchId(p.id, key));
  return own ?? all;
}

/** Why, in words, for the list of who an email goes to. */
export function hearsSaid(sw, p, key) {
  const person = sw?.person ?? new Map(), email = sw?.email ?? new Map();
  const own = email.get(switchId(p.id, key));
  if (own === true) return 'On for this email';
  if (own === false) return 'Off for this email';
  return emailSaid({ invitedAt: p.invited_at ?? p.invitedAt, emailOn: person.has(p.id) ? person.get(p.id) : null });
}

// ---- one message ----------------------------------------------------------------------------------------------------
const sleepFor = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * What happens to one queued message, ready for the app to write back to its outbox row:
 *   switched off          suppressed, 'Switched off for this email (Settings, Email).'
 *   sample for someone    goes to the one address it was made for, whatever the mode, its subject saying whose it is
 *   dry run               suppressed, recorded with what it would have said, sent to no one
 *   redirect              goes to the redirect addresses, its subject naming who it was for (failed when there are none)
 *   live                  goes to its own address
 * A send is tried up to `tries` times, 500 ms then 1 s apart; a provider named 'none' is not tried again.
 * `mode` is the mode already decided (effectiveMode(appEnv, setting)), `redirect` the redirect addresses (list or text).
 * An app with its own rules for who gets what (leads: cc, pilot scope by market, held types) passes `decision`, one of
 * { action: 'send', to, cc?, subject } | { action: 'suppress', reason } | { action: 'fail', error }: the switch, sample and mode
 * are then its own to have applied, and only the sending, the tries and the result are the kit's.
 * @param {{ provider: { name: string, send: (m: any) => Promise<{ id: string }> }, from: string,
 *   to: string, toName?: string, cc?: string[], subject: string, html: string, text: string,
 *   mode: string, redirect?: string[] | string, switchedOff?: boolean, sampleFor?: string | null,
 *   decision?: { action: string, to?: string[], cc?: string[], subject?: string, reason?: string, error?: string },
 *   sleep?: (ms: number) => Promise<void>, tries?: number }} o
 * @returns {Promise<{ status: 'sent' | 'suppressed' | 'failed', mode: string, subject: string, deliveredTo: string | null,
 *   providerId: string | null, error: string | null, attempts: number }>}
 */
export async function deliverMessage(o) {
  const sleep = o.sleep ?? sleepFor;
  const tries = o.tries ?? 3;
  const mode = normalMode(o.mode);
  const decision = o.decision
    ? o.decision
    : o.switchedOff
    ? { action: 'suppress', reason: 'Switched off for this email (Settings, Email).' }
    : o.sampleFor
      ? { action: 'send', to: [o.to], subject: `[Sample for ${o.sampleFor}] ${o.subject}` }
      : resolveDelivery({ to: o.to, toName: o.toName, subject: o.subject }, { mode, redirect: addressList(o.redirect) });
  if (decision.action === 'suppress') return { status: 'suppressed', mode, subject: o.subject, deliveredTo: null, providerId: null, error: decision.reason, attempts: 1 };
  if (decision.action === 'fail') return { status: 'failed', mode, subject: o.subject, deliveredTo: null, providerId: null, error: decision.error, attempts: 1 };
  let providerId = null, error = null, attempts = 0;
  while (attempts < tries) {
    attempts += 1;
    try {
      providerId = (await o.provider.send({ from: o.from, to: decision.to, cc: decision.cc ?? o.cc ?? [], subject: decision.subject, html: o.html, text: o.text })).id;
      error = null;
      break;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      if (o.provider.name === 'none') break;
      if (attempts < tries) await sleep(500 * 2 ** (attempts - 1));
    }
  }
  return { status: providerId ? 'sent' : 'failed', mode, subject: decision.subject, deliveredTo: decision.to.join(', '), providerId, error, attempts };
}
