// The umbrella check every app's server runs (core, ecomm and leads take it from here; build keeps its own copy in
// server/umbrella-kit.mjs): who is signed in, by umbrella's cookie, and the app's people kept in step with umbrella's
// list. Each app says how its people are read and added; everything else is here, so a fix lands once.
//
//   Who: umbrella's cookie (the parent domain's, signed with UMBRELLA_SECRET); no role in the app is 403.
//   People: the app's people follow umbrella's list, read at most once a minute: someone with the app in umbrella is
//     active there with umbrella's role (added if they're new); someone without it is switched off. What is the app's
//     own on a person stays as it is.
//   First run: before it ever follows umbrella, the app sends umbrella everyone active in it with their role, once, so
//     nobody is lost when umbrella starts deciding.
//   Kept in step on every check but not waited for: the cookie carries the role, so only someone not in the app yet, or
//     switched off in it, waits. Waiting on every check made the first request after a quiet minute a second or more
//     slower, and the switch between apps uneven.
import { readSession, roleIn, checkAppKey } from './session.js';
import { appPeople, sendPeople } from './umbrella.js';
import { cleanEmailChange } from './mail.js';

const KEEP_MS = 60_000;

/**
 * The app's people kept in step with umbrella. Returns a function (db, when, force?) that resolves false when it could
 * not (umbrella down): the app then goes on with its people as they were last kept.
 * @param {{ options: { url: string, secret: string, app: string }, roles: readonly string[],
 *   readRows: (db: any, fresh?: boolean) => Promise<{ id: string, email: string, name: string, role: string, active: boolean }[]>,
 *   insertStep: (u: { email: string, name: string, role: string }, when: Date) => { sql: string, params: unknown[] },
 *   now?: () => number, log?: Pick<Console, 'log' | 'error'> }} c
 */
export function peopleSync({ options: o, roles, readRows, insertStep, now = Date.now, log = console }) {
  let imported = false;
  let at = -Infinity;
  let running = null;
  async function run(db, when) {
    const rows = await readRows(db, true);
    if (!imported) {
      await sendPeople(o, rows.map((r) => ({ email: r.email.toLowerCase(), name: r.name, role: r.role, active: r.active })));
      imported = true;
    }
    const theirs = (await appPeople(o)).filter((u) => roles.includes(u.role));
    if (!theirs.length) { log.error(`umbrella says nobody has ${o.app}: nothing switched off`); return true; }
    const mine = new Map(rows.map((r) => [r.email.toLowerCase(), r]));
    const steps = [];
    for (const u of theirs) {
      const r = mine.get(u.email);
      if (!r) steps.push(insertStep(u, when));
      else if (r.role !== u.role || !r.active) steps.push({ sql: 'UPDATE app_users SET role = ?, active = TRUE, updated_at = ? WHERE id = ?', params: [u.role, when, r.id] });
    }
    const has = new Set(theirs.map((u) => u.email));
    for (const r of rows) if (r.active && !has.has(r.email.toLowerCase())) steps.push({ sql: 'UPDATE app_users SET active = FALSE, updated_at = ? WHERE id = ?', params: [when, r.id] });
    if (steps.length) {
      await db.batch(steps);
      await readRows(db, true);   // past any short memory of the table
      log.log(`umbrella: ${steps.length} change${steps.length === 1 ? '' : 's'} to ${o.app}'s people`);
    }
    return true;
  }
  return async (db, when, force = false) => {
    if (!force && now() - at < KEEP_MS) return true;
    if (running) return running;
    at = now();
    running = run(db, when).catch((e) => { log.error(`umbrella: ${o.app}'s people not kept in step:`, e instanceof Error ? e.message : e); at = -Infinity; return false; })
      .finally(() => { running = null; });
    return running;
  };
}

