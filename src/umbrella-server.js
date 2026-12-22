// The umbrella check every app's server runs (core, ecomm and leads take it from here; build keeps its own copy in
// server/umbrella-kit.mjs): who is signed in, by umbrella's cookie, and the app's people kept in step with umbrella's
// list. Each app says how its people are read and added; everything else is here, so a fix lands once.
//
//   Who: umbrella's cookie (the parent domain's, signed with UMBRELLA_SECRET); no role in the app is 403.
//   People: the app's people follow umbrella's list, read at most once a minute: someone with the app in umbrella is
//     active there with umbrella's role (added if they're new); someone without it is switched off. What is the app's
//     own on a person stays as it is.
//   Invites: umbrella sends the one invitation (Dec 22). An app whose emails wait for an invite (core, ecomm) passes
//     invites: true, and someone umbrella has invited to it is marked invited there (app_users.invited_at, where it is empty).
//   First run: before it ever follows umbrella, the app sends umbrella everyone active in it with their role, once, so
//     nobody is lost when umbrella starts deciding.
//   Kept in step on every check but not waited for: the cookie carries the role, so only someone not in the app yet, or
//     switched off in it, waits. Waiting on every check made the first request after a quiet minute a second or more
//     slower, and the switch between apps uneven.
import { readSession, roleIn, checkAppKey, appKey } from './session.js';
import { appPeople, sendPeople } from './umbrella.js';
import { cleanEmailChange } from './mail.js';

const KEEP_MS = 60_000;

/**
 * The app's people kept in step with umbrella. Returns a function (db, when, force?) that resolves false when it could
 * not (umbrella down): the app then goes on with its people as they were last kept.
 * @param {{ options: { url: string, secret: string, app: string }, roles: readonly string[],
 *   readRows: (db: any, fresh?: boolean) => Promise<{ id: string, email: string, name: string, role: string, active: boolean }[]>,
 *   insertStep: (u: { email: string, name: string, role: string }, when: Date) => { sql: string, params: unknown[] },
 *   renamed?: (r: { id: string, from: string, to: string, when: Date }) => { sql: string, params: unknown[] }[],
 *   invites?: boolean, now?: () => number, log?: Pick<Console, 'log' | 'error'> }} c
 *
 * A person whose address was changed in umbrella arrives with was: [their old addresses, newest first]. If the app has
 * a row for one of those (and no row yet for the new address), that row is renamed: same id, so everything the app
 * keeps under it stays. renamed({ id, from, to, when }) may add the app's own steps for what it keeps by address (run
 * in the same batch). If the app already has a row for both addresses (it saw the new one before this), nothing is
 * renamed and the note is logged: the two rows are left for someone to merge.
 *
 * invites: true needs readRows to give invited_at. An invite the app already has a date for is never changed, and nobody's
 * is taken away: umbrella not saying is not a no. insertStep gets the person's `invited` too, for a row that starts with it.
 */
export function peopleSync({ options: o, roles, readRows, insertStep, renamed, invites = false, now = Date.now, log = console }) {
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
    const has = new Set(theirs.map((u) => u.email));
    const steps = [];
    const moved = new Set();   // ids of rows renamed to a new address below
    for (const u of theirs) {
      const r = mine.get(u.email);
      // the rows of the addresses umbrella says were theirs, unless that address is someone else's now
      const olds = (Array.isArray(u.was) ? u.was : []).map((a) => String(a).toLowerCase()).filter((a) => !has.has(a)).map((a) => mine.get(a)).filter((x) => x && !moved.has(x.id));
      if (r && olds.some((x) => x.active)) log.log(`umbrella: ${o.app} has rows for both ${olds[0].email} and ${u.email}: left as they are`);
      if (!r && olds.length === 1) {
        const old = olds[0];
        moved.add(old.id);
        steps.push({ sql: 'UPDATE app_users SET email = ?, role = ?, active = TRUE, updated_at = ? WHERE id = ?', params: [u.email, u.role, when, old.id] });
        if (renamed) steps.push(...renamed({ id: old.id, from: old.email.toLowerCase(), to: u.email, when }));
      } else if (!r && olds.length > 1) {
        log.log(`umbrella: ${o.app} has rows for ${olds.map((x) => x.email).join(' and ')}, all of them ${u.email}'s old addresses: not renamed`);
        steps.push(insertStep(u, when));
      } else if (!r) steps.push(insertStep(u, when));
      else if (r.role !== u.role || !r.active) steps.push({ sql: 'UPDATE app_users SET role = ?, active = TRUE, updated_at = ? WHERE id = ?', params: [u.role, when, r.id] });
      const at = invites && r && !r.invited_at && u.invited ? new Date(u.invited) : null;
      if (at && !Number.isNaN(at.getTime())) steps.push({ sql: 'UPDATE app_users SET invited_at = ?, updated_at = ? WHERE id = ?', params: [at, when, r.id] });
    }
    for (const r of rows) if (r.active && !has.has(r.email.toLowerCase()) && !moved.has(r.id)) steps.push({ sql: 'UPDATE app_users SET active = FALSE, updated_at = ? WHERE id = ?', params: [when, r.id] });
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
 *   renamed?: (r: { id: string, from: string, to: string, when: Date }) => { sql: string, params: unknown[] }[],
 *   invites?: boolean, publicPerson: (row: any) => any, error: (message: string, status: number, code: string) => Error, now?: () => number }} c
 */
