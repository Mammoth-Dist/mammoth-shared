import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendPeople, appPeople, onceSendPeople } from '../src/umbrella.js';
import { checkAppKey } from '../src/session.js';

const secret = 's'.repeat(40);
const fake = (answer) => { const calls = []; const f = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify(answer), { status: 200 }); }; f.calls = calls; return f; };

test('sendPeople signs with the app key', async () => {
  const f = fake({ ok: true, added: 1, given: 0, kept: 0, skipped: [] });
  await sendPeople({ url: 'https://u.example/', secret, app: 'spiff', fetch: f }, [{ email: 'a@mammoth.org', role: 'rep' }]);
  const { url, init } = f.calls[0];
  assert.equal(url, 'https://u.example/api/import');
  assert.ok(checkAppKey(init.headers['x-umbrella-key'], secret, 'spiff'));
  assert.equal(JSON.parse(init.body).people.length, 1);
});
test('appPeople reads the list', async () => {
  const f = fake({ people: [{ email: 'a@mammoth.org', role: 'rep' }] });
  assert.equal((await appPeople({ url: 'https://u.example', secret, app: 'spiff', fetch: f })).length, 1);
});
test('onceSendPeople sends once', async () => {
  const f = fake({ already: true });
  const go = onceSendPeople({ url: 'https://u.example', secret, app: 'spiff', fetch: f }, async () => []);
  await go(); await go();
  assert.equal(f.calls.length, 1);
});
