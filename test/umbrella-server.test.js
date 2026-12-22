// The umbrella check the apps' servers share (src/umbrella-server.js): sign-in by the cookie, and the app's people kept
// in step with umbrella's list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { peopleSync, umbrellaIdentity } from '../src/umbrella-server.js';
import { signSession, COOKIE } from '../src/session.js';

const SECRET = 'x'.repeat(40);
function world(theirs) {
  const rows = [{ id: 'a', email: 'ann@mammoth.org', name: 'Ann', role: 'admin', active: true }, { id: 'b', email: 'bo@mammoth.org', name: 'Bo', role: 'rep', active: true }];
  const sent = [];
  const hooks = [];
  const fetch = async (url, init) => ({
    ok: true,
    json: async () => (String(url).endsWith('/api/app-people') ? { people: theirs } : (sent.push(JSON.parse(init.body)), { ok: true })),
  });
  const db = {
    batch: async (steps) => {
      for (const s of steps) {
        if (s.sql.startsWith('INSERT')) rows.push({ id: 'new', email: s.params[0], name: s.params[1], role: s.params[2], active: true });
        else if (s.sql.includes('active = FALSE')) rows.find((r) => r.id === s.params[1]).active = false;
        else if (s.sql.includes('SET email')) { const r = rows.find((x) => x.id === s.params[3]); r.email = s.params[0]; r.role = s.params[1]; r.active = true; }
        else if (s.sql === 'HOOK') hooks.push(s.params);
        else { const r = rows.find((x) => x.id === s.params[2]); r.role = s.params[0]; r.active = true; }
      }
    },
  };
  const options = { url: 'https://umbrella.test', secret: SECRET, app: 'core', fetch };
  const c = { options, roles: ['admin', 'rep'], readRows: async () => rows.map((r) => ({ ...r })), insertStep: (u) => ({ sql: 'INSERT', params: [u.email, u.name, u.role] }), log: { log() {}, error() {} } };
  return { rows, sent, hooks, db, c };
}

test('people follow umbrella: sent once, new ones added, roles changed, the rest switched off', async () => {
  const w = world([{ email: 'ann@mammoth.org', name: 'Ann', role: 'rep' }, { email: 'cy@mammoth.org', name: 'Cy', role: 'admin' }]);
  const sync = peopleSync(w.c);
  assert.equal(await sync(w.db, new Date()), true);
  assert.equal(w.sent.length, 1);
  assert.equal(w.rows.find((r) => r.id === 'a').role, 'rep');
  assert.equal(w.rows.find((r) => r.id === 'b').active, false);
  assert.ok(w.rows.find((r) => r.email === 'cy@mammoth.org'));
  assert.equal(await sync(w.db, new Date()), true);   // within the minute: nothing asked
  assert.equal(w.sent.length, 1);
});

// An address changed in umbrella (was: the old addresses): the app's row for it is renamed, so what the app keeps under
// the row's id stays with the person.
test('a changed address renames the row: same id, new address, role and on; not switched off or added again', async () => {
  const w = world([{ email: 'ann@mammoth.org', name: 'Ann', role: 'admin' }, { email: 'bobby@mammoth.org', name: 'Bo', role: 'admin', was: ['bo@mammoth.org'] }]);
  w.rows.find((r) => r.id === 'b').active = false;   // off in the app until now: the rename switches them on with the new role
  const logged = [];
  await peopleSync({ ...w.c, log: { log: (m) => logged.push(m), error() {} } })(w.db, new Date());
  assert.equal(w.rows.length, 2);   // no row added
  const bo = w.rows.find((r) => r.id === 'b');
  assert.deepEqual([bo.email, bo.role, bo.active], ['bobby@mammoth.org', 'admin', true]);
  assert.equal(w.rows.find((r) => r.id === 'a').active, true);
  assert.ok(!logged.some((m) => /both/.test(m)));
});

test('the rename lets the app add its own steps in the same batch', async () => {
  const w = world([{ email: 'ann@mammoth.org', name: 'Ann', role: 'admin' }, { email: 'bobby@mammoth.org', name: 'Bo', role: 'rep', was: ['bo@mammoth.org', 'older@mammoth.org'] }]);
  const asked = [];
  await peopleSync({ ...w.c, renamed: (r) => { asked.push(r); return [{ sql: 'HOOK', params: [r.from, r.to] }]; } })(w.db, new Date());
  assert.deepEqual(asked.map((r) => [r.id, r.from, r.to]), [['b', 'bo@mammoth.org', 'bobby@mammoth.org']]);
  assert.deepEqual(w.hooks, [['bo@mammoth.org', 'bobby@mammoth.org']]);
  assert.equal(w.rows.find((r) => r.id === 'b').email, 'bobby@mammoth.org');
});

