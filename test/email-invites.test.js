// Settings > Email: umbrella's own card (the invites, Dec 22), with a mode apart from the morning email's. settings.js is
// browser-only, so the few lines that decide it are read from its source and run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cards = new Function(`return function ${js.match(/\n {2}(cards\(\) \{.*\})\n/)[1]}`)();

test('umbrella’s card comes first, once umbrella says how its emails go', () => {
  const apps = [{ app: 'core', ok: true, state: { mode: 'live' } }], umbrella = { mode: 'dry_run', redirect: [], emails: [{ key: 'invite' }] };
  assert.deepEqual(cards.call({ s: { apps, umbrella } }).map((c) => c.app), ['umbrella', 'core']);
  assert.equal(cards.call({ s: { apps, umbrella } })[0].state, umbrella);
  assert.deepEqual(cards.call({ s: { apps, umbrella: { emails: [] } } }).map((c) => c.app), ['core'], 'an older umbrella: its row only');
  assert.deepEqual(cards.call({ s: { apps } }).map((c) => c.app), ['core'], 'not Sales Ops: none');
});

test('its mode is saved under the invite, never as the morning email’s', () => {
  const body = js.match(/call\('PUT', '\/api\/email', (app === 'umbrella' \? .*?)\);/)[1];
  const sent = new Function('app', 'change', `return ${body};`);
  assert.deepEqual(sent('umbrella', { mode: 'live' }), { app: 'umbrella', emails: { invite: { mode: 'live' } } });
  assert.deepEqual(sent('umbrella', { mode: 'redirect', redirect: 'a@mammoth.org' }), { app: 'umbrella', emails: { invite: { mode: 'redirect', redirect: 'a@mammoth.org' } } });
  assert.deepEqual(sent('umbrella', { emails: { invite: { on: false } } }), { app: 'umbrella', emails: { invite: { on: false } } });
  assert.deepEqual(sent('core', { mode: 'live' }), { app: 'core', change: { mode: 'live' } });
});
