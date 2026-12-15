import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// header.js needs a browser: its settingsShown() is taken from the source and run against a stand-in header
const src = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
const body = src.match(/\n {2}settingsShown\(\) \{\n([\s\S]*?)\n {2}\}\n/)[1];
const shown = new Function(body);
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