/**
 * Sign-in by umbrella's cookie, for an app whose requests have header(name) and whose checks get { db, now }.
 * error(message, status, code) makes the app's own refusal.
 * @param {{ options: { url: string, secret: string, app: string }, roles: readonly string[],
 *   readRows: (db: any, fresh?: boolean) => Promise<any[]>, insertStep: (u: any, when: Date) => { sql: string, params: unknown[] },
 *   publicPerson: (row: any) => any, error: (message: string, status: number, code: string) => Error, now?: () => number }} c
 */
export function umbrellaIdentity({ options: o, roles, readRows, insertStep, publicPerson, error, now = Date.now }) {
  const sync = peopleSync({ options: o, roles, readRows, insertStep, now });
  const ids = new Map();   // address -> id, for what reads the cookie alone
  const app = o.app;
  return {
    sync,
    signInConfig: () => ({ clientId: null, umbrella: o.url }),
    async person(req, base) {
      const kept = sync(base.db, base.now);
      const s = readSession(req.header('cookie'), o.secret, base.now.getTime());
      if (!s) throw error('Sign in first.', 401, 'signed_out');
      if (!roleIn(s, app)) throw error(`You don’t have ${app}. Ask Sales Ops for access.`, 403, 'no_access');
      const find = async (fresh) => (await readRows(base.db, fresh)).find((r) => r.email.toLowerCase() === s.email);
      let row = await find(false);
      // given the app in umbrella moments ago: keep in step now rather than wait the minute
      if (!row || !row.active) { await kept; await sync(base.db, base.now, true); row = await find(true); }
      if (!row) throw error(`You’ve just been given ${app}. Try again in a minute.`, 403, 'not_yet');
      ids.set(s.email, row.id);
      return { ...publicPerson(row), active: true };
    },
    uid(req, when) {
      const s = readSession(req.header('cookie'), o.secret, when.getTime());
      return s && roleIn(s, app) ? ids.get(s.email) ?? null : null;
    },
    async signIn() {
      throw error(`Sign in at ${o.url}.`, 410, 'use_umbrella');
    },
    async signOut() {
      return { cookie: null };   // umbrella's header signs out of every app at once
    },
  };
}

/**
 * Settings > Email, from any app: umbrella asks each app about its email on behalf of the person on the page, with the
 * app's key (x-umbrella-key) and their address (x-umbrella-person). The app says whether they are one of its admins and
 * how its settings are read and written; the checks and the shape are here.
 *
 * What read() returns, the same for every app:
 *   { mode: 'live'|'redirect'|'dry_run', redirect: string[], problems: string[], note?: string,
 *     emails: [{ key, label, scheduled: boolean, days?: string[], when?: string, on: boolean, canSwitch?: boolean,
 *                to: string, who?: string[] }] }
 * write(change, by) takes cleanEmailChange's shape: { mode?, redirect?, emails?: { [key]: { on?, days? } } }.
 *
 * @param {{ method: string, header: (name: string) => string | null, body: unknown, secret: string, app: string,
 *   admin: (email: string) => Promise<boolean>, read: () => Promise<any>, write: (change: any, by: string) => Promise<void> }} o
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function answerEmail({ method, header, body, secret, app, admin, read, write }) {
  if (!checkAppKey(header('x-umbrella-key'), secret, app)) return { status: 401, body: { error: 'This request is not from umbrella.' } };
  const email = String(header('x-umbrella-person') || '').trim().toLowerCase();
  if (!email || !(await admin(email))) return { status: 403, body: { error: `Only ${app}’s admins change its email.` } };
  try {
    if (method === 'GET') return { status: 200, body: await read() };
    if (method === 'PUT') {
      const keys = ((await read()).emails || []).map((e) => e.key);
      await write(cleanEmailChange(body, keys), email);
      return { status: 200, body: await read() };
    }
    return { status: 405, body: { error: 'Read or change only.' } };
  } catch (e) {
    const status = Number(e?.status) || 422;
    return { status, body: { error: e instanceof Error ? e.message : 'That change could not be made.' } };
  }
}
