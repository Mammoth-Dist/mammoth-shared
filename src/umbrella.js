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

/** Who has this app now: [{ email, name, role, owner, tz }], switched-off people left out. */
export async function appPeople({ url, secret, app, fetch: f = globalThis.fetch }) {
  const r = await f(`${String(url).replace(/\/$/, '')}/api/app-people`, { headers: { 'x-umbrella-app': app, 'x-umbrella-key': appKey(secret, app) } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`umbrella /api/app-people: ${data.error || r.status}`);
  return data.people;
}

/** to: an address or a list; who: the name shown; what: the rest of the line; href: where it opens. */
export const notify = (o, { to, who, what, href }) => call(o, '/api/notify', { to, who, what, href });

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
