// The Gmail relay, as every app has it (ecomm's shared/email/relay.ts, after lead intake's decision 70), for umbrella's
// morning email: an Apps Script web app the sending Google account runs. The server never holds a Google credential.
// For each message it posts { payload, sig }: payload is the message as JSON text, with when it was made and a random
// nonce, and sig is the HMAC-SHA256 of exactly that text under the secret the two share. The relay sends only what is
// signed, recent, new and addressed to the domains it allows, and answers { ok: true, id } or { ok: false, error }.
// Web Crypto only.

export const RELAY_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[a-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
export const SECRET_MIN = 32;
const TIMEOUT_MS = 10_000;
const encoder = new TextEncoder();
const tidy = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 300);
// every character past ASCII written as \uXXXX: the same JSON, whatever charset the relay assumes
const ascii = (json) => json.replace(/[\u0080-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/**
 * A sender through the relay, or null with why when it isn't set up.
 * @param {{ url?: string, secret?: string, fromName?: string, replyTo?: string, fetch?: typeof fetch, now?: () => Date }} o
 * @returns {{ send: (m: { to: string[], cc?: string[], subject: string, html: string, text: string }) => Promise<{ id: string }> } | { error: string }}
 */
export function relaySender(o) {
  const url = String(o.url || '').trim(), secret = String(o.secret || '').trim();
  if (!url || !secret) return { error: 'The morning email has no way to send yet: set MAIL_RELAY_URL and MAIL_RELAY_SECRET on umbrella (the same relay the apps use).' };
  if (!RELAY_URL.test(url)) return { error: 'MAIL_RELAY_URL is not an Apps Script web app’s /exec address.' };
  if (secret.length < SECRET_MIN) return { error: `MAIL_RELAY_SECRET is shorter than ${SECRET_MIN} characters.` };
  const get = o.fetch || ((u, i) => fetch(u, i));
  const now = o.now || (() => new Date());
  const clean = (s) => tidy(String(s).split(secret).join('[secret]'));
  let key = null;
  return {
    async send(m) {
      const nonce = globalThis.crypto.randomUUID();
      const payload = JSON.stringify({ to: m.to, cc: m.cc || [], subject: m.subject, html: m.html, text: m.text, name: o.fromName || '', reply_to: o.replyTo || null, ts: now().getTime(), nonce });
      key ??= globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', await key, encoder.encode(payload)));
      const sig = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
      let res, text = '';
      try {
        res = await get(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: ascii(JSON.stringify({ payload, sig })), signal: AbortSignal.timeout(TIMEOUT_MS) });
        text = await res.text();
      } catch (e) {
        if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new Error(`The Gmail relay did not answer within ${TIMEOUT_MS / 1000} seconds, so the message may or may not have gone.`);
        throw new Error(`The Gmail relay could not be reached: ${clean(e?.message ?? e)}`);
      }
      let said = null;
      try { said = JSON.parse(text); } catch { /* not the relay's answer */ }
      if (res.ok && said?.ok === true) return { id: typeof said.id === 'string' && said.id ? said.id : `relay-${nonce}` };
      if (said?.ok === false && typeof said.error === 'string') throw new Error(`The Gmail relay did not send it: ${clean(said.error)}`);
      if (/<html|<!doctype html/i.test(text)) throw new Error(res.status === 404 ? 'The Gmail relay has no web app at that address (404).' : 'The Gmail relay answered with a web page, not its answer: deploy it as a web app that runs as the sending account, for Anyone.');
      throw new Error(`The Gmail relay answered ${res.status}${text ? `: ${clean(text)}` : ''}`);
    },
  };
}
