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
  const fetch = async (url, init) => ({
    ok: true,
    json: async () => (String(url).endsWith('/api/app-people') ? { people: theirs } : (sent.push(JSON.parse(init.body)), { ok: true })),
  });
  const db = {
    batch: async (steps) => {
      for (const s of steps) {
        if (s.sql.startsWith('INSERT')) rows.push({ id: 'new', email: s.params[0], name: s.params[1], role: s.params[2], active: true });
        else if (s.sql.includes('active = FALSE')) rows.find((r) => r.id === s.params[1]).active = false;
        else { const r = rows.find((x) => x.id === s.params[2]); r.role = s.params[0]; r.active = true; }
      }
    },
  };
  const options = { url: 'https://umbrella.test', secret: SECRET, app: 'core', fetch };
  const c = { options, roles: ['admin', 'rep'], readRows: async () => rows.map((r) => ({ ...r })), insertStep: (u) => ({ sql: 'INSERT', params: [u.email, u.name, u.role] }), log: { log() {}, error() {} } };
  return { rows, sent, db, c };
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