test('both addresses already have rows: nothing renamed, the note is logged once, the old one is switched off', async () => {
  const w = world([{ email: 'ann@mammoth.org', name: 'Ann', role: 'admin' }, { email: 'bobby@mammoth.org', name: 'Bo', role: 'rep', was: ['bo@mammoth.org'] }]);
  w.rows.push({ id: 'b2', email: 'bobby@mammoth.org', name: 'Bo', role: 'rep', active: true });
  const logged = [];
  const sync = peopleSync({ ...w.c, now: () => 0, log: { log: (m) => logged.push(m), error() {} } });
  await sync(w.db, new Date());
  assert.deepEqual(w.rows.map((r) => [r.id, r.email, r.active]), [['a', 'ann@mammoth.org', true], ['b', 'bo@mammoth.org', false], ['b2', 'bobby@mammoth.org', true]]);
  assert.equal(logged.filter((m) => /both bo@mammoth.org and bobby@mammoth.org/.test(m)).length, 1);
  await sync(w.db, new Date(), true);   // the old row is off now: nothing more to say
  assert.equal(logged.filter((m) => /both/.test(m)).length, 1);
});

test('an old address that is someone else\'s now is left alone; two old rows are not guessed between', async () => {
  const w = world([{ email: 'bo@mammoth.org', name: 'New Bo', role: 'rep' }, { email: 'bobby@mammoth.org', name: 'Bo', role: 'rep', was: ['bo@mammoth.org'] }]);
  await peopleSync(w.c)(w.db, new Date());
  assert.equal(w.rows.find((r) => r.id === 'b').email, 'bo@mammoth.org');   // still the one who has bo@ now
  assert.ok(w.rows.find((r) => r.email === 'bobby@mammoth.org' && r.id === 'new'));   // the changed person gets their own row
  const v = world([{ email: 'cy@mammoth.org', name: 'Cy', role: 'rep', was: ['bo@mammoth.org', 'ann@mammoth.org'] }]);
  const logged = [];
  await peopleSync({ ...v.c, log: { log: (m) => logged.push(m), error() {} } })(v.db, new Date());
  assert.ok(v.rows.find((r) => r.email === 'cy@mammoth.org' && r.id === 'new'));
  assert.ok(logged.some((m) => /not renamed/.test(m)));
});

test('nobody switched off when umbrella says nobody has the app', async () => {
  const w = world([]);
  await peopleSync(w.c)(w.db, new Date());
  assert.ok(w.rows.every((r) => r.active));
});

test('signs in by the cookie: none is 401, no role is 403, a role is the person', async () => {
  const w = world([{ email: 'ann@mammoth.org', name: 'Ann', role: 'admin' }, { email: 'bo@mammoth.org', name: 'Bo', role: 'rep' }]);
  const error = (m, status, code) => Object.assign(new Error(m), { status, code });
  const id = umbrellaIdentity({ ...w.c, publicPerson: (r) => ({ id: r.id, email: r.email, role: r.role }), error });
  const req = (cookie) => ({ header: () => cookie });
  const base = { db: w.db, now: new Date() };
  await assert.rejects(id.person(req(''), base), (e) => e.status === 401);
  const other = signSession({ sub: 'x', email: 'ann@mammoth.org', name: 'Ann', roles: { ecomm: 'admin' } }, SECRET);
  await assert.rejects(id.person(req(`${COOKIE}=${other}`), base), (e) => e.status === 403);
  const mine = signSession({ sub: 'x', email: 'ann@mammoth.org', name: 'Ann', roles: { core: 'admin' } }, SECRET);
  const p = await id.person(req(`${COOKIE}=${mine}`), base);
  assert.equal(p.id, 'a');
  assert.equal(id.uid(req(`${COOKIE}=${mine}`), new Date()), 'a');
  assert.deepEqual(id.signInConfig(), { clientId: null, umbrella: 'https://umbrella.test' });
});

// umbrella sends the one invitation (Dec 22): an app whose emails wait for it takes the date.
test('invites: someone umbrella has invited is marked invited, once, and nobody loses theirs', async () => {
  const at = '2026-12-22T18:00:00.000Z';
  const w = world([{ email: 'ann@mammoth.org', name: 'Ann', role: 'admin', invited: at }, { email: 'bo@mammoth.org', name: 'Bo', role: 'rep' }, { email: 'cy@mammoth.org', name: 'Cy', role: 'rep', invited: at }]);
  const steps = [], added = [];
  const db = { batch: async (xs) => { steps.push(...xs); } };
  const rows = [{ id: 'a', email: 'ann@mammoth.org', role: 'admin', active: true, invited_at: null }, { id: 'b', email: 'bo@mammoth.org', role: 'rep', active: true, invited_at: '2026-12-01' }];
  const c = { ...w.c, readRows: async () => rows, insertStep: (u) => { added.push(u.invited); return { sql: 'INSERT', params: [] }; } };
  await peopleSync({ ...c, invites: true })(db, new Date());
  const marks = steps.filter((s) => s.sql.includes('invited_at'));
  assert.deepEqual(marks.map((s) => [s.params[0].toISOString(), s.params[2]]), [[at, 'a']], 'Ann alone: Bo was never said to be, and keeps his');
  assert.deepEqual(added, [at], 'a new row is given the date to start with');
  rows[0].invited_at = '2026-12-02'; steps.length = 0;
  await peopleSync({ ...c, invites: true })(db, new Date());
  assert.equal(steps.filter((s) => s.sql.includes('invited_at')).length, 0, 'a date the app has is left alone');
  rows[0].invited_at = null; steps.length = 0;
  await peopleSync(c)(db, new Date());
  assert.equal(steps.filter((s) => s.sql.includes('invited_at')).length, 0, 'an app that did not ask is left alone');
});
