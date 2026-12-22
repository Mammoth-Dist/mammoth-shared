// An app's server talking to umbrella: sending its people once (so umbrella starts with the access people have today),
// and adding to someone's bell. Both are signed with the app's key, which comes from UMBRELLA_SECRET.
import { appKey } from './session.js';

const call = async ({ url, secret, app, fetch: f = globalThis.fetch }, path, body) => {
  const r = await f(`${String(url).replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-umbrella-app': app, 'x-umbrella-key': appKey(secret, app) },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`umbrella ${path}: ${data.error || r.status}`);
  return data;
};

/** people: [{ email, name, role, active }]. umbrella takes them once per app and answers { already: true } after. */
export const sendPeople = (o, people) => call(o, '/api/import', { people });

/** Who has this app now: [{ email, name, role, owner, tz, invited? }], switched-off people left out. invited: when umbrella's
 *  invitation (or its "you now have ecomm") reached them for this app, an ISO time; left out until one has (Dec 22). */
export async function appPeople({ url, secret, app, fetch: f = globalThis.fetch }) {
  const r = await f(`${String(url).replace(/\/$/, '')}/api/app-people`, { headers: { 'x-umbrella-app': app, 'x-umbrella-key': appKey(secret, app) } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`umbrella /api/app-people: ${data.error || r.status}`);
  return data.people;
}

/** to: an address or a list; who: the name shown; what: the rest of the line; href: where it opens. */
export const notify = (o, { to, who, what, href }) => call(o, '/api/notify', { to, who, what, href });

/**
 * A change made in the app, for umbrella's one log (Settings > Activity), with the same key as notify. One entry or a list.
 *   what    the change in a few words: 'Approved SO 12345' (up to 300 characters)
 *   who     whoever made it: their name or address (alias: by). Required: an entry without what or who is dropped by umbrella
 *   target  what it was made to: 'Blue Dream 1g', 'Dec goals' (optional)
 *   link    where it opens in the app (alias: href; optional)
 *   at      when, an ISO time; now when left out (optional)
 *   ref     the app's own id for the change: a change sent again with the same ref is kept once, so give one whenever a
 *           retry or a nightly can send it twice (optional)
 * Answers { ok: true, added } (added: how many were new). Throws when umbrella refuses or cannot be reached: wrap it in
 * activityQuietly where the change itself must never wait on, or fail because of, the log.
 */
export function activity(o, entries) {
  const items = (Array.isArray(entries) ? entries : [entries]).filter(Boolean).map((e) => ({
    what: e.what, by: e.who ?? e.by, target: e.target, href: e.link ?? e.href, at: e.at instanceof Date ? e.at.toISOString() : e.at, ref: e.ref,
  }));
  if (!items.length) return Promise.resolve({ ok: true, added: 0 });
  return call(o, '/api/activity', { items });
}

/**
 * activity, for after a change: never throws, and waits at most waitMs (1500 by default) so a slow umbrella cannot slow the
 * change. A failure is logged and answers null. The change stands whatever umbrella says.
 */
export async function activityQuietly(o, entries, { waitMs = 1500, log = console } = {}) {
  if (!o?.url || !o?.secret) return null;
  let t;
  try {
    return await Promise.race([activity(o, entries), new Promise((_, no) => { t = setTimeout(() => no(new Error('umbrella took too long')), waitMs); })]);
  } catch (e) {
    log.error(`umbrella: activity not sent: ${e?.message ?? e}`);
    return null;
  } finally { clearTimeout(t); }
}

/** Runs sendPeople at most once per warm server, after the first request; failures are logged, never thrown. */
export function onceSendPeople(o, readPeople) {
  let done = false;
  return async () => {
    if (done || !o.url || !o.secret) return;
    done = true;
    try {
      const r = await sendPeople(o, await readPeople());
      if (!r.already) console.log(`umbrella took ${o.app}'s people: ${r.added} added, ${r.given} given, ${r.kept} kept, ${r.skipped?.length || 0} left out`);
    } catch (e) { done = false; console.error(e.message); }
  };
}
