import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// header.js needs a browser: its settingsShown() and loadSettingsFlags() are taken from the source and run against a
// stand-in header (the file is CRLF on a Windows checkout, LF in git)
const src = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const body = src.match(/\n {2}settingsShown\(\) \{\n([\s\S]*?)\n {2}\}\n/)[1];
const shown = new Function(body);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const askFlags = new AsyncFunction(src.match(/\n {2}async loadSettingsFlags\(\) \{\n([\s\S]*?)\n {2}\}\n/)[1]);
const header = (app, me) => ({ app, me, settingsHref: () => (app === 'umbrella' ? (me?.canSettings ? '/settings' : '') : `/settings/${app}`) });

test('header: Settings hides in an app where umbrella says there are no Settings pages, and shows when it says nothing (Dec 15)', () => {
  assert.equal(shown.call(header('core', { apps: [{ app: 'core', role: 'rep', settings: false }] })), false);
  assert.equal(shown.call(header('core', { apps: [{ app: 'core', role: 'admin', settings: true }] })), true);
  // an older umbrella: no flag, shown as before
  assert.equal(shown.call(header('core', { apps: [{ app: 'core', role: 'rep' }] })), true);
  assert.equal(shown.call(header('core', null)), true);
  // umbrella's own pages: its Settings for an owner, as before
  assert.equal(shown.call(header('umbrella', { canSettings: true, apps: [] })), true);
  assert.equal(shown.call(header('umbrella', { canSettings: false, apps: [] })), false);
  assert.match(src, /\$\{this\.settingsShown\(\) \? `<a class="row" href="\$\{esc\(this\.settingsHref\(\)\)\}">/);
});

test('header: the background answer (GET /api/me/settings) wins over /api/me’s flag; the other apps’ flags change nothing here', () => {
  const h = (flags, kept) => ({ ...header('core', { apps: [{ app: 'core', role: 'rep', ...(kept === undefined ? {} : { settings: kept }) }] }), flags });
  assert.equal(shown.call(h({ core: false })), false);
  assert.equal(shown.call(h({ core: false }, true)), false);
  assert.equal(shown.call(h({ core: true }, false)), true);
  assert.equal(shown.call(h({ spiff: false })), true);      // another app's
  assert.equal(shown.call(h({ core: 'no' })), true);        // not a true or false: ignored
  assert.equal(shown.call(h(undefined, false)), false);     // /api/me had it kept, the ask not answered yet
  assert.equal(shown.call(h(undefined)), true);
});

// the header's ask, run against a stand-in header and a fetch we give it
async function ask(app, answer, { me } = {}) {
  const calls = [];
  const h = { ...header(app, me ?? { apps: [{ app, role: 'rep' }] }), umbrella: 'https://umbrella.test', drawn: 0, render() { this.drawn++; } };
  h.settingsShown = shown;
  const was = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return answer(url, init); };
  try { await askFlags.call(h); } finally { globalThis.fetch = was; }
  return { h, calls, again: async (a = answer) => { globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return a(url, init); }; try { await askFlags.call(h); } finally { globalThis.fetch = was; } } };
}

test('header: asks GET /api/me/settings once, with the cookie, and hides Settings when this app says false (Dec 15)', async () => {
  const { h, calls, again } = await ask('core', async () => Response.json({ apps: { core: false, leads: true } }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://umbrella.test/api/me/settings');
  assert.equal(calls[0].init.credentials, 'include');
  assert.ok(calls[0].init.signal, 'it can time out');
  assert.equal(h.settingsShown(), false);
  assert.equal(h.drawn, 1);
  // once a page load: asking again does nothing
  await again();
  assert.equal(calls.length, 1);
});

test('header: an answer that changes nothing draws nothing again (an open menu is left alone)', async () => {
  const yes = await ask('core', async () => Response.json({ apps: { core: true } }));
  assert.equal(yes.h.settingsShown(), true);
  assert.equal(yes.h.drawn, 0);
  const other = await ask('core', async () => Response.json({ apps: { spiff: false } }));
  assert.equal(other.h.settingsShown(), true);
  assert.equal(other.h.drawn, 0);
  // /api/me had already said false (kept): the answer agrees, nothing to draw
  const kept = await ask('core', async () => Response.json({ apps: { core: false } }), { me: { apps: [{ app: 'core', role: 'rep', settings: false }] } });
  assert.equal(kept.h.settingsShown(), false);
  assert.equal(kept.h.drawn, 0);
});

test('header: an older umbrella without the address, an error, bad JSON, a timeout or another shape: nothing happens (Dec 15)', async () => {
  const cases = {
    'no such address (404)': async () => new Response('{}', { status: 404 }),
    'not signed in (401)': async () => Response.json({ error: 'Sign in first.' }, { status: 401 }),
    'umbrella error (500)': async () => new Response('boom', { status: 500 }),
    'the network fails': async () => { throw new TypeError('Failed to fetch'); },
    'too slow (aborted)': async () => { throw new DOMException('The operation timed out.', 'TimeoutError'); },
    'not JSON': async () => new Response('<html>', { status: 200 }),
    'JSON of another shape': async () => Response.json({ ok: true }),
    'apps that is not an object': async () => Response.json({ apps: 'core' }),
    'null': async () => Response.json(null),
  };
  for (const [name, answer] of Object.entries(cases)) {
    const { h, calls } = await ask('core', answer);   // it must not throw
    assert.equal(calls.length, 1, name);
    assert.equal(h.settingsShown(), true, name);
    assert.equal(h.flags, undefined, name);
    assert.equal(h.drawn, 0, name);
  }
});

test('header: umbrella’s own pages are not asked; Settings is drawn first and the ask is not waited on (Dec 15)', async () => {
  const { calls } = await ask('umbrella', async () => Response.json({ apps: {} }), { me: { canSettings: true, apps: [] } });
  assert.equal(calls.length, 0);
  // connectedCallback starts the ask in the background, after the first draw and before /api/me, and never awaits it
  const cb = src.match(/\n {2}async connectedCallback\(\) \{\n([\s\S]*?)\n {2}\}\n/)[1];
  assert.match(cb, /\n {4}this\.render\(\);\n[\s\S]*\n {4}this\.loadSettingsFlags\(\);[^\n]*\n {4}await this\.loadMe\(\);/);
  assert.doesNotMatch(src, /await this\.loadSettingsFlags/);
  // loadMe asks only /api/me (which no longer waits on the apps)
  assert.doesNotMatch(src.match(/\n {2}async loadMe\(\) \{\n([\s\S]*?)\n {2}\}\n/)[1], /\/api\/me\/settings/);
});