export function umbrellaIdentity({ options: o, roles, readRows, insertStep, renamed, invites = false, publicPerson, error, now = Date.now }) {
  const sync = peopleSync({ options: o, roles, readRows, insertStep, renamed, invites, now });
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

/**
 * Settings pages drawn in umbrella (Dec 8): umbrella's Settings asks the app, with the app's key and the address of the
 * person signed in there, which of its pages it can draw (GET), and reads, saves and removes on that person's behalf
 * (POST { op: 'read' | 'save' | 'delete' | 'act', page, row?, id?, action?, values?, state? }). The app finds the person among its own people (none, or
 * switched off: 403) and does each thing as they would on its own Settings screen, so its roles and checks still hold.
 *
 * A page is described, not drawn (the kit's <mammoth-app-page> draws it):
 *   { key, label, lede, kind: 'list' | 'settings' | 'board' | 'link', canEdit, href?, columns?, fields?, newRow?, addLabel?, deletable?,
 *     actions?, blocks?, rowActions? }
 *   list: rows in a table (columns: { key, label, width?, format?: 'text'|'mono'|'yesno'|'date'|'strong' }; a row's _warn
 *     marks it), each opened in a dialog of fields ({ key, label, type: 'text'|'email'|'number'|'bool'|'select'|
 *     'multiselect'|'textarea', options?, required?, hint?, nullable? })
 *   settings: thresholds ({ key, label, description, section, value_type, value, options? } rows), each saved alone
 *   board: the page's own buttons (actions) and blocks (a table: { key, title?, lede?, columns, rowActions? }; type 'settings',
 *     thresholds; type 'matrix', a grid of checkboxes, each change its cellAction with { column, on }); read answers
 *     { blocks: { [key]: rows }, notes? }
 *   link: a page the app still draws itself, opened there (href)
 * An action is { key, label, primary?, confirm?, fields?, when?, enabled? }; act runs it ({ action, id?, values, state? })
 * and answers { say?, tone?, lines?, link?, more?, state?, progress?, what?, target? } (more: ask again with state).
 *
 * save, remove and act answer { what, target } for a change, which umbrella writes to the one log of changes.
 *
 * @param {{ method: string, header: (name: string) => string | null, body: unknown, secret: string, app: string,
 *   person: (email: string) => Promise<any | null>, pages: (who: any) => Promise<any[]>, read: (page: any, who: any) => Promise<any>,
 *   save: (page: any, row: any, who: any) => Promise<any>, remove: (page: any, id: any, who: any) => Promise<any>,
 *   act?: (page: any, action: any, b: { id: any, values: any, state: any }, who: any) => Promise<any> }} o
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function answerSettings({ method, header, body, secret, app, person, pages, read, save, remove, act }) {
  if (!checkAppKey(header('x-umbrella-key'), secret, app)) return { status: 401, body: { error: 'This request is not from umbrella.' } };
  const email = String(header('x-umbrella-person') || '').trim().toLowerCase();
  const who = email ? await person(email) : null;
  if (!who) return { status: 403, body: { error: `You don’t have ${app}, so its Settings aren’t yours to see.` } };
  try {
    if (method === 'GET') return { status: 200, body: { pages: await pages(who) } };
    if (method !== 'POST') return { status: 405, body: { error: 'Read or change only.' } };
    const b = body && typeof body === 'object' ? body : {};
    const page = (await pages(who)).find((p) => p.key === b.page);
    if (!page || page.kind === 'link') return { status: 404, body: { error: `${app} doesn’t show that page here.` } };
    if (b.op === 'read') return { status: 200, body: await read(page, who) };
    if (b.op === 'act') {
      const all = [...(page.actions || []), ...(page.rowActions || []), ...(page.blocks || []).flatMap((x) => x.rowActions || []),
        ...(page.blocks || []).filter((x) => x.cellAction).map((x) => ({ key: x.cellAction, enabled: page.canEdit }))];
      const a = all.find((x) => x.key === b.action);
      if (!a || !act) return { status: 404, body: { error: `${app} has no such button on this page.` } };
      if (a.enabled === false) return { status: 403, body: { error: `Your role in ${app} can’t do this.` } };
      const values = b.values && typeof b.values === 'object' ? b.values : {};
      return { status: 200, body: await act(page, a, { id: b.id ?? null, values, state: b.state ?? null }, who) };
    }
    if (!page.canEdit) return { status: 403, body: { error: `Your role in ${app} can see this page, not change it.` } };
    if (b.op === 'save') return { status: 200, body: await save(page, b.row, who) };
    if (b.op === 'delete') {
      if (page.deletable === false) return { status: 403, body: { error: 'Rows on this page aren’t removed.' } };
      return { status: 200, body: await remove(page, b.id, who) };
    }
    return { status: 400, body: { error: 'Read, save or delete.' } };
  } catch (e) {
    const status = Number(e?.status) || 422;
    return { status, body: { error: e instanceof Error ? e.message : 'That change could not be made.' } };
  }
}

/**
 * The morning email (Dec 9): umbrella asks each app, with the app's key, for its cards today, POST { op: 'cards', day },
 * and tells it afterwards how each went, POST { op: 'sent', results }. The app makes its cards after its own mode, days
 * and invites (morning.js has a card's shape) and keeps its own outbox; nothing here sends.
 * @param {{ method: string, header: (name: string) => string | null, body: unknown, secret: string, app: string,
 *   cards: (day: string) => Promise<any[]>, sent?: (results: any[], day: string) => Promise<void> }} o
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function answerMorning({ method, header, body, secret, app, cards, sent }) {
  if (!checkAppKey(header('x-umbrella-key'), secret, app)) return { status: 401, body: { error: 'This request is not from umbrella.' } };
  if (method !== 'POST') return { status: 405, body: { error: 'Cards or results only.' } };
  const b = body && typeof body === 'object' ? body : {};
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(b.day || '')) ? String(b.day) : null;
  if (!day) return { status: 400, body: { error: 'Which day: YYYY-MM-DD.' } };
  try {
    if (b.op === 'cards') return { status: 200, body: { cards: (await cards(day)) || [] } };
    if (b.op === 'sent') { if (sent) await sent(Array.isArray(b.results) ? b.results : [], day); return { status: 200, body: { ok: true } }; }
    return { status: 400, body: { error: 'cards or sent.' } };
  } catch (e) {
    const status = Number(e?.status) || 500;
    return { status, body: { error: e instanceof Error ? e.message : `${app} couldn’t make its cards.` } };
  }
}

/**
 * An app's reps as it has them, for umbrella's Settings > Reps, "Bring in from the apps" (Dec 8): umbrella asks with
 * the app's key, and the app answers { reps: [{ email, name, market?, branch?, title?, territory?, reports_to?, active }],
 * names: [{ raw_name, source, maps_to, reps: [email or name], team_name?, confirmed?, note? }] }. Read only.
 * @param {{ method: string, header: (name: string) => string | null, secret: string, app: string, read: () => Promise<any> }} o
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function answerReps({ method, header, secret, app, read }) {
  if (!checkAppKey(header('x-umbrella-key'), secret, app)) return { status: 401, body: { error: 'This request is not from umbrella.' } };
  if (method !== 'GET') return { status: 405, body: { error: 'Read only.' } };
  try { return { status: 200, body: await read() }; }
  catch (e) { return { status: 500, body: { error: e instanceof Error ? e.message : 'The reps could not be read.' } }; }
}

/**
 * The app's reps kept in step with umbrella's one list (Settings > Reps and Rep mapping, Dec 8): read at most once a
 * minute from umbrella (GET /api/app/reps, with the app's key), and written into the app's own tables by apply(db,
 * feed) only when it has changed since this server last wrote it. Until umbrella has reps (nothing brought in yet),
 * the app keeps its own and nothing is written. apply only adds and updates: a rep is switched off when umbrella says
 * so, never because they are missing. Returns a function (db, force?) that resolves false when it could not (umbrella
 * down, or apply failed): the app goes on with its reps as they were.
 *   feed: { reps: [{ id, email, name, market, branch, title, territory, reports_to, active }],
 *           names: [{ raw_name, name_key, source, maps_to, team_name, confirmed, note, reps: [{ id, email, name }] }] }
 * @param {{ options: { url: string, secret: string, app: string }, apply: (db: any, feed: any) => Promise<void>,
 *   now?: () => number, fetch?: typeof fetch, log?: Pick<Console, 'log' | 'error'> }} c
 */
export function repsSync({ options: o, apply, now = Date.now, fetch: get = (u, i) => fetch(u, i), log = console }) {
  let last = 0, wrote = null, running = null;
  return function sync(db, force = false) {
    if (running) return running;
    if (!force && last && now() - last < KEEP_MS) return Promise.resolve(true);
    running = (async () => {
      try {
        const r = await get(`${o.url}/api/app/reps`, { headers: { 'x-umbrella-app': o.app, 'x-umbrella-key': appKey(o.secret, o.app) }, signal: AbortSignal.timeout(8000) });
        if (!r.ok) { log.error?.(`reps: umbrella answered ${r.status}`); return false; }
        const feed = await r.json();
        last = now();
        if (!Array.isArray(feed?.reps) || !feed.reps.length) return true;   // nothing brought in yet: the app keeps its own
        const sig = JSON.stringify(feed);
        if (sig === wrote) return true;
        await apply(db, { reps: feed.reps, names: Array.isArray(feed.names) ? feed.names : [] });
        wrote = sig;
        return true;
      } catch (e) { log.error?.('reps: not kept in step', e); return false; }
      finally { running = null; }
    })();
    return running;
  };
}
