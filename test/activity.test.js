import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activity, activityQuietly, notify } from '../src/umbrella.js';
import { checkAppKey } from '../src/session.js';

const secret = 's'.repeat(40);
const o = (f) => ({ url: 'https://u.example/', secret, app: 'core', fetch: f });
const fake = (answer, status = 200) => { const calls = []; const f = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify(answer), { status }); }; f.calls = calls; return f; };

test('activity posts to /api/activity with the same key as notify, and umbrella\'s names for the fields', async () => {
  const f = fake({ ok: true, added: 1 });
  const r = await activity(o(f), { what: 'Approved SO 12345', who: 'Jared Keim', target: 'SO 12345', link: 'https://core.woolyai.org/?so=12345', at: new Date('2026-12-16T10:00:00Z'), ref: 'approve:12345:2' });
  assert.deepEqual(r, { ok: true, added: 1 });
  const { url, init } = f.calls[0];
  assert.equal(url, 'https://u.example/api/activity');
  assert.equal(init.method, 'POST');
  assert.ok(checkAppKey(init.headers['x-umbrella-key'], secret, 'core'));
  assert.equal(init.headers['x-umbrella-app'], 'core');
  assert.deepEqual(JSON.parse(init.body), { items: [{ what: 'Approved SO 12345', by: 'Jared Keim', target: 'SO 12345', href: 'https://core.woolyai.org/?so=12345', at: '2026-12-16T10:00:00.000Z', ref: 'approve:12345:2' }] });
  // notify signs the same way
  const g = fake({ ok: true, sent: 1 });
  await notify(o(g), { to: 'a@mammoth.org', who: 'x', what: 'y' });
  assert.equal(g.calls[0].init.headers['x-umbrella-key'], init.headers['x-umbrella-key']);
});

test('activity takes a list, accepts by and href, and sends nothing for nothing', async () => {
  const f = fake({ ok: true, added: 2 });
  await activity(o(f), [{ what: 'a', by: 'x', href: '/a' }, null, { what: 'b', who: 'y' }]);
  assert.deepEqual(JSON.parse(f.calls[0].init.body).items.map((i) => [i.what, i.by, i.href]), [['a', 'x', '/a'], ['b', 'y', undefined]]);
  const g = fake({});
  assert.deepEqual(await activity(o(g), []), { ok: true, added: 0 });
  assert.equal(g.calls.length, 0);
});

test('activity throws umbrella\'s reason when it refuses', async () => {
  await assert.rejects(activity(o(fake({ error: 'Not an app.' }, 401)), { what: 'a', who: 'b' }), /umbrella \/api\/activity: Not an app\./);
});

test('activityQuietly: never throws, never waits long, says nothing without umbrella set up', async () => {
  const lines = [];
  const log = { error: (s) => lines.push(s) };
  assert.equal(await activityQuietly(o(fake({}, 500)), { what: 'a', who: 'b' }, { log }), null);
  assert.match(lines[0], /activity not sent: umbrella \/api\/activity: 500/);
  const slow = async () => new Promise(() => {});
  const t = Date.now();
  assert.equal(await activityQuietly(o(slow), { what: 'a', who: 'b' }, { waitMs: 30, log }), null);
  assert.ok(Date.now() - t < 1000);
  assert.match(lines[1], /took too long/);
  const f = fake({ ok: true, added: 1 });
  assert.equal(await activityQuietly({ ...o(f), url: '' }, { what: 'a', who: 'b' }, { log }), null);
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await activityQuietly(o(f), { what: 'a', who: 'b' }), { ok: true, added: 1 });
});
